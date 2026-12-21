import { mkdtemp, mkdir, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function temporary(prefix: string, work: (folder: string) => Promise<void>) {
  const folder = await realpath(await mkdtemp(join(tmpdir(), prefix)));
  try {
    await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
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
