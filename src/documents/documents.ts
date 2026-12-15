import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ensure, failure, Fault, id, sha } from '../core/common.js';
import { optionalExecutable, privateDir, stableFile } from '../core/files.js';
import { applyDocx, scanDocx } from './docx.js';
import { applyMarkdown, scanMarkdown } from './markdown.js';
import { type DocumentScan, type EditPlan, type Format, type Paragraph, validatePlan } from './types.js';
import { archive, utf8 } from './xml.js';

export const MANUSCRIPT_MAX = 64 * 1024 * 1024;
const SEPARATORS =
  /[\u00b7\u0387\u2022\u2024\u2027\u2219\u22c5\u25cf\u30fb\u318d\uff65]|&#(?:0*(?:183|903|8226|8228|8231|8729|8901|9679|12539|12685|65381)|x0*(?:b7|387|2022|2024|2027|2219|22c5|25cf|30fb|318d|ff65));/iu;
const textPart = /\.(?:xml|rels|hpf|rdf|txt|svg|html|htm|json|md|vml|xsl|css|csv)$/iu;

function childEnv(): NodeJS.ProcessEnv {
  const allowed = [
    'PATH',
    'HOME',
    'USERPROFILE',
    'SYSTEMROOT',
    'WINDIR',
    'LANG',
    'LC_ALL',
    'TMPDIR',
    'TEMP',
    'TMP',
    'COMSPEC',
  ];
  return Object.fromEntries(
    allowed.flatMap((key) => (process.env[key] === undefined ? [] : [[key, process.env[key]]]))
  );
}

function run(path: string, args: string[], cwd: string, input?: object) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      path,
      args,
      {
        cwd,
        env: childEnv(),
        encoding: 'utf8',
        timeout: 90000,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout) =>
        error
          ? reject(
              new Fault(
                'worker_execution_failed',
                'Check the local document worker and retry with a fresh copy.'
              )
            )
          : resolve(stdout)
    );
    child.stdin?.on('error', () => {
      /* An early exit is reported by execFile. */
    });
    child.stdin?.end(input ? JSON.stringify(input) : undefined, 'utf8');
  });
}

type WorkerReply = {
  error?: string;
  paragraphs?: Paragraph[];
  version?: string;
  warnings?: string[];
  validation?: object;
};

export class Documents {
  constructor(
    private readonly home: string,
    private readonly assets: URL
  ) {}

