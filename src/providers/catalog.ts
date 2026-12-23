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
const dateParts = z.object({
  year: z.number().int().min(1000).max(3000),
  month: z.number().int().min(1).max(12).optional(),
  day: z.number().int().min(1).max(31).optional(),
});
export const contributorSchema = z.union([
  z.object({
    family: z.string().min(1).max(200),
    given: z.string().max(200).optional(),
    suffix: z.string().max(40).optional(),
    particle: z.string().max(40).optional(),
  }),
  z.object({ literal: z.string().min(1).max(500) }),
]);
export type Contributor = z.infer<typeof contributorSchema>;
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
  contributors: z.array(contributorSchema).max(3000).optional(),
  authorListComplete: z.boolean().optional(),
  issued: dateParts.optional(),
  publishedOnline: dateParts.optional(),
  publishedPrint: dateParts.optional(),
  editionLabel: z.string().max(200).optional(),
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
  // Parsed heuristically from the manuscript's own reference list.
  manuscript: 7,
};
const strong = (bib: Bib) => bib.identifiers.filter((item) => !['note', 'local'].includes(item.type));
const titleKey = (text: string) =>
  key(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const surname = (name: string) => titleKey(name).replace(/^the /u, '').split(' ')[0] ?? '';

// A publisher writes a status into the title itself: "RETRACTED: ...", "Withdrawn - ...", "[Retracted] ...".
// A notice is titled with the noun ("Retraction: ..."), and is a different document.
const mark = '(?:retracted|withdrawn|removed)(?:\\s+(?:article|paper|chapter|publication))?';
const markBefore = new RegExp(
  `^\\s*(?:[\\[(]\\s*(${mark})\\s*[\\])]\\s*[:\u2013\u2014-]?|(${mark})(?:\\s*:|\\s+-{1,2}\\s|\\s*--|\\s*[\u2013\u2014]))\\s*`,
  'iu'
);
const markAfter = new RegExp(`\\s*[\\[(]\\s*(${mark})\\s*[\\])]\\s*\\.?\\s*$`, 'iu');
export function statusMark(title: string) {
  const found = markBefore.exec(title) ?? markAfter.exec(title);
  return (found?.[1] ?? found?.[2])?.split(/\s+/u)[0]!.toLowerCase() ?? null;
}
const unmarked = (title: string) => title.replace(markBefore, '').replace(markAfter, '') || title;
/** A title as two sources can be compared: without status marks, spacing or punctuation. */
const comparable = (title: string) => titleKey(unmarked(title)).replace(/ /gu, '');
/** PubMed puts a translated title in square brackets; another source has the original. */
const translated = (title: string) => /^\s*\[[\s\S]+\]\s*\.?\s*$/u.test(unmarked(title));
const sharesArticle = (known: Bib, next: Bib) =>
  next.identifiers.some(
    (ref) =>
      (ref.type === 'doi' || ref.type === 'pmid') &&
      known.identifiers.some((item) => item.type === ref.type && item.value === ref.value)
  );
/** Only an identifier, or a note that there is no title: no reference can be written from it. */
export function untitled(title: string, identifiers: Reference[] = []) {
  const text = compact(title)
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|(?:doi|pmid|pmcid)\s*:?\s*)/iu, '')
    .replace(/\.$/u, '')
    .toLowerCase();
  return (
    !text ||
    /^\[?(?:no title available|(?:title )?not available)\]?$/u.test(text) ||
    /^10\.\d{4,9}\/\S+$/u.test(text) ||
    identifiers.some((ref) => ref.type !== 'local' && ref.type !== 'note' && ref.value.toLowerCase() === text)
  );
}
/** The years a record gives for itself. Online and print publication can fall in different years. */
const datedYears = (bib: Bib) =>
  [bib.year, bib.issued?.year, bib.publishedOnline?.year, bib.publishedPrint?.year].flatMap((year) =>
    year ? [String(year)] : []
  );
