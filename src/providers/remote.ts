import { fromJson, json, now, sha, VERSION, wait } from '../core/common.js';
import { offlineEnvironment, PRODUCT, setting } from '../core/product.js';
import { attr, descendants, textOf, xml, type XmlNode } from '../documents/xml.js';
import type { Store } from '../storage/store.js';
import {
  explicitReference,
  reference,
  untitled,
  type Bib,
  type Contributor,
  type PublicationEvent,
  type Reference,
  type SourceRecord,
} from './catalog.js';

export type Provider = 'pubmed' | 'crossref' | 'openalex' | 'europepmc';
export type SourceStatus =
  | 'ok'
  | 'not_found'
  | 'blocked'
  | 'temporary_failure'
  | 'invalid_response'
  | 'offline'
  | 'abstract_only';
export type Lookup = {
  source: Provider;
  status: SourceStatus;
  records: SourceRecord[];
  checked: number;
  lastSuccess?: number;
  /** The provider answered for this DOI, but with a stand-in for one that is deleted or invalid. */
  deleted?: boolean;
};
export type PublicCopy = { status: SourceStatus; bytes?: Uint8Array; source?: string };
export interface LiteratureSources {
  resolve(ref: Reference, force?: boolean): Promise<Lookup[]>;
  search(query: string, sources: Provider[], size: number, offset: number): Promise<Lookup[]>;
  publicCopy(bib: Bib): Promise<PublicCopy>;
}

type RemoteValue = { status: SourceStatus; data: string; checked: number; lastSuccess?: number };
const DAY = 86400000;
const PMC_ARCHIVE = 'pmc-oa-opendata.s3.amazonaws.com';
const limits = new Map([
  ['eutils.ncbi.nlm.nih.gov', 350],
  ['api.crossref.org', 300],
  ['api.openalex.org', 350],
  ['www.ebi.ac.uk', 350],
  ['europepmc.org', 350],
  ['pmc.ncbi.nlm.nih.gov', 350],
  [PMC_ARCHIVE, 350],
]);

function url(host: string, path: string, query: Record<string, string> = {}) {
  const target = new URL('https://' + host + path);
  for (const [key, value] of Object.entries(query)) target.searchParams.set(key, value);
  return target;
}
const field = (node: XmlNode | undefined, name: string) => node?.children.find((item) => item.local === name);
const list = (node: XmlNode | undefined, name: string) =>
  node?.children.filter((item) => item.local === name) ?? [];
const pubmedEvents: Record<string, PublicationEvent['kind']> = {
  RetractionIn: 'retracted_by',
  RetractionOf: 'retracts',
  RetractedandRepublishedIn: 'retracted_and_republished_in',
  RetractedandRepublishedFrom: 'republished_from',
  ErratumIn: 'corrected_by',
  ErratumFor: 'corrects',
  ExpressionOfConcernIn: 'expression_of_concern',
  ExpressionOfConcernFor: 'expression_of_concern_for',
  UpdateIn: 'updated_by',
  UpdateOf: 'updates',
  CorrectedandRepublishedIn: 'corrected_by',
  CorrectedandRepublishedFrom: 'corrects',
};

/** The other record of a notice. A status reported without one still has to count. */
function related(other: Reference | null, own: Reference, source: string, kind: PublicationEvent['kind']): Reference {
  return other && !(other.type === own.type && other.value === own.value)
    ? other
    : { type: 'local', value: (source + ' ' + kind + ' without a linked record: ' + own.value).slice(0, 400) };
}