  private async temporary<T>(work: (folder: string) => Promise<T>) {
    const base = await privateDir(join(this.home, 'work'));
    const folder = await mkdtemp(join(base, 'document-'));
    try {
      return await work(folder);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  private async python(folder: string, payload: object) {
    const path = await optionalExecutable('MED_REF_PYTHON');
    ensure(
      path,
      'python_worker_unconfigured',
      'Set MED_REF_PYTHON to a dedicated Python with python-hwpx 7.3.1 installed.'
    );
    const output = await run(
      path,
      ['-I', fileURLToPath(new URL('workers/hwpx.py', this.assets))],
      folder,
      payload
    );
    let response: WorkerReply;
    try {
      response = JSON.parse(output) as WorkerReply;
    } catch {
      throw new Fault('hwpx_worker_failed', 'Check the pinned python-hwpx installation.');
    }
    ensure(
      !response.error,
      response.error ?? 'hwpx_worker_failed',
      'Check the document in Hancom and retry with an editable HWPX copy.'
    );
    return response;
  }

  async doctor() {
    const check = async (work: () => Promise<string>) => {
      try {
        return { available: true, version: await work() };
      } catch (error) {
        return { available: false, ...failure(error) };
      }
    };
    const [hwpx, doc] = await Promise.all([
      check(async () => (await this.python(this.home, { operation: 'probe' })).version ?? ''),
      check(async () => {
        const path = await optionalExecutable('MED_REF_SOFFICE');
        ensure(
          path,
          'doc_converter_unconfigured',
          'Set MED_REF_SOFFICE to LibreOffice or save an editable DOCX in Word.'
        );
        const output = await run(path, ['--version'], this.home);
        return output.match(/LibreOffice(?:\s+Community)?\s+[\d.]+/iu)?.[0] ?? 'LibreOffice';
      }),
    ]);
    return { md: { available: true }, docx: { available: true }, doc, hwpx, hwp: hwpx };
  }

  private async office(data: Uint8Array, folder: string) {
    const soffice = await optionalExecutable('MED_REF_SOFFICE');
    ensure(
      soffice,
      'doc_converter_unconfigured',
      'Set MED_REF_SOFFICE to LibreOffice or select a DOCX saved in Word.'
    );
    const source = join(folder, 'source.doc');
    const profile = join(folder, 'profile');
    await mkdir(join(profile, 'user'), { recursive: true });
    await writeFile(
      join(profile, 'user', 'registrymodifications.xcu'),
      '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">' +
        '<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>' +
        '<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item></oor:items>'
    );
    await writeFile(source, data, { mode: 0o600 });
    const version =
      (await run(soffice, ['--version'], folder)).match(/LibreOffice(?:\s+Community)?\s+[\d.]+/iu)?.[0] ??
      'LibreOffice';
    await run(
      soffice,
      [
        '-env:UserInstallation=' + pathToFileURL(profile).href,
        '--headless',
        '--norestore',
        '--nodefault',
        '--convert-to',
        'docx:Office Open XML Text',
        '--outdir',
        folder,
        source,
      ],
      folder
    );
    const output = await stableFile(join(folder, 'source.docx'), MANUSCRIPT_MAX).catch(() => null);
    ensure(output, 'doc_conversion_failed', 'Open the original in Word or LibreOffice and save a DOCX copy.');
    return { data: output.bytes, version };
  }

  async scan(path: string): Promise<DocumentScan> {
    const suffix = extname(path).toLowerCase().slice(1);
    ensure(
      ['docx', 'doc', 'hwpx', 'hwp', 'md', 'markdown'].includes(suffix),
      'unsupported_manuscript_format',
      'Select a DOCX, DOC, HWPX, HWP, or Markdown file.'
    );
    const format = (suffix === 'markdown' ? 'md' : suffix) as Format;
    const source = await stableFile(path, MANUSCRIPT_MAX);
    let data: Uint8Array = source.bytes;
    const outputFormat = format === 'doc' ? 'docx' : format === 'hwp' ? 'hwpx' : format;
    let conversion: DocumentScan['conversion'] = null;
    let paragraphs: Paragraph[];
    if (format === 'doc') {
      ensure(
        source.bytes.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')),
        'invalid_doc_input',
        'Choose a binary Word DOC file or a DOCX saved in Word.'
      );
      const result = await this.temporary((folder) => this.office(data, folder));
      data = result.data;
      conversion = {
        tool: 'libreoffice',
        version: result.version,
        warnings: ['doc_conversion_visual_comparison_required'],
      };
      paragraphs = scanDocx(data);
    } else if (outputFormat === 'hwpx') {
      const result = await this.temporary(async (folder) => {
        if (format === 'hwpx') archive(data);
        else
          ensure(
            source.bytes.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')),
            'invalid_hwp5_input',
            'Choose an HWP 5.0 document or an editable HWPX copy.'
          );
        const input = join(folder, 'source.' + format);
        const target = join(folder, 'baseline.hwpx');
        await writeFile(input, data, { mode: 0o600 });
        const response = await this.python(folder, {
          operation: format === 'hwp' ? 'convert' : 'scan',
          source: input,
          target,
        });
        return { response, data: format === 'hwp' ? (await stableFile(target, MANUSCRIPT_MAX)).bytes : data };
      });
      data = result.data;
      paragraphs = result.response.paragraphs ?? [];
      if (format === 'hwp')
        conversion = {
          tool: 'python-hwpx',
          version: result.response.version ?? '',
          warnings: result.response.warnings ?? [],
        };
    } else {
      paragraphs = format === 'md' ? scanMarkdown(data) : scanDocx(data);
    }
    const baselineHash = sha(data);
    if (conversion) {
      const base = await privateDir(join(this.home, 'baselines'));
      const target = join(base, baselineHash + '.' + outputFormat);
      // A crash must never leave a partial baseline under a valid content hash.
      const pending = join(base, id() + '.tmp');
      try {
        await writeFile(pending, data, { flag: 'wx', mode: 0o600 });
        await rename(pending, target);
      } finally {
        await rm(pending, { force: true });
      }
    }
    return { format, outputFormat, hash: source.hash, baselineHash, paragraphs, conversion };
  }

  async apply(path: string, scan: DocumentScan, plan: EditPlan) {
    const source = await stableFile(path, MANUSCRIPT_MAX);
    ensure(
      source.hash === scan.hash,
      'manuscript_changed',
      'Rescan the current manuscript before exporting.'
    );
    const edits = validatePlan(scan, plan);
    let data: Uint8Array = source.bytes;
    if (scan.conversion) {
      const baseline = join(this.home, 'baselines', scan.baselineHash + '.' + scan.outputFormat);
      data = (await stableFile(baseline, MANUSCRIPT_MAX)).bytes;
      ensure(
        sha(data) === scan.baselineHash,
        'conversion_baseline_changed',
        'Rescan to create a new conversion baseline.'
      );
    }
    let result: { data: Uint8Array; validation: object };
    if (scan.outputFormat === 'docx') result = applyDocx(data, plan, edits);
    else if (scan.outputFormat === 'md') result = applyMarkdown(data, plan, edits);
    else
      result = await this.temporary(async (folder) => {
        const original = join(folder, 'source.hwpx');
        const target = join(folder, 'output.hwpx');
        await writeFile(original, data, { mode: 0o600 });
        const response = await this.python(folder, {
          operation: 'apply',
          source: original,
          target,
          edits,
          bibliography: plan.bibliography,
          bibliographyParagraphs: plan.bibliographyParagraphs,
        });
        return {
          data: (await stableFile(target, MANUSCRIPT_MAX)).bytes,
          validation: response.validation ?? {},
        };
      });
    assertOutputText(result.data, scan.outputFormat);
    ensure(
      (await stableFile(path, MANUSCRIPT_MAX)).hash === scan.hash,
      'manuscript_changed',
      'Rescan the current manuscript before exporting.'
    );
    return {
      ...result,
      extension: scan.outputFormat,
      conversion: scan.conversion,
      visual_status: 'requires_local_inspection',
    };
  }
}

export function assertOutputText(data: Uint8Array, extension: string) {
  const text = ['docx', 'hwpx'].includes(extension)
    ? Object.entries(archive(data))
        .filter(([name]) => textPart.test(name))
        .map(([, value]) => {
          try {
            return utf8(value);
          } catch {
            throw new Fault('unverified_package_encoding', 'Save a UTF-8 compatible copy in its editor.');
          }
        })
    : [utf8(data)];
  ensure(
    text.every((value) => !SEPARATORS.test(value)),
    'prohibited_separator_in_output',
    'Replace prohibited separator characters in the selected source before exporting.'
  );
}