/** For records that share an identifier: equal years, or a year that the other one also dates. */
const sameYear = (known: Bib, next: Bib) =>
  !known.year || !next.year || datedYears(known).some((year) => datedYears(next).includes(year));
/** A preprint and a later edition are never one version, whatever they share. */
const preprintApart = (known: SourceRecord['edition'], next: SourceRecord['edition']) =>
  known !== 'unknown' && next !== 'unknown' && (known === 'preprint') !== (next === 'preprint');
/** A record reused under the same source key must still describe the same publication. */
const sameIdentity = (known: Bib, next: Bib) => {
  let shared = false;
  for (const ref of strong(next)) {
    const values = strong(known).filter((item) => item.type === ref.type);
    if (!values.length) continue;
    if (!values.some((item) => item.value === ref.value)) return false;
    shared = true;
  }
  return shared || comparable(known.title) === comparable(next.title);
};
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

  put(
    input: SourceRecord,
    source: string,
    options: { distinct?: boolean; reason?: string; conflict?: () => void } = {}
  ) {
    const record = parse(sourceRecordSchema, input);
    const bib = {
      ...record.bib,
      identifiers: record.bib.identifiers.flatMap((item) => reference(item.type, item.value) ?? []),
    };
    // The mark in a title is a notice too, unless the record is itself the notice.
    const marked = statusMark(bib.title);
    if (
      marked &&
      record.edition !== 'notice' &&
      !record.events.some((event) => ['retracts', 'retracted_by', 'retracted_and_republished_in'].includes(event.kind))
    )
      record.events.push({
        kind: 'retracted_by',
        related: {
          type: 'local',
          value: (source + ' title says ' + marked + ': ' + (strong(bib)[0]?.value ?? comparable(bib.title))).slice(0, 400),
        },
        detail: 'Title marked ' + marked,
      });
    const found = new Map(
      strong(bib).flatMap((ref) => this.find(ref).map((version) => [version.id, version] as const))
    );
    const conflicting = (known: Bib) =>
      strong(bib).some((ref) => {
        const sameType = strong(known).filter((item) => item.type === ref.type);
        return sameType.length && !sameType.some((item) => item.value === ref.value);
      });
    // A title taken from the manuscript's reference list is unreliable: identifiers decide.
    const provisional = (versionId: string) => {
      const sources = this.records(versionId);
      return sources.length > 0 && sources.every((entry) => entry.source === 'manuscript');
    };
    let matches = [...found.values()].filter((version) => {
      if (version.edition !== 'unknown' && record.edition !== 'unknown' && version.edition !== record.edition)
        return false;
      if (conflicting(version.bib)) return false;
      if (source === 'manuscript' || provisional(version.id)) return true;
      // A stand-in says nothing about the paper, neither its title nor its year.
      const standIn = untitled(version.bib.title, version.bib.identifiers) || untitled(bib.title, bib.identifiers);
      if (standIn && sharesArticle(version.bib, bib)) return true;
      // A translation cannot be compared, nor can names in another script: the identifier decides.
      if ((translated(version.bib.title) || translated(bib.title)) && sharesArticle(version.bib, bib))
        return sameYear(version.bib, bib);
      if (comparable(version.bib.title) !== comparable(bib.title)) return false;
      if (!sameYear(version.bib, bib)) return false;
      if (
        version.bib.authors.length &&
        bib.authors.length &&
        surname(version.bib.authors[0]) !== surname(bib.authors[0])
      )
        return false;
      const yearCorroborates = !!version.bib.year && !!bib.year && sameYear(version.bib, bib);
      const authorCorroborates =
        version.bib.authors.length > 0 &&
        bib.authors.length > 0 &&
        surname(version.bib.authors[0]) === surname(bib.authors[0]);
      return yearCorroborates || authorCorroborates || source !== 'note';
    });
    if (source !== 'pdf' && source !== 'manuscript') matches = this.reconciled(matches, record.edition);
    // A paper already stored as two records stays so: the one with the same year takes this one.
    const exact = matches.filter((version) => !version.bib.year || !bib.year || version.bib.year === bib.year);
    const chosen = matches.length === 1 ? matches[0] : exact.length === 1 ? exact[0] : undefined;
    const baseKey =
      record.key ??
      sha(stable({ title: bib.title, refs: bib.identifiers, year: bib.year, edition: record.edition }));
    const byKey = (key: string) =>
      this.store
        .all<{ version_id: string }>('SELECT version_id FROM records WHERE source=? AND key=?', source, key)
        .filter((row) => !preprintApart(this.version(row.version_id).edition, record.edition));
    let recordKey = baseKey;
    let existing = byKey(recordKey);
    if (existing.length && !existing.every((row) => sameIdentity(this.version(row.version_id).bib, bib))) {
      // Another paper already uses this key: keep both, never overwrite either.
      options.conflict?.();
      recordKey = baseKey + '#' + sha(stable({ title: titleKey(bib.title), refs: strong(bib) })).slice(0, 12);
      existing = byKey(recordKey);
    }
    let versionId =
      existing.length === 1
        ? existing[0].version_id
        : !options.distinct && chosen
          ? chosen.id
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
    this.observe(versionId, source, recordKey, {
      bib,
      edition: record.edition,
      url: record.url,
      events: record.events,
      reason: options.reason ?? 'source_record',
    });
    for (const ref of bib.identifiers) {
      this.store.run('INSERT OR IGNORE INTO identifiers VALUES (?,?,?)', ref.type, ref.value, versionId);
    }
    const merged = this.merge(versionId);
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

  /** The details of a version as its records give them, the most reliable source first. */
  private merge(versionId: string) {
    const all = this.records(versionId);
    // The list of an earlier revision no longer adds anything while something else is known.
    const relied = all.filter((record) => record.source !== 'manuscript' || this.listedNow(record.key));
    const records = (relied.length ? relied : all).sort(
      (a, b) => (sourceRank[a.source] ?? 4) - (sourceRank[b.source] ?? 4) || b.retrieved - a.retrieved
    );
    // A stand-in for a deleted or untitled record gives no details while a real record does.
    const titled = records.filter((entry) => !untitled(entry.bib.title, entry.bib.identifiers));
    const described = titled.length ? titled : records;
    const merged = { ...described[0].bib };
    for (const entry of described.slice(1)) {
      for (const [field, value] of Object.entries(entry.bib)) {
        if (field === 'identifiers') continue;
        const current = (merged as Record<string, unknown>)[field];
        if (current === undefined || current === '' || (Array.isArray(current) && current.length === 0)) {
          Object.assign(merged, { [field]: value });
        }
      }
    }
    // Names and their structured form come from the same source.
    const namesFrom = described.find((entry) => entry.bib.authors?.length);
    merged.authors = namesFrom?.bib.authors ?? [];
    merged.contributors = namesFrom?.bib.contributors;
    merged.identifiers = this.store.all<Reference>(
      'SELECT type,value FROM identifiers WHERE version_id=? ORDER BY type,value',
      versionId
    );
    return merged;
  }

  /** Bring the merged details up to date after what may be relied on has changed. */
  refresh(versionId: string) {
    const merged = this.merge(versionId);
    this.store.run(
      'UPDATE versions SET bib=?, signature=? WHERE id=?',
      json(merged),
      versionSignature(merged, this.version(versionId).edition),
      versionId
    );
  }

  /** A manuscript record's key names the revision whose reference list it was read from. */
  private listedNow(key: string) {
    return !!this.store.one('SELECT 1 FROM projects WHERE current_revision=?', key.slice(0, key.indexOf(':')));
  }

  /** Whether more than a guess describes a version: not only a PDF's first page or an old list. */
  described(versionId: string) {
    return this.records(versionId).some(
      (record) =>
        !untitled(record.bib.title, record.bib.identifiers) &&
        (record.source === 'manuscript' ? this.listedNow(record.key) : record.source !== 'pdf')
    );
  }

  /** Whether a citation of this version may be listed: a provider or a file of the user's gives the
   *  cited DOI or PMID, or the reference list of this very revision does. */
  confirms(versionId: string, ref: Reference | null, revisionId: string) {
    const wanted = ref && (ref.type === 'doi' || ref.type === 'pmid') ? reference(ref.type, ref.value) : null;
    return this.records(versionId).some(
      (record) =>
        !untitled(record.bib.title, record.bib.identifiers) &&
        (record.source === 'manuscript' ? record.key.startsWith(revisionId + ':') : record.source !== 'pdf') &&
        (!wanted || record.bib.identifiers.some((item) => item.type === wanted.type && item.value === wanted.value))
    );
  }

  /** Versions that hold something from the reference list of a revision. */
  listedIn(revisionId: string) {
    return this.store
      .all<{ version_id: string }>(
        "SELECT DISTINCT version_id FROM records WHERE source='manuscript' AND substr(key,1,?)=?",
        revisionId.length + 1,
        revisionId + ':'
      )
      .map((row) => row.version_id);
  }

  /** Of the versions one record fits, one read only from a PDF is the same paper as the only other
   *  one. The PDF's version is the one kept, so that what was judged against it still counts. */
  private reconciled(matches: Version[], edition: SourceRecord['edition']) {
    const guessed = (version: Version) => {
      const sources = this.records(version.id).map((record) => record.source);
      return sources.includes('pdf') && sources.every((source) => source === 'pdf' || source === 'manuscript');
    };
    const guesses = matches.filter(guessed);
    const others = matches.filter((version) => !guesses.includes(version));
    if (guesses.length !== 1 || others.length !== 1) return matches;
    const [guess, other] = [guesses[0]!, others[0]!];
    const clash = strong(guess.bib).some((ref) => {
      const same = strong(other.bib).filter((item) => item.type === ref.type);
      return same.length && !same.some((item) => item.value === ref.value);
    });
    // A preprint is not taken for the PDF's paper by a record that does not say it is one.
    if (clash || (other.edition === 'preprint' && edition !== 'preprint')) return matches;
    this.join(other.id, guess.id);
    return [this.version(guess.id)];
  }

  /** Move everything one version holds to another. The emptied one remains for earlier reviews. */
  private join(from: string, into: string) {
    this.store.run(
      `UPDATE versions SET work_id=(SELECT work_id FROM versions WHERE id=?),
      edition=(SELECT edition FROM versions WHERE id=?) WHERE id=? AND edition='unknown'`,
      from,
      from,
      into
    );
    // attach keeps the better of two links to the same pages: a person's, the agent's, then identity.
    for (const link of this.store.all<Link>("SELECT * FROM file_links WHERE version_id=? AND status<>'replaced'", from))
      this.attach(into, link.hash, link.first_page, link.last_page, link.method as 'human' | 'agent' | 'identity');
    for (const table of ['records', 'identifiers', 'events', 'file_links']) {
      this.store.run(`UPDATE OR IGNORE ${table} SET version_id=? WHERE version_id=?`, into, from);
      this.store.run(`DELETE FROM ${table} WHERE version_id=?`, from);
    }
    this.store.run('UPDATE observations SET version_id=? WHERE version_id=?', into, from);
    this.store.run("UPDATE settings SET value=? WHERE key LIKE 'selection:%' AND value=?", json(into), json(from));
    this.store.set('catalog_revision', id());
  }

  /** Work versions out again from the records that are left, after some were withdrawn. Nothing
   *  is taken in: no retrieval time changes and no observation is added. */
  rebuild(versionIds: string[]) {
    for (const versionId of versionIds) {
      const records = this.records(versionId);
      // Identifiers that only a withdrawn record gave no longer lead to this version.
      const kept = new Set(records.flatMap((record) => record.bib.identifiers.map((ref) => ref.type + ':' + ref.value)));
      for (const ref of this.store.all<Reference>('SELECT type,value FROM identifiers WHERE version_id=?', versionId))
        if (!kept.has(ref.type + ':' + ref.value))
          this.store.run('DELETE FROM identifiers WHERE version_id=? AND type=? AND value=?', versionId, ref.type, ref.value);
      const said = records.map((record) => ({
        source: record.source,
        ...this.lastSaid(versionId, record.source, record.key),
      }));
      this.withdrawNotices(versionId, said);
      if (!records.length) continue;
      // A PDF or a reference list never names the edition. An upgraded record may not either.
      const editions = said.map((item) =>
        item.source === 'pdf' || item.source === 'manuscript' ? 'unknown' : item.edition
      );
      const edition =
        editions.find((item) => item && item !== 'unknown') ??
        (editions.includes(undefined) ? this.version(versionId).edition : 'unknown');
      const merged = this.merge(versionId);
      this.store.run(
        'UPDATE versions SET bib=?, edition=?, signature=? WHERE id=?',
        json(merged),
        edition,
        versionSignature(merged, edition),
        versionId
      );
    }
  }

  /** PDFs that were linked to versions records were withdrawn from are identified again, from
   *  their own first pages where nothing else fits them. */
  relink(versionIds: string[]) {
    for (const versionId of versionIds) {
      const linked = this.store.all<{ hash: string; identity: string; page_count: number }>(
        "SELECT b.hash,b.identity,b.page_count FROM blobs b JOIN file_links l ON l.hash=b.hash WHERE l.version_id=? AND l.method='identity'",
        versionId
      );
      for (const blob of linked) this.matchBlob(blob.hash, fromJson<PdfIdentity>(blob.identity), blob.page_count);
      if (this.records(versionId).length) this.matchPending(versionId);
    }
  }

  private lastSaid(versionId: string, source: string, key: string) {
    const row = this.store.one<{ body: string }>(
      'SELECT body FROM observations WHERE version_id=? AND source=? AND source_key=? ORDER BY id DESC LIMIT 1',
      versionId,
      source,
      key
    );
    return row ? fromJson<Partial<SourceRecord>>(row.body) : {};
  }

  /** A provider's notices stay while a record of it does. Those from the user's files are the ones
   *  that the records left from such files give. */
  private withdrawNotices(versionId: string, said: (Partial<SourceRecord> & { source: string })[]) {
    const rows = this.store.all<{ id: string; kind: string; relation: string; source: string }>(
      'SELECT id,kind,relation,source FROM events WHERE version_id=?',
      versionId
    );
    for (const row of rows) {
      // Read from a PDF's own title, which no withdrawn record can take back.
      if (row.source === 'pdf') continue;
      const left = said.filter((item) => item.source === row.source);
      const fromFiles = row.source === 'imported' || row.source === 'note';
      // An upgraded library does not say which of its records gave a notice, so it is kept.
      if (left.length && (!fromFiles || left.some((item) => !item.events))) continue;
      const still = left
        .flatMap((item) => item.events ?? [])
        .find(
          (event) =>
            event.kind === row.kind && json(reference(event.related.type, event.related.value)) === row.relation
        );
      if (still) this.store.run('UPDATE events SET detail=? WHERE id=?', still.detail, row.id);
      else this.store.run('DELETE FROM events WHERE id=?', row.id);
    }
  }

  /** Append what a source said, unless it repeats its previous statement. */
  private observe(versionId: string, source: string, key: string, value: object) {
    const body = stable(value);
    const digest = sha(body);
    const last = this.store.one<{ digest: string }>(
      'SELECT digest FROM observations WHERE version_id=? AND source=? AND source_key=? ORDER BY id DESC LIMIT 1',
      versionId,
      source,
      key
    );
    if (last?.digest === digest) return;
    this.store.run(
      "INSERT INTO observations(version_id,source,source_key,observed,origin,body,digest) VALUES (?,?,?,?,'source',?,?)",
      versionId,
      source,
      key,
      now(),
      body,
      digest
    );
  }

  /** The newest observation of each source for this version, as used by a review. */
  observationIds(versionId: string) {
    return this.store
      .all<{ id: number }>(
        'SELECT max(id) id FROM observations WHERE version_id=? GROUP BY source, source_key ORDER BY 1',
        versionId
      )
      .map((row) => row.id);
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
        " ORDER BY l.method='human' DESC, l.method='agent' DESC, l.hash, l.first_page",
      versionId
    );
  }

  attach(versionId: string, hash: string, first: number, last: number, method: 'human' | 'agent' | 'identity') {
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
      "INSERT INTO file_links VALUES (?,?,?,?,?,?) ON CONFLICT(version_id,hash,first_page) DO UPDATE SET last_page=excluded.last_page,method=excluded.method,status=excluded.status WHERE file_links.method = 'identity' OR excluded.method IN ('human', file_links.method)",
      versionId,
      hash,
      first,
      last,
      method,
      method === 'identity' ? 'matched' : 'confirmed'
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

  /** A PDF whose own title is marked as retracted says so for the paper it is linked to. */
  private markFromPdf(version: Version, titles: string[]) {
    const expected = comparable(version.bib.title);
    const marked = titles.flatMap((title) => (comparable(title) === expected && statusMark(title)) || [])[0];
    if (
      !marked ||
      version.edition === 'notice' ||
      this.events(version.id).some((event) => ['retracted_by', 'retracted_and_republished_in'].includes(event.kind))
    )
      return;
    const value = ('pdf title says ' + marked + ': ' + (strong(version.bib)[0]?.value ?? expected)).slice(0, 400);
    this.store.run(
      'INSERT INTO events VALUES (?,?,?,?,?,?,?) ON CONFLICT(version_id,kind,relation,source) DO NOTHING',
      id(),
      version.id,
      'retracted_by',
      json(reference('local', value)),
      'pdf',
      now(),
      'Title marked ' + marked
    );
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
      titleKey(unmarked(line)),
      ...[2, 3, 4]
        .filter((length) => i + length <= lead.length)
        .map((length) => titleKey(unmarked(lead.slice(i, i + length).join(' ')))),
    ]);
    const candidates = new Map(refs.flatMap((ref) => this.find(ref).map((item) => [item.id, item] as const)));
    const shows = (doi: string | undefined, year: string) =>
      lines.slice(0, 14).join(' ').includes(year) || (!!doi && years.has(year));
    const matches = [...candidates.values()].filter((item) => {
      const expected = titleKey(unmarked(item.bib.title));
      const author = surname(item.bib.authors[0] ?? '');
      const authorOkay =
        author &&
        titleKey(identity.author + ' ' + lines.slice(0, 10).join(' '))
          .split(' ')
          .includes(author);
      const doi = item.bib.identifiers.find((ref) => ref.type === 'doi')?.value;
      const yearOkay = datedYears(item.bib).some((year) => shows(doi, year));
      const declared = titleKey(unmarked(identity.title));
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
    // As in put(): of two records for one paper, the one whose own year the PDF shows.
    const exact = matches.filter(
      ({ bib }) => !!bib.year && shows(bib.identifiers.find((ref) => ref.type === 'doi')?.value, bib.year)
    );
    const chosen = matches.length === 1 ? matches[0] : exact.length === 1 ? exact[0] : undefined;
    this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash);
    if (chosen && new Set(refs.map((ref) => ref.type)).size === refs.length) {
      this.attach(chosen.id, hash, 1, count, 'identity');
      this.markFromPdf(chosen, [
        identity.title,
        ...lead.flatMap((_, i) => [1, 2, 3, 4, 5].map((length) => lead.slice(i, i + length).join(' '))),
      ]);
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
      }>('SELECT * FROM versions WHERE EXISTS (SELECT 1 FROM records r WHERE r.version_id=versions.id) AND ' + words.map(() => 'instr(lower(bib),?)>0').join(' AND ') + ' ORDER BY created DESC,id LIMIT ? OFFSET ?', ...words, size, offset)
      .map((row) => this.decode(row));
  }
}
