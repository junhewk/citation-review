// Passages and the agent's judgments about them. Both are append-only: a new judgment
// supersedes the old one without replacing it.
import { ensure, fromJson, json, now, sha, stable } from '../core/common.js';
import { EXTRACTOR } from '../indexing/pdf-types.js';
import { normalizedText } from '../indexing/indexer.js';
import type { Link } from '../providers/catalog.js';
import type { Store } from '../storage/store.js';
import {
  abstractRanges,
  inAbstract,
  locate,
  QUOTE_MAX,
  unreadable,
  type PageText,
  type Stretch,
} from './passages.js';

export const verdicts = ['supports', 'partial', 'contradicts', 'not_found', 'uncertain'] as const;
export const semanticIssues = [
  'causal_overstatement',
  'population_mismatch',
  'number_mismatch',
  'comparison_mismatch',
  'timing_mismatch',
  'scope_mismatch',
  'other',
] as const;
export const purposes = ['background', 'method', 'result', 'comparison', 'other'] as const;
export const sections = ['abstract', 'methods', 'results', 'discussion', 'table_figure', 'other', 'unknown'] as const;
const caption = /(?:^|\n)\s*(?:table|fig(?:ure)?\.?|표|그림)\s*\.?\s*[0-9IVX]/iu;
export type Verdict = (typeof verdicts)[number];
export type Section = (typeof sections)[number];
export type Role = 'for' | 'against' | 'context';

export type Passage = {
  id: number;
  citation_id: string;
  version_id: string;
  blob_hash: string;
  origin: 'server_index' | 'agent_pdf';
  page: number;
  label: string | null;
  quote: string;
  section: Section;
  layout: string;
  verification: 'text_verified' | 'not_text_verified';
  cause: string | null;
  extractor: string | null;
  page_hash: string | null;
  lo: number | null;
  hi: number | null;
};
export type Assessment = {
  id: number;
  citation_id: string;
  seq: number;
  at: number;
  actor: 'agent' | 'carry';
  prior: number | null;
  verdict: Verdict;
  reason: string;
  issues: string;
  purpose: string | null;
  coverage: string;
  search_id: number | null;
  generation: number;
};
export type Judgment = Assessment & { spans: (Passage & { role: Role })[] };

export type QuoteInput = { page: number; quote: string; section?: Section; role?: Role };
export type ItemInput = {
  c: number;
  verdict: Verdict;
  reason: string;
  passages?: number[];
  against?: number[];
  quotes?: QuoteInput[];
  search?: number;
  pages_read?: string;
  issues?: (typeof semanticIssues)[number][];
  purpose?: (typeof purposes)[number];
};
/** A citation the server can judge: it has one selected edition and PDF. */
export type Target = { id: string; c: number; version_id: string; link: Link };

/** "3-7,10" as ordered, separate page ranges inside the linked edition. */
function pageRanges(value: string, link: Link) {
  const ranges = value.split(',').map((part) => {
    const match = /^\s*(\d{1,5})(?:\s*-\s*(\d{1,5}))?\s*$/u.exec(part);
    return match ? [Number(match[1]), Number(match[2] ?? match[1])] : [0, 0];
  });
  ensure(
    ranges.every(
      ([from, to], i) =>
        from! >= link.first_page && to! >= from! && to! <= link.last_page && (!i || from! > ranges[i - 1]![1]!)
    ),
    'invalid_page_range',
    `List the physical pages you read, in order, within pages ${link.first_page}-${link.last_page}.`
  );
  return ranges;
}

export class Judgments {
  constructor(private readonly store: Store) {}

  page(link: Link, page: number) {
    return this.store.one<PageText & { label: string | null }>(
      'SELECT page,label,raw,layout FROM pages WHERE hash=? AND page=?',
      link.hash,
      page
    );
  }

  pages(link: Link) {
    return this.store.all<PageText & { label: string | null }>(
      'SELECT page,label,raw,layout FROM pages WHERE hash=? AND page BETWEEN ? AND ? ORDER BY page',
      link.hash,
      link.first_page,
      link.last_page
    );
  }

