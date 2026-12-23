import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { reference } from '../src/providers/catalog.js';
import { pdfDoiMentions } from '../src/providers/doi.js';
import { analyze } from '../src/verification/manuscript.js';
import { directoryLink, folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);

test('T03 and T04: move, replacement, offline root and symlink boundaries', async () => {
  await temporary('citation-review-move-', async (temp) => {
    const root = await folder(temp, '한글 PDF (합성)');
    const outside = await folder(temp, 'outside');
    const initial = pdf(
      'Initial synthetic study',
      ['Kim J', '2025', 'PMID 310'],
      3,
      'The sample contained 10 cases.'
    );
    await writeFile(join(root, 'original.pdf'), initial);
    await writeFile(
      join(outside, 'private.pdf'),
      pdf('Private synthetic study', ['Kim J', '2025', 'PMID 311'], 3, 'Outside grant.')
    );
    await directoryLink(outside, join(root, 'escape'));
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      const library = engine.index.register(await engine.localGrant('library', root));
      const first = await engine.jobs.wait(library.job_id);
      assert.equal(first.state, 'complete', first.error ?? '');
      const [version] = engine.catalog.find({ type: 'pmid', value: '310' });
      const [link] = engine.catalog.activeLinks(version.id);
      assert.ok(link);
      assert.equal(engine.catalog.find({ type: 'pmid', value: '311' }).length, 0);
      await rename(join(root, 'original.pdf'), join(root, 'moved.pdf'));
      const moved = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(JSON.parse(moved.summary).extracted, 0);
      assert.equal(engine.catalog.activeLinks(version.id)[0].hash, link.hash);
      const parked = join(temp, 'disconnected');
      await rename(root, parked);
      const offline = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(JSON.parse(offline.error!).code, 'root_offline');
      assert.equal(engine.index.statusIncomplete(), true);
      assert.equal(await engine.index.inspectBlob(link.hash), 'unavailable');
      assert.equal(engine.index.paths(link.hash).length, 1);
      await rename(parked, root);
      await writeFile(
        join(root, 'moved.pdf'),
        pdf('Initial synthetic study', ['Kim J', '2025', 'PMID 310'], 3, 'The sample contained 12 cases.')
      );
      assert.equal(await engine.index.inspectBlob(link.hash), 'changed');
      const replaced = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(replaced.state, 'complete');
      assert.equal(JSON.parse(replaced.summary).extracted, 1);
      assert.notEqual(engine.catalog.activeLinks(version.id)[0].hash, link.hash);
      assert.equal(engine.index.page(link, 3).raw.trim(), 'The sample contained 10 cases.');
    } finally {
      await engine.close();
    }
  });
});

test('T05: wrapped titles corroborate identifiers, while scans and inconsistent titles require review', async () => {
  await temporary('citation-review-identity-', async (temp) => {
    const root = await folder(temp, 'pdf');
    const witness = ['Kim J', '2025', 'DOI 10.0000/test.wrapped', 'PMID 77777'];
    await writeFile(
      join(root, 'wrapped.pdf'),
      pdf('Synthetic study with', ['a title in two lines', ...witness], 3, 'Full text.')
    );
    await writeFile(
      join(root, 'similar.pdf'),
      pdf('Entirely different title', witness, 3, 'A different study.')
    );
    await writeFile(join(root, 'scanned.pdf'), pdf('', [], 3, ''));
    await writeFile(join(root, 'invalid.pdf'), Buffer.from('invalid input'));
    await writeFile(
      join(root, 'locked.pdf'),
      pdf('Locked sample', ['Kim J', '2025', 'PMID 801'], 3, 'Restricted', true)
    );
    await writeFile(
      join(root, 'compiled.pdf'),
      pdf('Collection title', ['Kim J', '2025', 'PMID 799'], 3, ['Later paper', 'Park S', '2026', 'PMID 800'])
    );
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      const version = engine.catalog.save(
        {
          bib: {
            title: 'Synthetic study with a title in two lines',
            kind: 'article',
            authors: ['Kim J'],
            year: '2025',
            identifiers: [
              { type: 'doi', value: '10.0000/test.wrapped' },
              { type: 'pmid', value: '77777' },
            ],
          },
          edition: 'published',
          events: [],
        },
        'imported'
      );
      const rootInfo = engine.index.register(await engine.localGrant('library', root));
      const result = await engine.jobs.wait(rootInfo.job_id);
      assert.equal(result.state, 'complete');
      const state = engine.jobs.status(rootInfo.job_id);
      assert.ok(state.files.some((row) => row.state === 'pdf_invalid'));
      assert.ok(state.files.some((row) => row.state === 'pdf_encrypted'));
      const records = engine.index.localFiles();
      assert.ok(records.some((row) => row.status === 'ambiguous'));
      assert.ok(records.some((row) => row.status === 'image_only'));
      assert.ok(records.some((row) => row.status === 'compound_candidate'));
      const [link] = engine.catalog.activeLinks(version.id);
      assert.equal(engine.catalog.activeLinks(version.id).length, 1);
      assert.equal(engine.index.paths(link.hash)[0].name, 'wrapped.pdf');
      // A link a person chose in an earlier release keeps its pages.
      engine.store.tx(() => engine.catalog.attach(version.id, link.hash, 1, 2, 'human'));
      engine.catalog.save(
        { bib: version.bib, edition: 'published', events: [], key: 'reimport' },
        'crossref'
      );
      assert.equal(engine.catalog.activeLinks(version.id)[0].last_page, 2);
      assert.equal(engine.catalog.activeLinks(version.id)[0].method, 'human');
    } finally {
      await engine.close();
    }
  });
});

