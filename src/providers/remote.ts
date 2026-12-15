import { envPath, fromJson, json, now, sha, VERSION, wait } from '../core/common.js';
import { attr, descendants, textOf, xml, type XmlNode } from '../documents/xml.js';
import type { Store } from '../storage/store.js';
import {
  explicitReference,
  reference,
  type Bib,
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
};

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
      const related = reference('pmid', text(field(item, 'PMID')));
      return kind && related
        ? [{ kind, related, detail: text(field(item, 'RefSource')).slice(0, 2000) }]
        : [];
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
          .filter(Boolean),
        language: text(field(article, 'Language')),
        journal: text(field(journal, 'Title')),
        journalAbbreviation: text(field(journal, 'ISOAbbreviation')),
        volume: text(field(issue, 'Volume')),
        issue: text(field(issue, 'Issue')),
        pages: text(field(field(article, 'Pagination'), 'MedlinePgn')),
        issn: text(field(journal, 'ISSN')),
        abstract: list(field(article, 'Abstract'), 'AbstractText').map(text).join('\n').slice(0, 50000),
      },
      edition: types.some((type) => /retraction of|published erratum|expression of concern/iu.test(type))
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

type Data = Record<string, unknown>;
const object = (item: unknown): Data =>
  item && typeof item === 'object' && !Array.isArray(item) ? (item as Data) : {};
const array = (item: unknown) => (Array.isArray(item) ? item : []);
const str = (item: unknown, max = 500) => (typeof item === 'string' ? item.trim().slice(0, max) : '');
function crossref(item: unknown): SourceRecord[] {
  const row = object(item);
  const doi = reference('doi', str(row.DOI));
  const title = str(array(row.title)[0], 2000);
  if (!doi || !title) return [];
  const events: PublicationEvent[] = array(row['update-to']).flatMap((item) => {
    const event = object(item);
    const related = reference('doi', str(event.DOI ?? event.doi));
    const type = str(event.type).toLowerCase();
    const kind = type.includes('retraction')
      ? 'retracts'
      : type.includes('correction') || type.includes('erratum')
        ? 'corrects'
        : type.includes('concern')
          ? 'expression_of_concern_for'
          : 'updates';
    return related ? [{ kind, related, detail: type }] : [];
  });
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
      const related = explicitReference(str(entry.id)) ?? reference('doi', str(entry.id));
      if (related) events.push({ kind, related, detail: relationship });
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
            return str(author.name) || [str(author.family), str(author.given)].filter(Boolean).join(', ');
          })
          .filter(Boolean),
        identifiers: [doi],
        year: Number.isInteger(pub[0]) ? String(pub[0]) : undefined,
        journal: str(array(row['container-title'])[0]),
        journalAbbreviation: str(array(row['short-container-title'])[0]),
        language: str(row.language, 40),
        volume: str(row.volume, 60),
        issue: str(row.issue, 60),
        pages: str(row.page, 100),
        articleNumber: str(row['article-number'], 100),
        publisher: str(row.publisher),
        issn: str(array(row.ISSN)[0], 60),
      },
      edition:
        type === 'posted-content'
          ? 'preprint'
          : events.some((event) => ['retracts', 'corrects'].includes(event.kind))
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
  const title = str(row.title ?? row.display_name, 2000);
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
          .map((author) => str(object(object(author).author).display_name))
          .filter(Boolean),
        identifiers: [doi, pmid, pmcid].filter((item): item is Reference => !!item),
        year: Number.isInteger(row.publication_year) ? String(row.publication_year) : undefined,
        journal: str(source.display_name),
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

  private allowed(kind: 'externalMetadata' | 'publicFullText') {
    return this.store.get<Record<string, boolean>>('policy')[kind];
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
        this.store.run(
          'INSERT INTO provider_slots VALUES (?,?) ON CONFLICT(host) DO UPDATE SET next=excluded.next',
          current.hostname,
          next + interval
        );
        return next - time;
      });
      if (delay > 8000) return { status: 'temporary_failure' as const };
      if (delay) await wait(delay);
      if (!this.allowed(kind)) return { status: 'offline' as const };
      let response: Response;
      try {
        const timeout = kind === 'publicFullText' ? 30000 : 10000;
        response = await this.transport(current, {
          redirect: 'manual',
          headers: { Accept: accept, 'User-Agent': 'med-ref/' + VERSION },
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
      const retryMs = retry ? (/^\d+$/u.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - now()) : 0;
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        if (response.status === 404) return { status: 'not_found' as const };
        if (response.status === 401 || response.status === 403 || response.status === 451)
          return { status: 'blocked' as const };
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

  private async cached(target: URL, force = false): Promise<RemoteValue> {
    const clean = new URL(target);
    clean.searchParams.delete('api_key');
    const key = sha(clean.href);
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
      time + (valid ? DAY : Math.max(30000, fetched.retryMs ?? 0))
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
        if (!records.length) status = 'not_found';
      } catch {
        status = 'invalid_response';
      }
    }
    return { source, status, records, checked: value.checked, lastSuccess: value.lastSuccess };
  }

  private entrez(method: string, query: Record<string, string>) {
    const apiKey = envPath('MED_REF_PUBMED_KEY');
    return url('eutils.ncbi.nlm.nih.gov', '/entrez/eutils/' + method + '.fcgi', {
      db: 'pubmed',
      tool: 'med-ref',
      ...query,
      ...(apiKey ? { api_key: apiKey } : {}),
    });
  }

  private async pubmedSearch(query: string, size: number, offset: number, force = false): Promise<Lookup> {
    const search = await this.cached(
      this.entrez('esearch', {
        term: query,
        retmode: 'json',
        retmax: String(size),
        retstart: String(offset),
      }),
      force
    );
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
          this.entrez('efetch', { id: ids.join(','), retmode: 'xml' }),
          pubmedRecords,
          force
        );
      return {
        source: 'pubmed',
        status: 'not_found',
        records: [],
        checked: search.checked,
        lastSuccess: search.lastSuccess,
      };
    } catch {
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

  private crossrefDoi(doi: string, force: boolean) {
    return this.lookup(
      'crossref',
      url('api.crossref.org', '/works/' + encodeURIComponent(doi)),
      (data) => crossref(fromJson<Data>(data).message),
      force
    );
  }

  async search(query: string, sources: Provider[], size: number, offset: number) {
    return Promise.all(
      sources.map(async (source) => {
        if (source === 'pubmed') return this.pubmedSearch(query, size, offset);
        if (source === 'crossref')
          return this.lookup(
            source,
            url('api.crossref.org', '/works', { query, rows: String(size), offset: String(offset) }),
            (data) => array(object(fromJson<Data>(data).message).items).flatMap(crossref)
          );
        if (source === 'openalex') {
          const apiKey = envPath('MED_REF_OPENALEX_KEY');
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
