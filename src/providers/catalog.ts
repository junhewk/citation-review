import { z } from 'zod';
import { compact, ensure, fromJson, id, json, key, now, parse, sha, stable } from '../core/common.js';
import type { Store } from '../storage/store.js';
import type { PdfIdentity } from '../indexing/pdf-types.js';
import { normalizeDoi, pdfDoiMentions } from './doi.js';

export const refSchema = z.object({
  type: z.enum(['pmid', 'doi', 'pmcid', 'isbn', 'note', 'local']),
  value: z.string().trim().min(1).max(400),
});
export type Reference = z.infer<typeof refSchema>;
const publications = ['article', 'standard', 'patent', 'book', 'web', 'thesis', 'report', 'other'] as const;
export const bibSchema = z.object({
  title: z.string().trim().min(1).max(2000),
  kind: z.enum(publications).default('article'),
  authors: z.array(z.string().max(500)).max(300).default([]),
  year: z.string().max(20).optional(),
  journal: z.string().max(500).optional(),
  journalAbbreviation: z.string().max(500).optional(),
  language: z.string().max(40).optional(),
  volume: z.string().max(60).optional(),
  issue: z.string().max(60).optional(),
  pages: z.string().max(100).optional(),
  articleNumber: z.string().max(100).optional(),
  publisher: z.string().max(500).optional(),
  issn: z.string().max(60).optional(),
  url: z.string().max(1500).optional(),
  abstract: z.string().max(50000).optional(),
  identifiers: z.array(refSchema).max(40).default([]),
  bibliographyOnly: z.boolean().optional(),
});
export type Bib = z.infer<typeof bibSchema>;
export const eventSchema = z.object({
  kind: z.enum([
    'retracted_by',
    'retracts',
    'retracted_and_republished_in',
    'republished_from',
    'corrected_by',
    'corrects',
    'expression_of_concern',
    'expression_of_concern_for',
    'updated_by',
    'updates',
  ]),
  related: refSchema,
  detail: z.string().max(2000).default(''),
});
export type PublicationEvent = z.infer<typeof eventSchema>;
export const sourceRecordSchema = z.object({
  bib: bibSchema,
  edition: z
    .enum(['published', 'preprint', 'accepted', 'republished', 'notice', 'unknown'])
    .default('unknown'),
  events: z.array(eventSchema).max(100).default([]),
  key: z.string().max(500).optional(),
  url: z.string().max(1500).optional(),
});
export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type Version = { id: string; workId: string; edition: SourceRecord['edition']; bib: Bib };
export type Link = {
  version_id: string;
  hash: string;
  first_page: number;
  last_page: number;
  method: string;
  status: string;
};

export function reference(type: Reference['type'], raw: string): Reference | null {
  const value = compact(raw);
  switch (type) {
    case 'doi': {
      const doi = normalizeDoi(value);
      return doi ? { type, value: doi } : null;
    }
    case 'pmid': {
      const pmid = value.replace(/^pmid\s*:?\s*/iu, '');
      return /^\d{1,10}$/u.test(pmid) ? { type, value: pmid } : null;
    }
    case 'pmcid': {
      const pmcid = value.toUpperCase();
      return /^PMC\d{1,10}$/u.test(pmcid) ? { type, value: pmcid } : null;
    }
    case 'isbn': {
      const isbn = value.replace(/[\s-]/gu, '').toUpperCase();
      return /^(?:\d{9}[\dX]|\d{13})$/u.test(isbn) ? { type, value: isbn } : null;
    }
    default:
      return value.length > 0 && value.length <= 400 ? { type, value: key(value) } : null;
  }
}
export function explicitReference(text: string): Reference | null {
  if (/^pmid(?:\s|:)/iu.test(text)) return reference('pmid', text);
  if (/^(?:doi(?:\s|:)|10\.\d{4,9}\/|https?:\/\/(?:dx\.)?doi\.org\/)/iu.test(text))
    return reference('doi', text);
  if (/^PMC\d/iu.test(text)) return reference('pmcid', text);
  if (/^isbn(?:\s|:)/iu.test(text)) return reference('isbn', text.replace(/^isbn\s*:?\s*/iu, ''));
  return null;
}