test('publisher RIS and wrapped self-citations match in either import order without guessing', async () => {
  await temporary('citation-review-publisher-', async (temp) => {
    const root = await folder(temp, 'pdf');
    const records = join(temp, 'publisher.ris');
    const first = 'An observational reporting checklist';
    const second = 'An updated reporting checklist';
    const a = '10.0000/journal.example.0040296';
    const b = '10.0000/journal.example.1003583';
    const ris = (title: string, year: string, fields: string[]) =>
      ['TY  - JOUR', 'T1  - ' + title, 'A1  - Kim, J', 'Y1  - ' + year, ...fields, 'ER  - ', ''].join('\n');
    await writeFile(
      records,
      ris(first, '2007', ['UR  - https://doi.org/' + a]) + ris(second, '2021', ['M3  - doi:' + b])
    );
    const bare = ['J Kim', 'Citation: Kim J (2007). Sample. 10.0000/journal.example.', '0040296'];
    const footer = [
      'J Kim',
      '2020',
      'https://doi.org/' + b,
      'Citation: Kim J (2021). https://doi.org/10.0000/journal.',
      'example.1003583',
    ];
    const papers: [string, string, string[]][] = [
      ['bare', first, bare],
      ['repeated', second, footer],
      ['different', 'Different manuscript title', bare],
      ['unlabelled', first, ['J Kim', '2007', 'A related paper ' + a]],
      ['conflicting', second, [...footer, 'https://doi.org/' + a]],
    ];
    for (const [file, title, lines] of papers) {
      await writeFile(join(root, file + '.pdf'), pdf(title, lines, 2, 'Results.'));
    }
    for (const order of ['before', 'after']) {
      const engine = await Engine.open(assets, { home: join(temp, order), create: true });
      try {
        const grant = await engine.localGrant('references', records);
        if (order === 'before') await engine.importReferences(grant);
        const job = engine.index.register(await engine.localGrant('library', root));
        assert.equal((await engine.jobs.wait(job.job_id)).state, 'complete');
        if (order === 'after') await engine.importReferences(grant);
        for (const [doi, filename] of [
          [a, 'bare.pdf'],
          [b, 'repeated.pdf'],
        ]) {
          const versions = engine.catalog.find({ type: 'doi', value: doi });
          assert.equal(versions.length, 1);
          const links = engine.catalog.activeLinks(versions[0].id);
          assert.equal(links.length, 1);
          assert.equal(engine.index.paths(links[0].hash)[0].name, filename);
        }
      } finally {
        await engine.close();
      }
    }
  });
});

test('every physical break inside a DOI preserves the full identifier as a candidate', () => {
  for (const doi of [
    '10.1016/j.jdent.2020.103456',
    '10.1186/s12903-020-01234-5',
    '10.1371/journal.pmed.0040296',
  ]) {
    for (let end = 1; end < doi.length; end++) {
      for (const prefix of ['DOI: ', 'Citation: Kim (2020). ', 'https://doi.org/']) {
        const text = prefix + doi.slice(0, end) + '\n' + doi.slice(end) + '\n03080 Seoul';
        const mentions = pdfDoiMentions(text);
        assert.equal(mentions.length, 1, text);
        assert.ok(mentions[0].values.includes(doi), text);
      }
    }
  }
});

test('a complete header DOI followed by prose can identify a PDF without imported records', async () => {
  await temporary('citation-review-doi-only-', async (root) => {
    const folderName = await folder(root, 'papers');
    const engine = await Engine.open(assets, { home: join(root, 'db'), create: true });
    try {
      for (const extra of [false, true]) {
        const doi = extra ? '10.1000/both' : '10.1000/single';
        const lines = ['Kim J', '2020', ...(extra ? ['PMID 6700'] : []), 'DOI: ' + doi, 'Abstract follows.'];
        await writeFile(
          join(folderName, String(extra) + '.pdf'),
          pdf('An original study ' + doi, lines, 2, 'Results.')
        );
      }
      const registered = engine.index.register(await engine.localGrant('library', folderName));
      assert.equal((await engine.jobs.wait(registered.job_id)).state, 'complete');
      for (const value of ['10.1000/both', '10.1000/single']) {
        const matches = engine.catalog.find({ type: 'doi', value });
        assert.equal(matches.length, 1);
        assert.equal(engine.catalog.activeLinks(matches[0].id).length, 1);
      }
    } finally {
      await engine.close();
    }
  });
});

