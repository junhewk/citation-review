import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { id, sha } from '../src/core/common.js';
import { Catalog } from '../src/providers/catalog.js';
import { Extractor } from '../src/indexing/extractor.js';
import { Indexer } from '../src/indexing/indexer.js';
import { setting } from '../src/core/product.js';
import { Store } from '../src/storage/store.js';
import { Jobs } from '../src/storage/jobs.js';
import { Documents } from '../src/documents/documents.js';
import { editFingerprint, type DocumentScan, type EditPlan } from '../src/documents/types.js';
import { archive, bytes, pack } from '../src/documents/xml.js';
import { directoryLink, folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);

function makePlan(scan: DocumentScan, index = 0): EditPlan {
  const paragraph = scan.paragraphs[index];
  const original = '[PMID 123]';
  const start = paragraph.text.indexOf(original);
  assert.ok(start >= 0, paragraph.text);
  const end = start + original.length;
  return {
    hash: scan.hash,
    edits: [
      {
        paragraph: index,
        start,
        end,
        original,
        text: '[1]',
        fingerprint: editFingerprint(paragraph, start, end),
      },
    ],
    bibliography: ['[1] Example. 2025.'],
    bibliographyParagraphs: [],
  };
}

test('section 2: two SQLite connections see the same worker-backed index and restart state', async () => {
  await temporary('citation-review-foundation-', async (base) => {
    const root = await folder(base, '합성 자료 (폴더)');
    const home = await folder(base, 'database');
    const target = join(root, 'report.pdf');
    await writeFile(
      target,
      pdf(
        'Observed effects',
        ['Kim J', '2025', 'PMID 123', 'DOI 10.1000/example'],
        3,
        'The sample had 123 participants.'
      )
    );
    await directoryLink(root, join(root, 'loop'));
    const left = await Store.open(home, true);
    const right = await Store.open(home);
    const extractor = new Extractor(assets);
    const leftJobs = new Jobs(left);
    const rightJobs = new Jobs(right);
    const leftCatalog = new Catalog(left);
    const rightCatalog = new Catalog(right);
    const a = new Indexer(left, leftJobs, leftCatalog, extractor);
    const b = new Indexer(right, rightJobs, rightCatalog, extractor);
    try {
      const grant = id();
      left.run('INSERT INTO grants VALUES (?,?,?,?,?)', grant, 'library', root, 1, 0);
      assert.equal(left.about().library_id, right.about().library_id);
      assert.equal(right.about().journal_mode, 'wal');
      assert.equal(right.about().fts5, true);
      const first = a.register(grant);
      assert.equal(b.refresh(grant), first.job_id);
      const original = await leftJobs.wait(first.job_id);
      assert.equal(original.state, 'complete', original.error ?? '');
      const [version] = rightCatalog.find({ type: 'pmid', value: '123' });
      assert.ok(version);
      const [link] = rightCatalog.activeLinks(version.id);
      assert.equal(b.page(link, 2).layout, 'empty_or_image');
      assert.equal(b.find(link, ['123 participants'])[0].page, 3);
      await copyFile(target, join(root, 'copy.pdf'));
      const inverse = await rightJobs.wait(b.refresh(grant));
      assert.equal(JSON.parse(inverse.summary).extracted, 0);
      assert.equal(JSON.parse(inverse.summary).duplicate_paths, 1);
    } finally {
      await leftJobs.close();
      await rightJobs.close();
      await extractor.close();
      left.close();
      right.close();
    }
    const reopened = await Store.open(home);
    try {
      assert.equal(reopened.one<{ count: number }>('SELECT COUNT(*) count FROM pages')?.count, 3);
    } finally {
      reopened.close();
    }
  });
});