function pubmedRecords(source: string): SourceRecord[] {
  const root = xml(source, true);
  const text = (node: XmlNode | undefined) => textOf(node, source).replace(/\s+/gu, ' ').trim();
  const records: SourceRecord[] = [];
  for (const record of [...descendants(root)].filter((item) => item.local === 'PubmedArticle')) {
    const citation = field(record, 'MedlineCitation');
    const article = field(citation, 'Article');
    const journal = field(article, 'Journal');
    const issue = field(journal, 'JournalIssue');
    const pubdate = field(issue, 'PubDate');
    const online = list(article, 'ArticleDate').find((item) => attr(item, 'DateType') === 'Electronic');
    const title = text(field(article, 'ArticleTitle'));
    const pmid = reference('pmid', text(field(citation, 'PMID')));
    if (!title || !pmid) continue;
    const ids: Reference[] = [pmid];
    for (const entry of list(field(field(record, 'PubmedData'), 'ArticleIdList'), 'ArticleId')) {
      const kind = attr(entry, 'IdType');
      const id =
        kind === 'doi'
          ? reference('doi', text(entry))
          : kind === 'pmc'
            ? reference('pmcid', text(entry))
            : null;
      if (id) ids.push(id);
    }
    const types = list(field(article, 'PublicationTypeList'), 'PublicationType').map(text);
    const events = list(field(citation, 'CommentsCorrectionsList'), 'CommentsCorrections').flatMap((item) => {
      const kind = pubmedEvents[attr(item, 'RefType') ?? ''];
      if (!kind) return [];
      // Notices that PubMed has not indexed have no PMID of their own.
      const other = related(reference('pmid', text(field(item, 'PMID'))), pmid, 'pubmed', kind);
      return [{ kind, related: other, detail: text(field(item, 'RefSource')).slice(0, 2000) }];
    });
    // The publication type alone says that a paper was retracted.
    if (
      types.includes('Retracted Publication') &&
      !events.some((event) => ['retracted_by', 'retracted_and_republished_in'].includes(event.kind))
    )
      events.push({
        kind: 'retracted_by',
        related: related(null, pmid, 'pubmed', 'retracted_by'),
        detail: 'Retracted Publication',
      });
    records.push({
      bib: {
        title,
        kind: 'article',
        identifiers: ids,
        year: text(field(pubdate, 'Year')) || text(field(pubdate, 'MedlineDate')).match(/\b\d{4}\b/u)?.[0],
        authors: list(field(article, 'AuthorList'), 'Author')
          .map(
            (au) =>
              text(field(au, 'CollectiveName')) ||
              [text(field(au, 'LastName')), text(field(au, 'Initials')) || text(field(au, 'ForeName'))]
                .filter(Boolean)
                .join(' ')
          )
          .filter(Boolean)
          .slice(0, 300),
        contributors: list(field(article, 'AuthorList'), 'Author').flatMap((au): Contributor[] => {
          const literal = text(field(au, 'CollectiveName'));
          const family = text(field(au, 'LastName'));
          if (literal) return [{ literal: literal.slice(0, 500) }];
          if (!family) return [];
          return [
            {
              family: family.slice(0, 200),
              given: (text(field(au, 'ForeName')) || text(field(au, 'Initials'))).slice(0, 200) || undefined,
              suffix: text(field(au, 'Suffix')).slice(0, 40) || undefined,
            },
          ];
        }).slice(0, 3000),
        issued: datePart(
          text(field(pubdate, 'Year')),
          text(field(pubdate, 'Month')),
          text(field(pubdate, 'Day'))
        ),
        publishedOnline: datePart(
          text(field(online, 'Year')),
          text(field(online, 'Month')),
          text(field(online, 'Day'))
        ),
        language: text(field(article, 'Language')),
        journal: text(field(journal, 'Title')),
        journalAbbreviation: text(field(journal, 'ISOAbbreviation')),
        volume: text(field(issue, 'Volume')),
        issue: text(field(issue, 'Issue')),
        pages: text(field(field(article, 'Pagination'), 'MedlinePgn')),
        issn: text(field(journal, 'ISSN')),
        abstract: list(field(article, 'Abstract'), 'AbstractText').map(text).join('\n').slice(0, 50000),
      },
      edition:
        types.some((type) => /retraction of|retraction notice|published erratum|expression of concern/iu.test(type)) ||
        events.some((event) => event.kind === 'retracts')
          ? 'notice'
        : types.includes('Preprint')
          ? 'preprint'
          : types.some((type) => /republished/iu.test(type))
            ? 'republished'
            : 'published',
      events,
      key: pmid.value,
      url: 'https://pubmed.ncbi.nlm.nih.gov/' + pmid.value + '/',
    });
  }
  return records;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function datePart(year: string, month = '', day = '') {
  if (!/^\d{4}$/u.test(year)) return undefined;
  const number = /^\d{1,2}$/u.test(month) ? Number(month) : months.indexOf(month.slice(0, 3).toLowerCase()) + 1;
  const valid = number >= 1 && number <= 12;
  return {
    year: Number(year),
    month: valid ? number : undefined,
    day: valid && /^\d{1,2}$/u.test(day) && Number(day) >= 1 && Number(day) <= 31 ? Number(day) : undefined,
  };
}

/** Crossref date-parts: [[year, month, day]]. */
const crossrefDate = (value: unknown) => {
  const [year, month, day] = array(array(object(value)['date-parts'])[0]).map((item) => String(item ?? ''));
  return datePart(year ?? '', month, day);
};

type Data = Record<string, unknown>;
const object = (item: unknown): Data =>
  item && typeof item === 'object' && !Array.isArray(item) ? (item as Data) : {};
const array = (item: unknown) => (Array.isArray(item) ? item : []);
const str = (item: unknown, max = 500) => (typeof item === 'string' ? item.trim().slice(0, max) : '');

const entities: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014',
};
const markup = new RegExp(
  '</?(?:jats:|mml:)?(?:i|b|u|em|strong|sub|sup|scp|sc|tt|italic|bold|underline|monospace|roman|sans-serif|strike|' +
    'span|br|p|title|math|mi|mo|mn|mrow|msub|msup|msubsup|mfrac|msqrt|mtext|mspace|mstyle|mover|munder|semantics|' +
    'inline-formula|alternatives|named-content|styled-content|ext-link|xref|fn)' +
    '(?:\\s+[\\w:.-]+\\s*=\\s*(?:"[^"]*"|\'[^\']*\'))*\\s*/?>',
  'giu'
);
/** Crossref and OpenAlex pass on publishers' markup and XML entities inside names and titles. */
const plain = (item: unknown, max = 500) =>
  str(item, max * 4)
    .replace(/&(amp|lt|gt|quot|apos|nbsp|ndash|mdash|#x[0-9a-f]{1,6}|#\d{1,7});/giu, (found, entity: string) => {
      if (!entity.startsWith('#')) return entities[entity.toLowerCase()]!;
      const code = Number(entity[1]!.toLowerCase() === 'x' ? '0' + entity.slice(1) : entity.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : found;
    })
    // A line break before a subscript comes from how the file was laid out, not from the word.
    .replace(/\s*\n\s*(?=<(?:jats:|mml:)?(?:sub|sup)\b)/giu, '')
    .replace(markup, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, max);

/** Crossref answers for a deleted or never registered DOI with a record that is no publication. */
function standIn(row: Data) {
  const doi = reference('doi', str(row.DOI));
  return (
    /listing of deleted dois/iu.test(str(array(row['container-title'])[0])) ||
    /\/deleted_doi/iu.test(str(object(object(row.resource).primary).URL, 1500)) ||
    untitled(plain(array(row.title)[0], 2000), doi ? [doi] : [])
  );
}
function crossref(item: unknown): SourceRecord[] {
  const row = object(item);
  const doi = reference('doi', str(row.DOI));
  const title = plain(array(row.title)[0], 2000);
  if (!doi || standIn(row)) return [];
  // 'update-to' is carried by a notice and 'updated-by' by the work it changes. A work that
  // names itself was changed in place. Some publishers also list a work's own notices under
  // 'update-to'; those are named under 'updated-by' as well.
  const changedBy = new Set(
    array(row['updated-by']).map((item) => reference('doi', str(object(item).DOI ?? object(item).doi))?.value)
  );
  const events: PublicationEvent[] = (['update-to', 'updated-by'] as const).flatMap((field) =>
    array(row[field]).flatMap((item) => {
      const event = object(item);
      const other = reference('doi', str(event.DOI ?? event.doi));
      if (field === 'update-to' && other && other.value !== doi.value && changedBy.has(other.value)) return [];
      const type = str(event.type).toLowerCase();
      const [notice, noticed] = /retraction|withdrawal|removal/u.test(type)
        ? (['retracts', 'retracted_by'] as const)
        : /correction|corrigendum|erratum/u.test(type)
          ? (['corrects', 'corrected_by'] as const)
          : type.includes('concern')
            ? (['expression_of_concern_for', 'expression_of_concern'] as const)
            : (['updates', 'updated_by'] as const);
      const kind = field === 'update-to' && other?.value !== doi.value ? notice : noticed;
      return [{ kind, related: related(other, doi, 'crossref', kind), detail: type }];
    })
  );
  const relation = object(row.relation);
  const relatedKinds: Record<string, PublicationEvent['kind']> = {
    'is-retracted-by': 'retracted_by',
    retracts: 'retracts',
    'is-corrected-by': 'corrected_by',
    'is-correction-of': 'corrects',
    'is-updated-by': 'updated_by',
    updates: 'updates',
    'is-replaced-by': 'updated_by',
    replaces: 'updates',
  };
  for (const [relationship, kind] of Object.entries(relatedKinds)) {
    for (const item of array(relation[relationship])) {
      const entry = object(item);
      const other = explicitReference(str(entry.id)) ?? reference('doi', str(entry.id));
      events.push({ kind, related: related(other, doi, 'crossref', kind), detail: relationship });
    }
  }
  const pub = array(array(object(row.published ?? row.issued)['date-parts'])[0]);
  const type = str(row.type);
  return [
    {
      bib: {
        title,
        kind:
          type === 'standard'
            ? 'standard'
            : type === 'book'
              ? 'book'
              : type === 'dissertation'
                ? 'thesis'
                : type === 'report'
                  ? 'report'
                  : 'article',
        authors: array(row.author)
          .map((item) => {
            const author = object(item);
            return plain(author.name) || [plain(author.family), plain(author.given)].filter(Boolean).join(', ');
          })
          .filter(Boolean)
          .slice(0, 300),
        contributors: array(row.author)
          .flatMap((item): Contributor[] => {
            const author = object(item);
            const family = plain(author.family, 200);
            if (family)
              return [{ family, given: plain(author.given, 200) || undefined, suffix: plain(author.suffix, 40) || undefined }];
            const literal = plain(author.name);
            return literal ? [{ literal }] : [];
          })
          .slice(0, 3000),
        issued: crossrefDate(row.issued ?? row.published),
        publishedOnline: crossrefDate(row['published-online']),
        publishedPrint: crossrefDate(row['published-print']),
        identifiers: [doi],
        year: Number.isInteger(pub[0]) ? String(pub[0]) : undefined,
        journal: plain(array(row['container-title'])[0]),
        journalAbbreviation: plain(array(row['short-container-title'])[0]),
        language: str(row.language, 40),
        volume: str(row.volume, 60),
        issue: str(row.issue, 60),
        pages: str(row.page, 100),
        articleNumber: str(row['article-number'], 100),
        publisher: plain(row.publisher),
        issn: str(array(row.ISSN)[0], 60),
      },
      edition:
        type === 'posted-content'
          ? 'preprint'
          : events.some((event) => ['retracts', 'corrects', 'expression_of_concern_for'].includes(event.kind))
            ? 'notice'
            : 'published',
      events,
      key: doi.value,
      url: 'https://doi.org/' + doi.value,
    },
  ];
}

function openalex(item: unknown): SourceRecord[] {
  const row = object(item);
  const title = plain(row.title ?? row.display_name, 2000);
  const doi = reference('doi', str(row.doi));
  const ids = object(row.ids);
  const pmid = reference('pmid', str(ids.pmid).split('/').at(-1) ?? '');
  const pmcid = reference('pmcid', str(ids.pmcid).split('/').at(-1) ?? '');
  const openId = str(row.id);
  if (!title || !openId) return [];
  const source = object(object(row.primary_location).source);
  const biblio = object(row.biblio);
  const pages = [str(biblio.first_page, 40), str(biblio.last_page, 40)].filter(Boolean).join('-');
  const events: PublicationEvent[] =
    row.is_retracted === true
      ? [
          {
            kind: 'retracted_by',
            related: { type: 'local', value: 'openalex retraction flag ' + openId.split('/').at(-1) },
            detail: 'Retraction reported by OpenAlex',
          },
        ]
      : [];
  return [
    {
      bib: {
        title,
        kind: str(row.type) === 'book' ? 'book' : 'article',
        authors: array(row.authorships)
          .map((author) => plain(object(object(author).author).display_name))
          .filter(Boolean),
        identifiers: [doi, pmid, pmcid].filter((item): item is Reference => !!item),
        year: Number.isInteger(row.publication_year) ? String(row.publication_year) : undefined,
        journal: plain(source.display_name),
        language: str(row.language, 40),
        volume: str(biblio.volume, 60),
        issue: str(biblio.issue, 60),
        pages,
      },
      edition: str(row.type) === 'preprint' ? 'preprint' : 'unknown',
      events,
      key: openId,
      url: openId,
    },
  ];
}

export class RemoteSources implements LiteratureSources {
  constructor(
    private readonly store: Store,
    private readonly transport: typeof fetch = fetch
  ) {}

  /** Nothing leaves offline or with lookups off. A public copy is only fetched when asked. */
  private allowed(_kind: 'externalMetadata' | 'publicFullText') {
    if (offlineEnvironment()) return false;
    if (this.store.one("SELECT 1 FROM settings WHERE key='offline_only' AND value='true'")) return false;
    return !!this.store.get<{ externalMetadata?: boolean }>('policy').externalMetadata;
  }

  private async fetchBounded(
    target: URL,
    kind: 'externalMetadata' | 'publicFullText',
    bytes: number,
    accept: string
  ) {
    let current = target;
    for (let redirect = 0; redirect < 4; redirect++) {
      if (!this.allowed(kind)) return { status: 'offline' as const };
      const interval = limits.get(current.hostname);
      if (current.protocol !== 'https:' || !interval || current.username || current.password || current.port)
        return { status: 'blocked' as const };
      const delay = this.store.tx(() => {
        const slot = this.store.one<{ next: number }>(
          'SELECT next FROM provider_slots WHERE host=?',
          current.hostname
        );
        const time = now();
        const next = Math.max(time, slot?.next ?? time);
        if (next - time <= 8000)
          this.store.run(
            'INSERT INTO provider_slots VALUES (?,?) ON CONFLICT(host) DO UPDATE SET next=excluded.next',
            current.hostname,
            next + interval
          );
        return next - time;
      });
      if (delay > 8000) return { status: 'temporary_failure' as const, retryMs: delay };
      if (delay) await wait(delay);
      if (!this.allowed(kind)) return { status: 'offline' as const };
      let response: Response;
      try {
        const timeout = kind === 'publicFullText' ? 30000 : 10000;
        response = await this.transport(current, {
          redirect: 'manual',
          headers: { Accept: accept, 'User-Agent': PRODUCT + '/' + VERSION },
          signal: AbortSignal.timeout(timeout),
        });
      } catch {
        return { status: 'temporary_failure' as const };
      }
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (!location) return { status: 'invalid_response' as const };
        current = new URL(location, current);
        if (
          current.hostname !== target.hostname &&
          !(
            kind === 'publicFullText' &&
            ['europepmc.org', 'www.ebi.ac.uk', 'pmc.ncbi.nlm.nih.gov'].includes(current.hostname)
          )
        )
          return { status: 'blocked' as const };
        continue;
      }
      const retry = response.headers.get('retry-after');
      const asked = retry ? (/^\d+$/u.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - now()) : 0;
      const retryMs = Math.min(DAY, Math.max(0, asked || 0));
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        if (response.status === 404) return { status: 'not_found' as const };
        if (response.status === 401 || response.status === 403 || response.status === 451)
          return { status: 'blocked' as const };
        // A pause the provider asks for holds for every request to it.
        if (retryMs)
          this.store.run('UPDATE provider_slots SET next=max(next,?) WHERE host=?', now() + retryMs, current.hostname);
        return { status: 'temporary_failure' as const, retryMs };
      }
      if (Number(response.headers.get('content-length')) > bytes) {
        await response.body.cancel();
        return { status: 'invalid_response' as const };
      }
      const segments: Uint8Array[] = [];
      let size = 0;
      const reader = response.body.getReader();
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.length;
          if (size > bytes || !this.allowed(kind)) {
            await reader.cancel();
            return { status: size > bytes ? ('invalid_response' as const) : ('offline' as const) };
          }
          segments.push(part.value);
        }
      } catch {
        return { status: 'temporary_failure' as const };
      }
      return {
        status: 'ok' as const,
        data: Buffer.concat(segments),
        contentType: response.headers.get('content-type') ?? '',
      };
    }
    return { status: 'blocked' as const };
  }

  private cacheKey(target: URL) {
    const clean = new URL(target);
    clean.searchParams.delete('api_key');
    return sha(clean.href);
  }

  /** An unreadable answer or an empty one is not kept: ask again next time. */
  private forget(target: URL) {
    this.store.run('UPDATE provider_cache SET expires=0 WHERE key=?', this.cacheKey(target));
  }

  /** Answers are kept for a day. A failure or nothing found is kept only while a requested pause
   *  lasts, so the next review that the user asks for tries again. */
  private async cached(target: URL, force = false): Promise<RemoteValue> {
    const key = this.cacheKey(target);
    const row = this.store.one<{
      status: SourceStatus;
      data: string;
      retrieved: number;
      last_success: number | null;
      expires: number;
    }>('SELECT * FROM provider_cache WHERE key=?', key);
    if (!this.allowed('externalMetadata'))
      return { status: 'offline', data: '', checked: now(), lastSuccess: row?.last_success ?? undefined };
    if (!force && row && row.expires > now())
      return {
        status: row.status,
        data: row.data,
        checked: row.retrieved,
        lastSuccess: row.last_success ?? undefined,
      };
    let fetched = await this.fetchBounded(
      target,
      'externalMetadata',
      6 * 1024 * 1024,
      'application/json, application/xml, text/xml'
    );
    if (fetched.status === 'temporary_failure' && (!fetched.retryMs || fetched.retryMs <= 2000)) {
      await wait(Math.max(300, fetched.retryMs ?? 0));
      fetched = await this.fetchBounded(
        target,
        'externalMetadata',
        6 * 1024 * 1024,
        'application/json, application/xml, text/xml'
      );
    }
    const time = now();
    const valid = fetched.status === 'ok';
    const lastSuccess = valid ? time : (row?.last_success ?? null);
    const data = valid ? fetched.data!.toString('utf8') : (row?.data ?? '');
    this.store.run(
      `INSERT INTO provider_cache VALUES (?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET
      status=excluded.status,data=excluded.data,retrieved=excluded.retrieved,last_success=excluded.last_success,expires=excluded.expires`,
      key,
      fetched.status,
      data,
      time,
      lastSuccess,
      time + (valid ? DAY : (fetched.retryMs ?? 0))
    );
    return { status: fetched.status, data, checked: time, lastSuccess: lastSuccess ?? undefined };
  }

  private async lookup(
    source: Provider,
    target: URL,
    decode: (data: string) => SourceRecord[],
    force = false
  ): Promise<Lookup> {
    const value = await this.cached(target, force);
    let status = value.status;
    let records: SourceRecord[] = [];
    if (status === 'ok') {
      try {
        records = decode(value.data);
        if (!records.length) {
          status = 'not_found';
          this.forget(target);
        }
      } catch {
        status = 'invalid_response';
        this.forget(target);
      }
    }
    return { source, status, records, checked: value.checked, lastSuccess: value.lastSuccess };
  }

  /** Without personal, nothing but the request itself is sent: no key that names the user. */
  private entrez(method: string, query: Record<string, string>, personal = false) {
    const apiKey = personal ? setting('PUBMED_KEY') : undefined;
    return url('eutils.ncbi.nlm.nih.gov', '/entrez/eutils/' + method + '.fcgi', {
      db: 'pubmed',
      tool: PRODUCT,
      ...query,
      ...(apiKey ? { api_key: apiKey } : {}),
    });
  }

  private async pubmedSearch(
    query: string,
    size: number,
    offset: number,
    force = false,
    personal = false
  ): Promise<Lookup> {
    const target = this.entrez(
      'esearch',
      { term: query, retmode: 'json', retmax: String(size), retstart: String(offset) },
      personal
    );
    const search = await this.cached(target, force);
    if (search.status !== 'ok')
      return {
        source: 'pubmed',
        status: search.status,
        records: [],
        checked: search.checked,
        lastSuccess: search.lastSuccess,
      };
    try {
      const ids = array(object(fromJson<Data>(search.data).esearchresult).idlist).filter((id) =>
        /^\d{1,10}$/u.test(String(id))
      );
      if (ids.length)
        return this.lookup(
          'pubmed',
          this.entrez('efetch', { id: ids.join(','), retmode: 'xml' }, personal),
          pubmedRecords,
          force
        );
      this.forget(target);
      return {
        source: 'pubmed',
        status: 'not_found',
        records: [],
        checked: search.checked,
        lastSuccess: search.lastSuccess,
      };
    } catch {
      this.forget(target);
      return { source: 'pubmed', status: 'invalid_response', records: [], checked: search.checked };
    }
  }

  async resolve(ref: Reference, force = false) {
    if (ref.type === 'pmid') {
      const pubmed = await this.lookup(
        'pubmed',
        this.entrez('efetch', { id: ref.value, retmode: 'xml' }),
        pubmedRecords,
        force
      );
      const doi = pubmed.records[0]?.bib.identifiers.find((item) => item.type === 'doi');
      return doi ? [pubmed, await this.crossrefDoi(doi.value, force)] : [pubmed];
    }
    if (ref.type === 'doi')
      return Promise.all([
        this.crossrefDoi(ref.value, force),
        this.pubmedSearch(ref.value + '[AID]', 3, 0, force),
      ]);
    if (ref.type === 'pmcid') return [await this.pubmedSearch(ref.value + '[PMCID]', 3, 0, force)];
    return [];
  }

  private async crossrefDoi(doi: string, force: boolean): Promise<Lookup> {
    let deleted = false;
    const found = await this.lookup(
      'crossref',
      url('api.crossref.org', '/works/' + encodeURIComponent(doi)),
      (data) => {
        const message = object(fromJson<Data>(data).message);
        deleted = !!str(message.DOI) && standIn(message);
        return crossref(message);
      },
      force
    );
    return deleted ? { ...found, deleted } : found;
  }

  async search(query: string, sources: Provider[], size: number, offset: number) {
    return Promise.all(
      sources.map(async (source) => {
        if (source === 'pubmed') return this.pubmedSearch(query, size, offset, false, true);
        if (source === 'crossref')
          return this.lookup(
            source,
            url('api.crossref.org', '/works', { query, rows: String(size), offset: String(offset) }),
            (data) => array(object(fromJson<Data>(data).message).items).flatMap(crossref)
          );
        if (source === 'openalex') {
          const apiKey = setting('OPENALEX_KEY');
          return this.lookup(
            source,
            url('api.openalex.org', '/works', {
              search: query,
              'per-page': String(size),
              page: String(Math.floor(offset / size) + 1),
              ...(apiKey ? { api_key: apiKey } : {}),
            }),
            (data) => array(fromJson<Data>(data).results).flatMap(openalex)
          );
        }
        return { source, status: 'not_found', records: [], checked: now() } satisfies Lookup;
      })
    );
  }

  private async archiveCopy(bib: Bib, pmcid: string): Promise<PublicCopy> {
    // PMC versions can have gaps. A later deposit is not necessarily the publication to cite.
    const listUrl = url(PMC_ARCHIVE, '/', {
      'list-type': '2',
      prefix: pmcid + '.',
      delimiter: '/',
      'max-keys': '20',
    });
    const listing = await this.fetchBounded(listUrl, 'publicFullText', 65536, 'application/xml');
    if (listing.status !== 'ok') return { status: listing.status };
    try {
      const root = xml(listing.data.toString('utf8')).children[0];
      if (root?.local !== 'ListBucketResult') return { status: 'invalid_response' };
      const prefixes = list(root, 'CommonPrefixes');
      if (!prefixes.length) return { status: 'not_found' };
      if (prefixes.length !== 1 || field(root, 'IsTruncated')?.text !== 'false') return { status: 'blocked' };
      const prefix = field(prefixes[0], 'Prefix')?.text ?? '';
      const match = /^(PMC\d{1,10})\.(\d{1,10})\/$/u.exec(prefix);
      if (!match || match[1] !== pmcid) return { status: 'invalid_response' };
      const key = prefix + prefix.slice(0, -1);
      const metadata = await this.fetchBounded(
        url(PMC_ARCHIVE, '/' + key + '.json'),
        'publicFullText',
        2 * 1024 * 1024,
        'application/json'
      );
      if (metadata.status !== 'ok') return { status: metadata.status };
      const record = object(JSON.parse(metadata.data.toString('utf8')));
      if (record.pmcid !== pmcid || record.version !== Number(match[2]))
        return { status: 'invalid_response' };
      for (const ref of bib.identifiers) {
        if (!['doi', 'pmid', 'pmcid'].includes(ref.type)) continue;
        const observed = record[ref.type];
        if (observed && String(observed).toLowerCase() !== ref.value.toLowerCase())
          return { status: 'invalid_response' };
      }
      if (
        record.is_pmc_openaccess !== true ||
        record.is_retracted !== false ||
        record.is_manuscript !== false
      ) {
        return { status: 'blocked' };
      }
      // Never request a file found in media_urls or follow a URL supplied by a record.
      if (!record.pdf_url) return { status: bib.abstract ? 'abstract_only' : 'not_found' };
      if (str(record.pdf_url).split('?')[0] !== 's3://pmc-oa-opendata/' + key + '.pdf') {
        return { status: 'invalid_response' };
      }
      const result = await this.fetchBounded(
        url(PMC_ARCHIVE, '/' + key + '.pdf'),
        'publicFullText',
        32 * 1024 * 1024,
        'application/pdf'
      );
      if (result.status !== 'ok') return { status: result.status };
      if (result.data.subarray(0, 5).toString() !== '%PDF-') return { status: 'invalid_response' };
      return { status: 'ok', bytes: result.data, source: 'pmc-oa' };
    } catch {
      return { status: 'invalid_response' };
    }
  }

  async publicCopy(bib: Bib): Promise<PublicCopy> {
    if (!this.allowed('publicFullText')) return { status: 'offline' };
    const ref =
      bib.identifiers.find((item) => item.type === 'pmcid') ??
      bib.identifiers.find((item) => item.type === 'pmid' || item.type === 'doi');
    if (!ref) return { status: 'not_found' };
    if (ref.type === 'pmcid') {
      const pmc = reference('pmcid', ref.value);
      if (!pmc) return { status: 'invalid_response' };
      const result = await this.archiveCopy(bib, pmc.value);
      if (result.status !== 'not_found' && result.status !== 'temporary_failure') return result;
    }
    const query =
      ref.type === 'pmcid'
        ? 'PMCID:' + ref.value
        : ref.type === 'pmid'
          ? 'EXT_ID:' + ref.value + ' AND SRC:MED'
          : 'DOI:"' + ref.value + '"';
    const found = await this.fetchBounded(
      url('www.ebi.ac.uk', '/europepmc/webservices/rest/search', {
        query,
        format: 'json',
        resultType: 'core',
        pageSize: '5',
      }),
      'publicFullText',
      2 * 1024 * 1024,
      'application/json'
    );
    if (found.status !== 'ok') return { status: found.status };
    try {
      const records = array(object(fromJson<Data>(found.data!.toString('utf8')).resultList).result).map(
        object
      );
      const item = records.find(
        (row) =>
          ref.value.toLowerCase() === str(row[ref.type] ?? (ref.type === 'pmid' ? row.id : '')).toLowerCase()
      );
      const pmc = reference('pmcid', str(item?.pmcid));
      if (!item || !pmc || str(item.isOpenAccess) !== 'Y')
        return { status: bib.abstract || item?.abstractText ? 'abstract_only' : 'not_found' };
      const result = await this.fetchBounded(
        url('europepmc.org', '/articles/' + pmc.value + '?pdf=render'),
        'publicFullText',
        32 * 1024 * 1024,
        'application/pdf'
      );
      if (result.status === 'ok' && result.data?.subarray(0, 5).toString() === '%PDF-')
        return { status: 'ok', bytes: result.data, source: 'europepmc' };
      return { status: result.status === 'ok' ? 'invalid_response' : result.status };
    } catch {
      return { status: 'invalid_response' };
    }
  }
}