test('DOI line breaks resolve only against complete catalog identifiers in either import order', async () => {
  await temporary('citation-review-doi-', async (base) => {
    const root = await folder(base, 'papers');
    const title = 'A synthetic observational study';
    const a = '10.1016/j.jdent.2020.103456';
    const b = '10.1186/s12903-020-01234-5';
    const c = '10.1234/editorial.supplement-A';
    const url = 'https://doi.org/';
    const entries: [string, string[], string?][] = [
      ['dent', [url + a, 'Citation: Kim (2020). 10.1016/j.', 'jdent.2020.103456'], a],
      ['hyphen', [url + b, 'Citation: Kim (2020). 10.1186/s12903-020-', '01234-5'], b],
      ['data', [url + a, 'Citation: Kim (2020). ' + a, 'Data are in Dryad 10.5061/dryad.abc12'], a],
      ['address', [url + a + '.', '03080 Seoul'], a],
      ['letters', ['Citation: Kim (2020). 10.1234/edi', 'torial.supp', 'lement-A'], c],
      ['label', ['DOI: 10.1186/s12903-020-', '01234-5'], b],
      ['brackets', ['[doi:' + a + ']'], a],
      ['angle', ['<' + url + b + '>'], b],
      ['comma', ['doi:' + a + ',PMID:1'], a],
      ['unrelated', ['A related paper ' + a]],
      ['conflict', [url + a, 'Citation: Kim (2020). ' + b]],
      ['prefix', [url + a + '7']],
      ['two-possible', [url + '10.9999/item', 'part']],
    ];
    for (const [file, lines] of entries)
      await writeFile(join(root, file + '.pdf'), pdf(title, ['Kim J', '2020', ...lines], 2, 'Results.'));
    for (const order of ['first', 'last']) {
      const engine = await Engine.open(assets, { home: join(base, order), create: true });
      try {
        const register = () => {
          for (const value of [a, b, c, '10.9999/item', '10.9999/itempart'])
            engine.catalog.save(
              {
                bib: {
                  title,
                  kind: 'article',
                  authors: ['Kim J'],
                  year: '2020',
                  identifiers: [{ type: 'doi', value }],
                },
                edition: 'published',
                events: [],
              },
              'imported'
            );
        };
        if (order === 'first') register();
        const job = engine.index.register(await engine.localGrant('library', root));
        assert.equal((await engine.jobs.wait(job.job_id)).state, 'complete');
        if (order === 'last') register();
        for (const value of [a, b, c, '10.9999/item', '10.9999/itempart']) {
          const [version] = engine.catalog.find({ type: 'doi', value });
          const actual = engine.catalog
            .activeLinks(version.id)
            .flatMap((link) => engine.index.paths(link.hash).map((item) => item.name));
          const expected = entries.filter(([, , doi]) => doi === value).map(([name]) => name + '.pdf');
          assert.deepEqual(actual.sort(), expected.sort(), order + ' ' + value);
        }
      } finally {
        await engine.close();
      }
    }
  });
});

test('T07: numeric ranges, author-year a/b and duplicate note names stay distinct', async () => {
  await temporary('citation-review-markers-', async (temp) => {
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      for (const [name, expected] of [
        ['numeric.md', [3, 1, 1, 2, 1]],
        ['authors.md', [1, 1, 1]],
      ] as const) {
        const path = join(temp, name);
        await writeFile(path, await readFile(join('fixtures', 'exchange', name)));
        const scanned = analyze(await engine.documents.scan(path), () => false);
        assert.deepEqual(
          scanned.markers.map((marker) => marker.references.length),
          expected
        );
        assert.equal(scanned.entries.length, 3);
        assert.equal(scanned.diagnostics.length, 0);
      }
      const names: string[] = [];
      for (const location of ['first', 'second']) {
        const path = join(await folder(temp, location), 'ISO Synthetic.md');
        await writeFile(path, '# ISO Synthetic\n\nkind: standard\n');
        await engine.importReferences(await engine.localGrant('note', path));
        names.push(path);
      }
      const ambiguous = engine.catalog
        .find(reference('note', 'ISO Synthetic')!)
        .map((version) => engine.referenceLabel(version.id));
      assert.equal(ambiguous.length, 2);
      assert.ok(names.every((path) => !JSON.stringify(ambiguous).includes(path)));
    } finally {
      await engine.close();
    }
  });
});
