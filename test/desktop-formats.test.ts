import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { Documents } from '../src/documents/documents.js';
import { editFingerprint, type Edit } from '../src/documents/types.js';
import { parseExchange, writeExchange } from '../src/providers/exchange.js';
import { Catalog, type SourceRecord } from '../src/providers/catalog.js';
import { Store } from '../src/storage/store.js';
import { temporary, folder } from './synthetic.js';

const office = process.env.MED_REF_SOFFICE;
const python = process.env.MED_REF_PYTHON;
const practice = join(process.cwd(), 'practice');

function identity({ bib }: SourceRecord) {
  return {
    kind: bib.kind,
    title: bib.title,
    authors: bib.authors,
    identifiers: bib.identifiers,
    journal: bib.journal,
    year: bib.year,
  };
}

test('T13: three import formats agree on Korean study titles, authors and identifiers', async () => {
  let expected;
  for (const format of ['xml', 'ris', 'bib'] as const) {
    const text = await readFile(join('fixtures', 'exchange', 'articles.' + format), 'utf8');
    const { records } = parseExchange(text, format);
    assert.equal(records.length, 3);
    expected ??= records.map(identity);
    assert.equal(records[0].bib.title, '구강보건 서비스 이용 특성에 관한 연구');
    assert.deepEqual(records[2].bib.authors, ['Lee, S', 'Choi, M', 'Jung, H']);
    assert.deepEqual(records[1].bib.identifiers, [{ type: 'doi', value: '10.0000/round.two' }]);
    assert.deepEqual(records.map(identity), expected);
    for (const target of ['ris', 'bib'] as const) {
      const output = writeExchange(
        records.map((entry) => entry.bib),
        target
      );
      const roundtrip = parseExchange(output.text, target);
      assert.deepEqual(roundtrip.records.map(identity), expected);
    }
  }
});

test('T13: parentheses in BibTeX prose and duplicate keys cannot hide identifiers or merge papers', async () => {
  const first = parseExchange(
    '@article{kim2025, title={First}, abstract={1) x, 2) y}, doi={10.0000/one}}',
    'bib'
  );
  const second = parseExchange(
    '@article(kim2025, title="Second (a)", abstract={3) z}, doi={10.0000/two})',
    'bib'
  );
  await temporary('med-ref-citekeys-', async (home) => {
    const db = await Store.open(home, true);
    try {
      const catalog = new Catalog(db);
      const a = catalog.save(first.records[0], 'imported');
      const b = catalog.save(second.records[0], 'imported');
      assert.notEqual(a.id, b.id);
      assert.equal(catalog.find({ type: 'doi', value: '10.0000/one' })[0].bib.title, 'First');
      assert.equal(catalog.find({ type: 'doi', value: '10.0000/two' })[0].bib.title, 'Second (a)');
    } finally {
      db.close();
    }
  });
});

test('T13: EndNote accession numbers represent PMIDs only with PubMed provenance', () => {
  const item =
    '<xml><records><record><titles><title>Example</title></titles>' +
    '<accession-num>99000099</accession-num><remote-database-name>PubMed</remote-database-name>' +
    '</record></records></xml>';
  const pubmed = parseExchange(item, 'xml');
  assert.deepEqual(pubmed.records[0].bib.identifiers, [{ type: 'pmid', value: '99000099' }]);
  const other = parseExchange(item.replace('PubMed', 'TestLibrary'), 'xml');
  assert.deepEqual(other.records[0].bib.identifiers, []);
  assert.ok(other.warnings.length);
});

for (const input of ['md', 'docx', 'doc', 'hwpx', 'hwp']) {
  const skip = (input === 'doc' && !office) || (input.startsWith('hwp') && !python);
  test('T08/T09: apply, reopen and compare the eight markers in ' + input, { skip }, async () => {
    await temporary('med-ref-formats-', async (base) => {
      const work = await folder(base, '한글 경로 (실습)');
      const path = join(work, '원고.' + input);
      if (input === 'doc') {
        const profile = pathToFileURL(join(base, 'lo-profile')).href;
        const source = join(work, '원고.docx');
        await copyFile(join(practice, 'student.docx'), source);
        execFileSync(office!, [
          '-env:UserInstallation=' + profile,
          '--headless',
          '--convert-to',
          'doc:MS Word 97',
          '--outdir',
          work,
          source,
        ]);
      } else if (input.startsWith('hwp')) {
        // The experimental writer is used only to generate a disposable legacy test input.
        const generate = [
          'from hwpx import HwpxDocument',
          'from pathlib import Path',
          'import sys',
          'doc = HwpxDocument.new()',
          'for line in Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():',
          '    if line.strip(): doc.add_paragraph(line)',
          'doc.save(sys.argv[2], format=sys.argv[3])',
        ].join('\n');
        execFileSync(python!, ['-I', '-c', generate, join(practice, 'student.md'), path, input]);
      } else {
        await copyFile(join(practice, 'student.' + input), path);
      }

      const source = await readFile(path);
      const docs = new Documents(base, new URL('.', import.meta.url));
      const scan = await docs.scan(path);
      if (input === 'hwp') {
        const baseline = join(base, 'baselines', scan.baselineHash + '.hwpx');
        await writeFile(baseline, 'incomplete');
        const recovered = await docs.scan(path);
        assert.equal(recovered.baselineHash, scan.baselineHash);
        assert.ok((await readFile(baseline)).byteLength > 10);
      }
      const numbers = [1, 2, 1, 3, 4, 5, 6, 2];
      const edits: Edit[] = [];
      for (const [paragraph, item] of scan.paragraphs.entries()) {
        const start = item.text.indexOf('[');
        if (start === -1) continue;
        const end = item.text.indexOf(']', start) + 1;
        edits.push({
          paragraph,
          start,
          end,
          original: item.text.slice(start, end),
          text: '[' + numbers[edits.length] + ']',
          fingerprint: editFingerprint(item, start, end),
        });
      }
      assert.equal(edits.length, numbers.length);
      const bibliography = ['A', 'B', 'ISO 3950', 'C', 'D', 'E'].map((item, i) => i + 1 + '. ' + item);
      const result = await docs.apply(path, scan, {
        hash: scan.hash,
        edits,
        bibliography,
        bibliographyParagraphs: [],
      });
      const extension = input === 'doc' ? 'docx' : input === 'hwp' ? 'hwpx' : input;
      assert.equal(result.extension, extension);
      const copy = join(work, '사본.' + extension);
      await writeFile(copy, result.data, { flag: 'wx' });
      const reopened = await docs.scan(copy);
      const text = reopened.paragraphs.map((p) => p.text);
      for (const edit of edits) {
        const line = scan.paragraphs[edit.paragraph].text;
        assert.ok(text.includes(line.replace(edit.original, edit.text)));
      }
      assert.ok(text.includes(bibliography[5]));
      assert.deepEqual(await readFile(path), source);
    });
  });
}