const sourceRank: Record<string, number> = {
  manual: 0,
  pubmed: 1,
  crossref: 2,
  openalex: 3,
  europepmc: 4,
  imported: 5,
  note: 5,
  pdf: 6,
};
const strong = (bib: Bib) => bib.identifiers.filter((item) => !['note', 'local'].includes(item.type));
const titleKey = (text: string) =>
  key(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const surname = (name: string) => titleKey(name).split(' ')[0] ?? '';
const versionSignature = (bib: Bib, edition: string) =>
  sha(
    stable({
      title: titleKey(bib.title),
      surname: surname(bib.authors[0] ?? ''),
      year: bib.year,
      edition,
    })
  );
const relatedReverse: Partial<Record<PublicationEvent['kind'], PublicationEvent['kind']>> = {
  retracts: 'retracted_by',
  retracted_by: 'retracts',
  retracted_and_republished_in: 'republished_from',
  republished_from: 'retracted_and_republished_in',
  corrected_by: 'corrects',
  corrects: 'corrected_by',
  expression_of_concern: 'expression_of_concern_for',
  expression_of_concern_for: 'expression_of_concern',
  updated_by: 'updates',
  updates: 'updated_by',
};
const live = `(EXISTS (SELECT 1 FROM paths p JOIN grants g ON g.id=p.root_id
  WHERE p.hash=l.hash AND p.status='ready' AND g.active=1)
  OR EXISTS (SELECT 1 FROM cache_files c WHERE c.hash=l.hash AND c.state='ready'))`;

export class Catalog {
  constructor(private readonly store: Store) {}

  private decode(row: { id: string; work_id: string; edition: Version['edition']; bib: string }): Version {
    return { id: row.id, workId: row.work_id, edition: row.edition, bib: fromJson<Bib>(row.bib) };
  }

  version(versionId: string) {
    const row = this.store.one<{ id: string; work_id: string; edition: Version['edition']; bib: string }>(
      'SELECT * FROM versions WHERE id=?',
      versionId
    );
    ensure(row, 'unknown_version', 'Resolve a reference or select an imported record.');
    return this.decode(row);
  }

  find(input: Reference) {
    const ref = reference(input.type, input.value);
    if (!ref) return [];
    return this.store
      .all<{
        id: string;
        work_id: string;
        edition: Version['edition'];
        bib: string;
      }>('SELECT v.* FROM identifiers i JOIN versions v ON v.id=i.version_id WHERE i.type=? AND i.value=? ORDER BY v.created, v.id', ref.type, ref.value)
      .map((row) => this.decode(row));
  }

  save(input: SourceRecord, source: string, options: { distinct?: boolean; reason?: string } = {}) {
    return this.store.tx(() => this.put(input, source, options));
  }

  put(input: SourceRecord, source: string, options: { distinct?: boolean; reason?: string } = {}) {
    const record = parse(sourceRecordSchema, input);
    const bib = {
      ...record.bib,
      identifiers: record.bib.identifiers.flatMap((item) => reference(item.type, item.value) ?? []),
    };
    const found = new Map(
      strong(bib).flatMap((ref) => this.find(ref).map((version) => [version.id, version] as const))
    );
    const matches = [...found.values()].filter((version) => {
      if (version.edition !== 'unknown' && record.edition !== 'unknown' && version.edition !== record.edition)
        return false;
      if (titleKey(version.bib.title) !== titleKey(bib.title)) return false;
      if (version.bib.year && bib.year && version.bib.year !== bib.year) return false;
      if (
        version.bib.authors.length &&
        bib.authors.length &&
        surname(version.bib.authors[0]) !== surname(bib.authors[0])
      )
        return false;
      const yearCorroborates = !!version.bib.year && !!bib.year && version.bib.year === bib.year;
      const authorCorroborates =
        version.bib.authors.length > 0 &&
        bib.authors.length > 0 &&
        surname(version.bib.authors[0]) === surname(bib.authors[0]);
      if (!yearCorroborates && !authorCorroborates && (source === 'note' || source === 'manuscript'))
        return false;
      return !strong(bib).some((ref) => {
        const sameType = strong(version.bib).filter((item) => item.type === ref.type);
        return sameType.length && !sameType.some((item) => item.value === ref.value);
      });
    });
    const recordKey =
      record.key ??
      sha(stable({ title: bib.title, refs: bib.identifiers, year: bib.year, edition: record.edition }));
    const existing = this.store.all<{ version_id: string }>(
      'SELECT version_id FROM records WHERE source=? AND key=?',
      source,
      recordKey
    );
    let versionId =
      existing.length === 1
        ? existing[0].version_id
        : !options.distinct && matches.length === 1
          ? matches[0].id
          : undefined;
    if (!versionId) {
      versionId = id();
      const earlier = record.events.find((event) => event.kind === 'republished_from');
      const predecessor = earlier ? this.find(earlier.related) : [];
      const workId = predecessor.length === 1 ? predecessor[0].workId : id();
      this.store.run('INSERT OR IGNORE INTO works VALUES (?,?)', workId, now());
      this.store.run(
        'INSERT INTO versions VALUES (?,?,?,?,?,?)',
        versionId,
        workId,
        record.edition,
        json(bib),
        versionSignature(bib, record.edition),
        now()
      );
    }
    this.store.run(
      `INSERT INTO records VALUES (?,?,?,?,?,?,?) ON CONFLICT(version_id,source,key) DO UPDATE SET
      retrieved=excluded.retrieved,url=excluded.url,data=excluded.data,reason=excluded.reason`,
      versionId,
      source,
      recordKey,
      now(),
      record.url ?? null,
      json(bib),
      options.reason ?? 'source_record'
    );
    for (const ref of bib.identifiers) {
      this.store.run('INSERT OR IGNORE INTO identifiers VALUES (?,?,?)', ref.type, ref.value, versionId);
    }
    const records = this.records(versionId).sort(
      (a, b) => (sourceRank[a.source] ?? 4) - (sourceRank[b.source] ?? 4) || b.retrieved - a.retrieved
    );
    const merged = { ...records[0].bib };
    for (const entry of records.slice(1)) {
      for (const [field, value] of Object.entries(entry.bib)) {
        if (field === 'identifiers') continue;
        const current = (merged as Record<string, unknown>)[field];
        if (current === undefined || current === '' || (Array.isArray(current) && current.length === 0)) {
          Object.assign(merged, { [field]: value });
        }
      }
    }
    merged.identifiers = this.store.all<Reference>(
      'SELECT type,value FROM identifiers WHERE version_id=? ORDER BY type,value',
      versionId
    );
    const existingVersion = this.version(versionId);
    const edition = existingVersion.edition === 'unknown' ? record.edition : existingVersion.edition;
    this.store.run(
      'UPDATE versions SET bib=?, edition=?, signature=? WHERE id=?',
      json(merged),
      edition,
      versionSignature(merged, edition),
      versionId
    );
    let changed =
      !existing.length || existingVersion.edition !== edition || stable(existingVersion.bib) !== stable(merged);
    for (const event of record.events) {
      const related = reference(event.related.type, event.related.value);
      if (
        related &&
        !merged.identifiers.some((item) => item.type === related.type && item.value === related.value)
      ) {
        const updated = this.store.run(
          `INSERT INTO events VALUES (?,?,?,?,?,?,?) ON CONFLICT(version_id,kind,relation,source)
          DO UPDATE SET retrieved=excluded.retrieved, detail=excluded.detail WHERE events.detail<>excluded.detail`,
          id(),
          versionId,
          event.kind,
          json(related),
          source,
          now(),
          event.detail
        );
        if (updated) changed = true;
      }
    }
    if (changed && (source === 'manual' || source === 'imported' || source === 'note'))
      this.store.set('catalog_revision', id());
    this.matchPending(versionId);
    return this.version(versionId);
  }

  records(versionId: string) {
    return this.store
      .all<{
        source: string;
        key: string;
        retrieved: number;
        url: string | null;
        data: string;
        reason: string;
      }>('SELECT * FROM records WHERE version_id=? ORDER BY source,key', versionId)
      .map(({ data, ...row }) => ({ ...row, bib: fromJson<Bib>(data) }));
  }

  notes(label: string) {
    return this.find({ type: 'note', value: label });
  }

  events(versionId: string) {
    const version = this.version(versionId);
    const self = this.store.all<{
      kind: PublicationEvent['kind'];
      relation: string;
      source: string;
      detail: string;
    }>(
      'SELECT kind,relation,source,detail FROM events WHERE version_id=? ORDER BY kind,relation,source',
      versionId
    );
    const primary = version.bib.identifiers.find((ref) => ref.type === 'pmid' || ref.type === 'doi');
    if (primary) {
      for (const ref of strong(version.bib)) {
        const incoming = this.store.all<{
          kind: PublicationEvent['kind'];
          version_id: string;
          source: string;
          detail: string;
        }>(
          'SELECT kind,version_id,source,detail FROM events WHERE relation=? AND version_id<>?',
          json(ref),
          versionId
        );
        for (const row of incoming) {
          const kind = relatedReverse[row.kind];
          const other =
            strong(this.version(row.version_id).bib).find((item) => item.type === ref.type) ??
            strong(this.version(row.version_id).bib)[0];
          if (kind && other)
            self.push({ kind, relation: json(other), source: row.source, detail: row.detail });
        }
      }
    }
    const unique = new Map(self.map((item) => [stable(item), item]));
    return [...unique.values()].map(({ relation, ...row }) => ({
      ...row,
      related: fromJson<Reference>(relation),
    }));
  }

  relationGraph(versionId: string, depth = 2) {
    const visited = new Set<string>();
    const queue = [{ versionId, depth }];
    const graph = [];
    while (queue.length && visited.size < 30) {
      const item = queue.shift()!;
      if (visited.has(item.versionId)) continue;
      visited.add(item.versionId);
      const events = this.events(item.versionId);
      graph.push({ version_id: item.versionId, events });
      if (item.depth > 0) {
        for (const event of events) {
          for (const related of this.find(event.related))
            queue.push({ versionId: related.id, depth: item.depth - 1 });
        }
      }
    }
    return graph;
  }

  activeLinks(versionId: string) {
    return this.store.all<Link>(
      "SELECT l.* FROM file_links l WHERE l.version_id=? AND l.status IN ('confirmed','matched') AND " +
        live +
        " ORDER BY l.method='human' DESC, l.hash, l.first_page",
      versionId
    );
  }

  attach(versionId: string, hash: string, first: number, last: number, method: 'human' | 'identity') {
    this.version(versionId);
    const blob = this.store.one<{ page_count: number }>('SELECT page_count FROM blobs WHERE hash=?', hash);
    ensure(
      blob &&
        Number.isInteger(first) &&
        Number.isInteger(last) &&
        first >= 1 &&
        last >= first &&
        last <= blob.page_count,
      'invalid_page_range',
      'Use physical pages within the selected PDF.'
    );
    this.store.run(
      "INSERT INTO file_links VALUES (?,?,?,?,?,?) ON CONFLICT(version_id,hash,first_page) DO UPDATE SET last_page=excluded.last_page,method=excluded.method,status=excluded.status WHERE file_links.method <> 'human' OR excluded.method = 'human'",
      versionId,
      hash,
      first,
      last,
      method,
      method === 'human' ? 'confirmed' : 'matched'
    );
  }

  private matchPending(versionId: string) {
    const version = this.version(versionId);
    for (const ref of strong(version.bib)) {
      if (ref.type !== 'doi' && ref.type !== 'pmid' && ref.type !== 'pmcid') continue;
      const rows = this.store.all<{ hash: string; identity: string; page_count: number }>(
        "SELECT hash, identity, page_count FROM blobs WHERE status IN ('unidentified','identified','ambiguous') AND identity LIKE ?",
        '%' + ref.value + '%'
      );
      for (const row of rows)
        this.matchBlob(row.hash, fromJson<PdfIdentity>(row.identity), row.page_count, false);
    }
  }

  matchBlob(hash: string, identity: PdfIdentity, count: number, generate = true) {
    if (identity.segmentStarts?.length || identity.imageOnly) {
      this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash);
      this.store.run(
        'UPDATE blobs SET status=? WHERE hash=?',
        identity.imageOnly ? 'image_only' : 'compound_candidate',
        hash
      );
      return;
    }
    const lines = identity.header
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const refs: Reference[] = [];
    for (const match of identity.header.matchAll(/(?:^|\n)\s*(PMID|PMCID)\s*:?\s*(\S+)/giu)) {
      const normalized = reference(match[1].toLowerCase() as Reference['type'], match[2]);
      if (normalized && !refs.some((ref) => ref.type === normalized.type && ref.value === normalized.value))
        refs.push(normalized);
    }
    const mentions = identity.doiMentions ?? pdfDoiMentions(identity.header);
    const hasHeaderId = refs.length > 0 || mentions.some((mention) => mention.header);
    const years = new Set(mentions.flatMap((mention) => mention.years));
    // Line endings give alternative readings of one occurrence, not independent
    // votes. Require an exact catalog match shared by all occurrences.
    if (mentions.length) {
      const shared = mentions[0].values.filter((value) =>
        mentions.every((mention) => mention.values.includes(value))
      );
      // A provisional ID generated by indexing this very PDF cannot corroborate
      // a line break. Prefer independent records when a bibliography arrives.
      const known = shared.filter((value) =>
        this.store.one(
          "SELECT 1 FROM identifiers i JOIN records r ON i.version_id=r.version_id WHERE i.type='doi' AND i.value=? AND r.source<>'pdf' LIMIT 1",
          value
        )
      );
      if (!shared.length || known.length > 1) {
        this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash);
        this.store.run("UPDATE blobs SET status='ambiguous' WHERE hash=?", hash);
        return;
      }
      const literal = mentions.find((item) => item.header && shared.includes(item.values[0]));
      const value = known[0] ?? literal?.values[0];
      if (value) refs.push({ type: 'doi', value });
    }
    const lead = lines.slice(0, 6);
    const titles = lead.flatMap((line, i) => [
      titleKey(line),
      ...[2, 3, 4]
        .filter((length) => i + length <= lead.length)
        .map((length) => titleKey(lead.slice(i, i + length).join(' '))),
    ]);
    const candidates = new Map(refs.flatMap((ref) => this.find(ref).map((item) => [item.id, item] as const)));
    const matches = [...candidates.values()].filter((item) => {
      const expected = titleKey(item.bib.title);
      const author = surname(item.bib.authors[0] ?? '');
      const authorOkay =
        author &&
        titleKey(identity.author + ' ' + lines.slice(0, 10).join(' '))
          .split(' ')
          .includes(author);
      const doi = item.bib.identifiers.find((ref) => ref.type === 'doi')?.value;
      const yearOkay =
        item.bib.year &&
        (lines.slice(0, 14).join(' ').includes(item.bib.year) || (doi && years.has(item.bib.year)));
      const declared = titleKey(identity.title);
      const articleCode = identity.title
        .trim()
        .match(/^([a-z]+\.\d{4,})(?:\s+\d+\.\.\d+)?$/iu)?.[1]
        .toLowerCase();
      const matchingCode = articleCode && doi?.endsWith('.' + articleCode);
      const metadataAgrees =
        !declared ||
        matchingCode ||
        /^(?:untitled|unknown|document)$/u.test(declared) ||
        declared === expected ||
        titles.includes(declared);
      return (
        metadataAgrees &&
        (titles.includes(expected) || declared === expected) &&
        authorOkay &&
        yearOkay &&
        refs.every((ref) => {
          const identified = strong(item.bib).filter((other) => other.type === ref.type);
          return !identified.length || identified.some((other) => other.value === ref.value);
        })
      );
    });
    this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash);
    if (matches.length === 1 && new Set(refs.map((ref) => ref.type)).size === refs.length) {
      this.attach(matches[0].id, hash, 1, count, 'identity');
      this.store.run("UPDATE blobs SET status='identified' WHERE hash=?", hash);
      return;
    }
    if (candidates.size || (refs.length && new Set(refs.map((ref) => ref.type)).size !== refs.length)) {
      this.store.run("UPDATE blobs SET status='ambiguous' WHERE hash=?", hash);
      return;
    }
    const yearAt = lines.findIndex((line) => /^(?:19|20)\d{2}$/u.test(line));
    const authorAt = yearAt >= 2 && yearAt <= 6 ? yearAt - 1 : 1;
    const title = identity.title || lines.slice(0, authorAt).join(' ');
    const headerAuthor = identity.author || lines[authorAt];
    if (
      generate &&
      hasHeaderId &&
      refs.some((ref) => ref.type === 'doi' || ref.type === 'pmid') &&
      title?.length >= 6 &&
      !/^(?:doi|pmid|abstract|references)\b/iu.test(title) &&
      headerAuthor &&
      /^[\p{L}][\p{L}\s,.'-]{2,100}$/u.test(headerAuthor) &&
      identity.year
    ) {
      const year = identity.year;
      const journalLine = lines.find((line) => /,\s*volume\s+\w+,\s*pages\s+\w+/iu.test(line));
      const journal = journalLine?.match(/^(.*?),\s*volume\s+([^\s,]+),\s*pages\s+(.+)$/iu);
      const version = this.put(
        {
          bib: {
            title,
            authors: [headerAuthor],
            year,
            kind: 'article',
            identifiers: refs,
            journal: journal?.[1],
            volume: journal?.[2],
            pages: journal?.[3],
          },
          edition: 'unknown',
          events: [],
          key: versionSignature(
            { title, year, authors: [headerAuthor], kind: 'article', identifiers: refs },
            'unknown'
          ),
        },
        'pdf'
      );
      if (this.activeLinks(version.id).length === 0) this.attach(version.id, hash, 1, count, 'identity');
      this.store.run("UPDATE blobs SET status='identified' WHERE hash=?", hash);
      return;
    }
    this.store.run("UPDATE blobs SET status='unidentified' WHERE hash=?", hash);
  }

  search(query: string, offset: number, size: number) {
    const words = compact(query).toLowerCase().split(' ').filter(Boolean).slice(0, 12);
    if (!words.length) return [];
    return this.store
      .all<{
        id: string;
        work_id: string;
        edition: Version['edition'];
        bib: string;
      }>('SELECT * FROM versions WHERE ' + words.map(() => 'instr(lower(bib),?)>0').join(' AND ') + ' ORDER BY created DESC,id LIMIT ? OFFSET ?', ...words, size, offset)
      .map((row) => this.decode(row));
  }
}
