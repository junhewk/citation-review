import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ChildProcess } from 'node:child_process';

export async function temporary(prefix: string, work: (folder: string) => Promise<void>) {
  const folder = await realpath(await mkdtemp(join(tmpdir(), prefix)));
  try {
    await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Arguments that make a server process fail every network request. */
export async function offline(folder: string) {
  const path = join(folder, 'offline.mjs');
  await writeFile(path, "globalThis.fetch = async (url) => { throw new Error('network disabled in tests: ' + url); };\n");
  return ['--import', pathToFileURL(path).href];
}

/** The port a `serve --port 0` child says it listens on, so test runs never share one. */
export function listening(child: ChildProcess) {
  return new Promise<number>((resolve, reject) => {
    let text = '';
    const fail = (why: string) => reject(new Error('serve ' + why + '\n' + text));
    const timer = setTimeout(fail, 30_000, 'did not start');
    child.stderr!.setEncoding('utf8').on('data', (chunk) => {
      text += chunk;
      const port = /listening on 127\.0\.0\.1:(\d+)\n/u.exec(text)?.[1];
      if (port) {
        clearTimeout(timer);
        resolve(Number(port));
      }
    });
    child.once('exit', () => {
      clearTimeout(timer);
      fail('stopped early');
    });
  });
}

export async function folder(root: string, name: string) {
  const path = join(root, name);
  await mkdir(path, { recursive: true });
  return path;
}

// NTFS junctions exercise the directory-link guard without elevated symlink privileges.
export function directoryLink(target: string, path: string) {
  return symlink(target, path, process.platform === 'win32' ? 'junction' : 'dir');
}

export function pdf(title: string, lines: string[], pages: number, last: string | string[], locked = false) {
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  const children: string[] = [];
  for (let index = 1; index <= pages; index++) {
    const leaf = objects.length + 1;
    const content =
      index === 1 ? [title, ...lines] : index === pages ? (typeof last === 'string' ? [last] : last) : [];
    children.push(leaf + ' 0 R');
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >>' +
        (content.length ? ' /Contents ' + (leaf + 1) + ' 0 R' : '') +
        ' >>'
    );
    if (content.length) {
      const stream =
        'BT /F1 12 Tf\n' +
        content
          .map(
            (line, i) => '1 0 0 1 40 ' + (730 - i * 22) + ' Tm (' + line.replace(/[\\()]/gu, '\\$&') + ') Tj'
          )
          .join('\n') +
        '\nET\n';
      objects.push('<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + 'endstream');
    }
  }
  const encrypt = locked
    ? objects.push(
        '<< /Filter /Standard /V 1 /R 2 /P -4 /O <' + '00'.repeat(32) + '> /U <' + '11'.repeat(32) + '> >>'
      )
    : 0;
  const encryption = encrypt
    ? ' /Encrypt ' + encrypt + ' 0 R /ID [<' + '22'.repeat(16) + '><' + '22'.repeat(16) + '>]'
    : '';
  objects[1] = '<< /Type /Pages /Kids [' + children.join(' ') + '] /Count ' + pages + ' >>';
  let body = '%PDF-1.4\n';
  const offsets = objects.map((item, i) => {
    const offset = Buffer.byteLength(body);
    body += i + 1 + ' 0 obj\n' + item + '\nendobj\n';
    return offset;
  });
  const xref = Buffer.byteLength(body);
  body +=
    'xref\n0 ' +
    (objects.length + 1) +
    '\n0000000000 65535 f \n' +
    offsets.map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' +
    (objects.length + 1) +
    ' /Root 1 0 R' +
    encryption +
    ' >>\nstartxref\n' +
    xref +
    '\n%%EOF\n';
  return Buffer.from(body);
}