  private insert(passage: Omit<Passage, 'id'>) {
    this.store.run(
      `INSERT INTO passages(citation_id,version_id,blob_hash,origin,page,label,quote,section,layout,issued,
        verification,cause,extractor,page_hash,lo,hi) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      passage.citation_id,
      passage.version_id,
      passage.blob_hash,
      passage.origin,
      passage.page,
      passage.label,
      passage.quote,
      passage.section,
      passage.layout,
      now(),
      passage.verification,
      passage.cause,
      passage.extractor,
      passage.page_hash,
      passage.lo,
      passage.hi
    );
    return this.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
  }

  /** A server passage for this citation, reused when it was already issued. */
  issue(target: Target, page: PageText & { label: string | null }, stretch: Stretch, abstract: boolean) {
    const hi = Math.min(stretch.hi, stretch.lo + QUOTE_MAX);
    const known = this.store.one<{ id: number }>(
      "SELECT id FROM passages WHERE citation_id=? AND blob_hash=? AND page=? AND lo=? AND hi=? AND origin='server_index' AND extractor=?",
      target.id,
      target.link.hash,
      page.page,
      stretch.lo,
      hi,
      EXTRACTOR
    );
    if (known) return known.id;
    return this.insert({
      citation_id: target.id,
      version_id: target.version_id,
      blob_hash: target.link.hash,
      origin: 'server_index',
      page: page.page,
      label: page.label,
      quote: page.raw.slice(stretch.lo, hi),
      section: abstract ? 'abstract' : 'unknown',
      layout: page.layout,
      verification: 'text_verified',
      cause: null,
      extractor: EXTRACTOR,
      page_hash: sha(page.raw),
      lo: stretch.lo,
      hi,
    });
  }

  /** Whether verified words are still where they were read, as extracted by this version. */
  intact(span: Passage) {
    if (span.verification !== 'text_verified') return true;
    const page = this.store.one<{ raw: string }>('SELECT raw FROM pages WHERE hash=? AND page=?', span.blob_hash, span.page);
    return (
      !!page &&
      span.extractor === EXTRACTOR &&
      span.page_hash === sha(page.raw) &&
      page.raw.slice(span.lo!, span.hi!) === span.quote
    );
  }

  passage(passageId: number) {
    return this.store.one<Passage>('SELECT * FROM passages WHERE id=?', passageId);
  }

  /** The passage an id stands for in one citation. A reply names a repeated sentence by the id it
   *  first had, so that id also means the same words issued for this citation. */
  cited(passageId: number, citationId: string) {
    const passage = this.passage(passageId);
    if (!passage || passage.citation_id === citationId) return passage;
    const words = (quote: string) => normalizedText(quote).text;
    const own = this.store
      .all<{ id: number; quote: string }>(
        "SELECT id,quote FROM passages WHERE citation_id=? AND blob_hash=? AND page=? AND origin='server_index'",
        citationId,
        passage.blob_hash,
        passage.page
      )
      .find((item) => words(item.quote) === words(passage.quote));
    return own ? this.passage(own.id) : passage;
  }

  latest(citationId: string): Judgment | null {
    const row = this.store.one<Assessment>(
      'SELECT * FROM assessments WHERE citation_id=? ORDER BY seq DESC LIMIT 1',
      citationId
    );
    if (!row) return null;
    const spans = this.store.all<Passage & { role: Role }>(
      `SELECT p.*, s.role FROM assessment_spans s JOIN passages p ON p.id=s.passage_id
       WHERE s.assessment_id=? ORDER BY p.page, p.id`,
      row.id
    );
    return { ...row, spans };
  }

  /** A quote the agent read in the PDF. Matched text is verified; readable pages must match. */
  private read(target: Target, quote: QuoteInput, abstract: ReturnType<typeof abstractRanges>) {
    const { link } = target;
    ensure(
      quote.page >= link.first_page && quote.page <= link.last_page,
      'invalid_page',
      `c${target.c}: use a physical PDF page from ${link.first_page} to ${link.last_page}.`
    );
    const page = this.page(link, quote.page);
    const found = page ? locate(page.raw, quote.quote) : null;
    const base = {
      citation_id: target.id,
      version_id: target.version_id,
      blob_hash: link.hash,
      origin: 'agent_pdf' as const,
      page: quote.page,
      label: page?.label ?? null,
      layout: page?.layout ?? 'unavailable',
    };
    if (page && found && found.hi - found.lo <= QUOTE_MAX) {
      const inside = inAbstract(abstract, { page: page.page, lo: found.lo, hi: found.hi, text: '' });
      return {
        ...base,
        quote: page.raw.slice(found.lo, found.hi),
        // Where the words sit decides; the reader's label only fills what cannot be seen.
        section: inside ? ('abstract' as const) : quote.section === 'abstract' ? 'unknown' : (quote.section ?? 'unknown'),
        verification: 'text_verified' as const,
        cause: null,
        extractor: EXTRACTOR,
        page_hash: sha(page.raw),
        lo: found.lo,
        hi: found.hi,
      };
    }
    // A table or figure is only claimed where the page has one.
    const cause = !page
      ? 'unavailable_extraction'
      : (unreadable(page) ??
        (quote.section === 'table_figure' && caption.test(page.raw) ? 'table_or_figure' : null));
    ensure(
      cause,
      'quote_not_found',
      `c${target.c}: those words are not on physical page ${quote.page}. Copy them exactly or cite a passage id; for words in a table or figure on that page set section table_figure.`
    );
    return {
      ...base,
      quote: quote.quote,
      section: quote.section ?? ('unknown' as const),
      verification: 'not_text_verified' as const,
      cause,
      extractor: page ? EXTRACTOR : null,
      page_hash: page ? sha(page.raw) : null,
      lo: null,
      hi: null,
    };
  }

  /**
   * Record one batch inside the caller's transaction. Nothing is written unless every
   * item is valid. Repeating the latest judgment of a citation changes nothing.
   */
  record(targets: Map<number, Target>, judgeable: Map<number, { id: string }>, rev: number, items: ItemInput[], generation: number) {
    ensure(rev <= generation, 'stale_revision', 'Call review again and use its rev.');
    ensure(
      new Set(items.map((item) => item.c)).size === items.length,
      'duplicate_item',
      'Send one judgment for each c.'
    );
    const next = generation + 1;
    const unverified: [number, number, string][] = [];
    const abstracts = new Map<string, ReturnType<typeof abstractRanges>>();
    let saved = 0;
    for (const item of items) {
      const row = judgeable.get(item.c);
      ensure(row, 'unknown_citation', `c${item.c}: use a c from this review.`);
      const target = targets.get(item.c);
      const previous = this.latest(row.id);
      if (!target) {
        ensure(
          item.verdict === 'uncertain' && !item.passages?.length && !item.quotes?.length && !item.pages_read && !item.search,
          'no_pdf',
          `c${item.c}: there is no PDF to judge from. Only uncertain can be recorded.`
        );
      }
      const spans: { passage: number; role: Role; verified: boolean; section: Section }[] = [];
      const fresh: (Omit<Passage, 'id'> & { role: Role })[] = [];
      const fallback: Role =
        item.verdict === 'contradicts' ? 'against' : item.verdict === 'supports' || item.verdict === 'partial' ? 'for' : 'context';
      if (target) {
        const key = target.link.hash + ':' + target.link.first_page;
        if (!abstracts.has(key)) abstracts.set(key, abstractRanges(this.pages(target.link)));
        for (const [list, role] of [
          [item.passages ?? [], fallback],
          [item.against ?? [], 'against' as Role],
        ] as const) {
          for (const passageId of list) {
            const passage = this.cited(passageId, row.id);
            ensure(
              passage && passage.citation_id === row.id && passage.blob_hash === target.link.hash,
              'foreign_passage',
              `c${item.c}: passage ${passageId} was not issued for this citation.`
            );
            if (!spans.some((span) => span.passage === passage.id))
              spans.push({
                passage: passage.id,
                role,
                verified: passage.verification === 'text_verified',
                section: passage.section,
              });
          }
        }
        for (const quote of item.quotes ?? []) {
          const passage = this.read(target, quote, abstracts.get(key)!);
          fresh.push({ ...passage, role: quote.role ?? fallback });
        }
      }
      const all = [
        ...spans.map((span) => ({ role: span.role, verified: span.verified, section: span.section })),
        ...fresh.map((span) => ({ role: span.role, verified: span.verification === 'text_verified', section: span.section })),
      ];
      if (item.verdict === 'supports')
        ensure(all.some((span) => span.role === 'for'), 'evidence_required', `c${item.c}: supports needs a passage or quote.`);
      if (item.verdict === 'contradicts')
        ensure(all.some((span) => span.role === 'against'), 'evidence_required', `c${item.c}: contradicts needs a passage or quote.`);
      if (item.verdict === 'partial')
        ensure(all.length > 0, 'evidence_required', `c${item.c}: partial needs a passage or quote.`);
      let search: number | null = item.search ?? null;
      let receipt: Scope | undefined;
      if (search !== null) {
        const made = this.store.one<{ scope: string }>(
          'SELECT scope FROM searches_v2 WHERE id=? AND citation_id=?',
          search,
          row.id
        );
        ensure(made, 'foreign_search', `c${item.c}: that search was not made for this citation.`);
        receipt = fromJson<Scope>(made.scope);
      }
      const pages = target && item.pages_read ? pageRanges(item.pages_read, target.link) : null;
      ensure(
        item.verdict !== 'not_found' || pages || (receipt && readable(receipt)),
        'search_required',
        `c${item.c}: not_found needs pages_read, or a search over pages that have text.`
      );
      const issues = [...new Set(item.issues ?? [])].sort();
      // Idempotent retry: the same judgment about the same words is already recorded.
      const described = (spans: { role: Role; page: number; quote: string }[]) =>
        spans.map((span) => stable([span.role, span.page, span.quote])).sort();
      const proposed = [
        ...spans.map((span) => {
          const passage = this.passage(span.passage)!;
          return { role: span.role, page: passage.page, quote: passage.quote };
        }),
        ...fresh.map((span) => ({ role: span.role, page: span.page, quote: span.quote })),
      ];
      // A search and pages read besides it are both part of what was looked at.
      const scope: Scope | undefined = pages
        ? {
            ...(receipt && { q: receipt.q, searched: receipt.pages, hits: receipt.hits, no_text: receipt.no_text }),
            pages,
          }
        : receipt;
      const earlier =
        previous?.search_id == null
          ? undefined
          : fromJson<Scope>(
              this.store.one<{ scope: string }>('SELECT scope FROM searches_v2 WHERE id=?', previous.search_id)!.scope
            );
      if (
        previous &&
        previous.verdict === item.verdict &&
        previous.reason === item.reason &&
        previous.issues === json(issues) &&
        previous.purpose === (item.purpose ?? null) &&
        stable(described(previous.spans)) === stable(described(proposed)) &&
        // A retry changes nothing when the search and the pages it names are already recorded.
        // Naming only one of them does not take the other away.
        (!receipt || stable(receipt.q ?? null) === stable(earlier?.q ?? null)) &&
        (!pages || stable(pages) === stable(earlier?.pages ?? null))
      )
        continue;
      ensure(
        !previous || previous.generation <= rev,
        'stale_revision',
        `c${item.c} was judged after rev ${rev}. Call review again before changing it.`
      );
      if (pages && target) {
        this.store.run(
          "INSERT INTO searches_v2(citation_id,version_id,blob_hash,at,origin,scope) VALUES (?,?,?,?,'agent_pdf',?)",
          row.id,
          target.version_id,
          target.link.hash,
          now(),
          json(scope)
        );
        search = this.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
      }
      for (const passage of fresh) {
        const { role, ...values } = passage;
        const passageId = this.insert(values);
        spans.push({ passage: passageId, role, verified: values.verification === 'text_verified', section: values.section });
        if (values.verification !== 'text_verified') unverified.push([item.c, values.page, values.cause!]);
      }
      const coverage = coverageOf(spans, search !== null);
      this.store.run(
        `INSERT INTO assessments(citation_id,seq,at,actor,prior,verdict,reason,issues,purpose,coverage,search_id,generation)
         VALUES (?,?,?,'agent',NULL,?,?,?,?,?,?,?)`,
        row.id,
        (previous?.seq ?? 0) + 1,
        now(),
        item.verdict,
        item.reason,
        json(issues),
        item.purpose ?? null,
        coverage,
        search,
        next
      );
      const assessment = this.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
      for (const span of spans)
        this.store.run(
          'INSERT OR IGNORE INTO assessment_spans VALUES (?,?,?,?)',
          assessment,
          row.id,
          span.passage,
          span.role
        );
      saved++;
    }
    return { saved, unverified, generation: saved ? next : generation };
  }

  /**
   * Reuse a judgment for the same claim, context, edition and PDF. Every cited span is
   * checked against the current page first; false means it must be judged again.
   */
  carry(previousId: string, target: Omit<Target, 'link'> & { link: Link | null }) {
    const previous = this.latest(previousId);
    if (!previous) return false;
    // Without a PDF only an "uncertain" with nothing cited can be handed on.
    if (!target.link && (previous.spans.length || previous.search_id !== null)) return false;
    const copies: (Omit<Passage, 'id'> & { role: Role })[] = [];
    for (const span of previous.spans) {
      if (!target.link) return false;
      if (span.blob_hash !== target.link.hash || span.page < target.link.first_page || span.page > target.link.last_page)
        return false;
      const page = this.page(target.link, span.page);
      if (!this.intact(span)) return false;
      const { id: _id, ...values } = span;
      // A quote that could not be checked before is checked again if extraction improved.
      const found = span.verification !== 'text_verified' && page ? locate(page.raw, span.quote) : null;
      copies.push({
        ...values,
        citation_id: target.id,
        version_id: target.version_id,
        ...(found && page
          ? {
              quote: page.raw.slice(found.lo, found.hi),
              verification: 'text_verified' as const,
              cause: null,
              extractor: EXTRACTOR,
              page_hash: sha(page.raw),
              lo: found.lo,
              hi: found.hi,
            }
          : {}),
      });
    }
    let search: number | null = null;
    if (previous.search_id !== null) {
      const old = this.store.one<{ at: number; origin: string; scope: string; blob_hash: string }>(
        'SELECT at,origin,scope,blob_hash FROM searches_v2 WHERE id=?',
        previous.search_id
      )!;
      if (old.blob_hash !== target.link!.hash) return false;
      this.store.run(
        'INSERT INTO searches_v2(citation_id,version_id,blob_hash,at,origin,scope) VALUES (?,?,?,?,?,?)',
        target.id,
        target.version_id,
        target.link!.hash,
        old.at,
        old.origin,
        json({ ...fromJson<object>(old.scope), carried_from: previous.search_id })
      );
      search = this.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
    }
    this.store.run(
      `INSERT INTO assessments(citation_id,seq,at,actor,prior,verdict,reason,issues,purpose,coverage,search_id,generation)
       VALUES (?,1,?,'carry',?,?,?,?,?,?,?,0)`,
      target.id,
      now(),
      previous.actor === 'carry' ? previous.prior : previous.id,
      previous.verdict,
      previous.reason,
      previous.issues,
      previous.purpose,
      coverageOf(
        copies.map((copy) => ({ role: copy.role, verified: copy.verification === 'text_verified', section: copy.section })),
        search !== null
      ),
      search
    );
    const assessment = this.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
    for (const { role, ...values } of copies) {
      const passageId = this.insert(values);
      this.store.run('INSERT INTO assessment_spans VALUES (?,?,?,?)', assessment, target.id, passageId, role);
    }
    return true;
  }
}

/** A search receipt: what was looked for and where. */
type Scope = { q?: string[]; pages?: unknown; no_text?: number[]; hits?: number; searched?: unknown };

/** A search shows absence only when most of the pages it covered could be read. */
function readable(scope: Scope) {
  const [first, last] = (scope.pages ?? []) as number[];
  return !Array.isArray(scope.no_text) || scope.no_text.length * 2 < (last ?? 0) - (first ?? 0) + 1;
}

/** How far the evidence goes. Words that are all from the abstract stay abstract evidence
 *  however much else was searched. */
function coverageOf(spans: { role: Role; verified: boolean; section: Section }[], searched: boolean) {
  const decisive = spans.filter((span) => span.role !== 'context');
  const shown = decisive.length ? decisive : spans;
  if (shown.length && shown.every((span) => span.verified && span.section === 'abstract')) return 'abstract_only';
  if (searched) return 'document_search';
  if (!spans.length) return 'none';
  return spans.every((span) => !span.verified) ? 'visual_unverified' : 'selected_passages';
}