test('section 6: split Word runs, fields, media, table and footnote survive a verified copy', async () => {
  await temporary('citation-review-word-', async (base) => {
    const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const source = pack({
      '[Content_Types].xml': bytes('<Types/>'),
      'word/document.xml': bytes(
        '<w:document xmlns:w="' +
          w +
          '"><w:body><w:p><w:r><w:t xml:space="preserve">Claim [PM</w:t></w:r>' +
          '<w:r><w:rPr><w:b/></w:rPr><w:t>ID 123]</w:t></w:r></w:p>' +
          '<w:p><w:fldSimple w:instr="CITATION"><w:r><w:t>[PMID 123]</w:t></w:r></w:fldSimple></w:p>' +
          '<w:p><w:ins><w:r><w:t>[PMID 123]</w:t></w:r></w:ins></w:p>' +
          '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Table</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
          '<w:p><w:r><w:drawing/></w:r></w:p><w:sectPr/></w:body></w:document>'
      ),
      'word/footnotes.xml': bytes(
        '<w:footnotes xmlns:w="' +
          w +
          '"><w:footnote w:id="1"><w:p><w:r><w:t>Footnote</w:t></w:r></w:p></w:footnote></w:footnotes>'
      ),
      'word/media/test.png': Uint8Array.of(1, 2, 3),
      'word/_rels/document.xml.rels': bytes('<Relationships/>'),
    });
    const path = join(base, '합성 (원본).docx');
    await writeFile(path, source);
    const documents = new Documents(base, assets);
    const scan = await documents.scan(path);
    assert.equal(scan.paragraphs[0].text, 'Claim [PMID 123]');
    assert.ok(scan.paragraphs[1].protected.length);
    assert.ok(scan.paragraphs[2].protected.length);
    await assert.rejects(documents.apply(path, scan, makePlan(scan, 1)), {
      code: 'protected_document_range',
    });
    const result = await documents.apply(path, scan, makePlan(scan));
    assert.equal(sha(await readFile(path)), sha(source));
    const output = archive(result.data);
    assert.deepEqual(output['word/media/test.png'], Uint8Array.of(1, 2, 3));
    assert.equal(sha(output['word/footnotes.xml']), sha(archive(source)['word/footnotes.xml']));
    assert.equal(
      sha(output['word/_rels/document.xml.rels']),
      sha(archive(source)['word/_rels/document.xml.rels'])
    );
    assert.match(Buffer.from(output['word/document.xml']).toString(), /Claim \[1\]/u);
  });
});

test('section 6: Markdown keeps literal syntax, original bytes and an isolated reference area', async () => {
  await temporary('citation-review-markdown-', async (base) => {
    const path = join(base, 'source.md');
    const source =
      'Claim [PMID 123].\r\n\r\n[independent](https://example.test)\r\n\r\n' +
      String.fromCharCode(96).repeat(3) +
      '\r\n[PMID 123]\r\n' +
      String.fromCharCode(96).repeat(3) +
      '\r\n';
    await writeFile(path, source);
    const documents = new Documents(base, assets);
    const scan = await documents.scan(path);
    assert.equal(scan.paragraphs.length, 2);
    const result = await documents.apply(path, scan, makePlan(scan));
    assert.match(Buffer.from(result.data).toString(), /Claim \[1\]\.\r\n/u);
    assert.ok(Buffer.from(result.data).toString().includes('[PMID 123]\r\n'));
    assert.equal(await readFile(path, 'utf8'), source);
  });
});

test(
  'section 6: pinned HWPX patch reopens and preserves the package',
  { skip: !setting('PYTHON') },
  async () => {
    await temporary('citation-review-hwpx-', async (base) => {
      const path = join(base, '원본 (합성).hwpx');
      execFileSync(setting('PYTHON')!, [
        '-I',
        '-c',
        'from hwpx import HwpxDocument\nimport sys\nd=HwpxDocument.new()\nnext(d.text.iter_paragraphs()).paragraph.text="문장 [PMID 123]"\nd.save(sys.argv[1])',
        path,
      ]);
      const documents = new Documents(base, assets);
      const scan = await documents.scan(path);
      const result = await documents.apply(path, scan, makePlan(scan));
      const copy = join(base, 'copy.hwpx');
      await writeFile(copy, result.data);
      const reopened = await documents.scan(copy);
      assert.match(reopened.paragraphs[0].text, /\[1\]/u);
      assert.equal(reopened.paragraphs.at(-1)?.text, '[1] Example. 2025.');
    });
  }
);
