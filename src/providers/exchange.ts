// src/providers/exchange.ts
//
// RIS, BibTeX and EndNote XML exchange (handoff sections 5 and 11, test T13).
// Import keeps the record count, identifiers, author order and Korean text,
// and reports every loss as a bounded generic warning that never echoes field
// values.  Export flattens values so a crafted field cannot inject extra
// records or tags, re-escapes braces so parse and write cycles stay stable,
// and regenerates citation keys deterministically.  Macros are never
// evaluated; there is no network access and no extra dependency.

import { reference, type Bib, type Reference, type SourceRecord } from './catalog.js';
import { clean, ensure } from '../core/common.js';
import { attr, descendants, textOf, xml, type XmlNode } from '../documents/xml.js';

const WARNING_LIMIT = 40;

function warningSink() {
  const seen = new Set<string>();
  const list: string[] = [];
  let dropped = 0;
  return {
    warn(message: string): void {
      if (seen.has(message)) return;
      if (list.length >= WARNING_LIMIT) {
        dropped += 1;
        return;
      }
      seen.add(message);
      list.push(message);
    },
    result(): string[] {
      if (dropped > 0) list.push('additional warnings omitted: ' + String(dropped));
      return list;
    },
  };
}

function sanitize(value: string): string {
  return clean(value).replace(/\s+/gu, ' ').trim();
}

function slug(value: string): string {
  return value.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

function newBib(): Bib {
  return { title: '', kind: 'article', authors: [], identifiers: [] };
}

function pushRef(identifiers: Reference[], ref: Reference | null): boolean {
  if (!ref || identifiers.length >= 40) return false;
  if (!identifiers.some((item) => item.type === ref.type && item.value === ref.value)) identifiers.push(ref);
  return true;
}

function scanIdentifiers(text: string, identifiers: Reference[]): number {
  let found = 0;
  const patterns: Array<[RegExp, Reference['type'], (match: RegExpExecArray) => string]> = [
    [/PMID\s*:?\s*(\d{1,10})/giu, 'pmid', (match) => match[1]],
    [/PMC\d{1,10}/giu, 'pmcid', (match) => match[0]],
    [/10\.\d{4,9}\/[^\s]+/gu, 'doi', (match) => match[0]],
    [/ISBN\s*:?\s*([\dXx-]{9,18})/giu, 'isbn', (match) => match[1]],
  ];
  for (const [pattern, type, pick] of patterns) {
    for (const match of text.matchAll(pattern)) {
      if (pushRef(identifiers, reference(type, pick(match)))) found += 1;
    }
  }
  return found;
}

const BIB_CAPS: Array<[string, number]> = [
  ['title', 2000],
  ['year', 20],
  ['journal', 500],
  ['journalAbbreviation', 500],
  ['language', 40],
  ['volume', 60],
  ['issue', 60],
  ['pages', 100],
  ['articleNumber', 100],
  ['publisher', 500],
  ['issn', 60],
  ['url', 1500],
  ['abstract', 50000],
];

function capBib(bib: Bib, note: (message: string) => void): Bib {
  const copy: Record<string, unknown> = { ...bib };
  for (const [field, max] of BIB_CAPS) {
    const value = copy[field];
    if (typeof value === 'string' && value.length > max) {
      copy[field] = undefined;
      note(`field ${field} exceeds the schema limit and was omitted`);
    }
  }
  const authors = bib.authors.filter((name) => name.length <= 500).slice(0, 300);
  if (authors.length !== bib.authors.length) note('author names were limited or omitted');
  copy.authors = authors;
  return copy as unknown as Bib;
}

// ---------------------------------------------------------------- RIS ----

const RIS_KIND: Record<string, Bib['kind']> = {
  JOUR: 'article',
  JOURN: 'article',
  BOOK: 'book',
  CHAP: 'book',
  STD: 'standard',
  STAND: 'standard',
  PAT: 'patent',
  PATENT: 'patent',
  THES: 'thesis',
  THESIS: 'thesis',
  RPRT: 'report',
  REPORT: 'report',
  WEB: 'web',
  WEBPAGE: 'web',
  GENERIC: 'other',
  UNKNOWN: 'other',
};
const RIS_AUTHORS = new Set(['AU', 'A1']);
const RIS_ATTACHMENTS = new Set(['L1', 'L2', 'L3', 'L4', 'L5']);
const RIS_HANDLED = new Set([
  'TY',
  'T1',
  'TI',
  'PY',
  'Y1',
  'DA',
  'JO',
  'JF',
  'JA',
  'M3',
  'VL',
  'IS',
  'SP',
  'EP',
  'DO',
  'SN',
  'PB',
  'LA',
  'UR',
  'AB',
  'N1',
  'N2',
  'NO',
  'KW',
  ...RIS_AUTHORS,
  ...RIS_ATTACHMENTS,
]);
const RIS_KNOWN = new Set([
  ...RIS_HANDLED,
  'ER',
  'T2',
  'ST',
  'TT',
  'AD',
  'CY',
  'ET',
  'CH',
  'AN',
  'SE',
  'LB',
  'DB',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
  'AV',
  'NV',
  'ID',
  'E1',
  'E2',
  'E3',
  'E4',
  'E5',
]);

function parseRis(text: string, warn: (message: string) => void): SourceRecord[] {
  const records: SourceRecord[] = [];
  let fields = new Map<string, string[]>();
  let lastTag = '';
  let seen = 0;
  const flush = (truncated: boolean): void => {
    if (fields.size) {
      seen += 1;
      const record = risRecord(fields, seen, warn);
      if (record) records.push(record);
      fields = new Map();
      if (truncated) warn('ris: file ended inside a record');
    }
    lastTag = '';
  };
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (!line.trim()) continue;
    const strict = line.match(/^([A-Z][A-Z0-9])  - ?(.*)$/);
    const loose = line.match(/^([A-Z][A-Z0-9]) - (.*)$/);
    const match = strict ?? (loose && RIS_KNOWN.has(loose[1]) ? loose : null);
    if (match) {
      const tag = match[1];
      if (tag === 'ER') {
        flush(false);
        continue;
      }
      lastTag = tag;
      const values = fields.get(tag) ?? [];
      values.push(sanitize(match[2]));
      fields.set(tag, values);
    } else if (lastTag && fields.has(lastTag)) {
      fields.get(lastTag)!.push(sanitize(line));
    } else {
      warn('ris: line outside any field was ignored');
    }
  }
  flush(true);
  return records;
}

function risRecord(
  fields: Map<string, string[]>,
  no: number,
  warn: (message: string) => void
): SourceRecord | null {
  const note = (message: string): void => warn(`ris: record ${no}: ${message}`);
  const joined = (tag: string): string => (fields.get(tag) ?? []).join(' ').trim();
  const bib = newBib();
  const primary = joined('T1');
  const secondary = joined('TI');
  if (primary && secondary && primary !== secondary)
    note('primary and secondary titles differ, primary was used');
  const title = primary || secondary;
  if (!title) {
    note('record without a title was skipped');
    return null;
  }
  if (title.length > 2000) {
    note('title exceeds the schema limit, record was skipped');
    return null;
  }
  bib.title = title;
  for (const [tag, values] of fields) {
    if (!RIS_AUTHORS.has(tag)) continue;
    for (const value of values) {
      if (!value) continue;
      if (bib.authors.length < 300) bib.authors.push(value);
      else {
        note('author limit reached, extra authors ignored');
        break;
      }
    }
  }
  const type = joined('TY').toUpperCase();
  if (type) {
    const kind = RIS_KIND[type];
    if (kind) bib.kind = kind;
    else {
      bib.kind = 'other';
      note('unrecognized reference type, treated as other');
    }
  }
  const py = joined('PY');
  const date = joined('Y1') || joined('DA');
  const year = py.match(/^\d{4}/u)?.[0] ?? date.match(/\b(\d{4})\b/u)?.[1] ?? '';
  if (year) bib.year = year;
  else if (date) note('year could not be read from the date field');
  const textFields: Array<
    [
      string,
      'journal' | 'journalAbbreviation' | 'volume' | 'issue' | 'issn' | 'publisher' | 'language' | 'url',
    ]
  > = [
    ['JO', 'journal'],
    ['JF', 'journalAbbreviation'],
    ['VL', 'volume'],
    ['IS', 'issue'],
    ['SN', 'issn'],
    ['PB', 'publisher'],
    ['LA', 'language'],
    ['UR', 'url'],
  ];
  for (const [tag, field] of textFields) {
    const value = joined(tag);
    if (value) bib[field] = value;
  }
  if (joined('JA')) {
    if (joined('JF')) bib.journal = joined('JF');
    bib.journalAbbreviation = joined('JA');
  } else if (joined('JF') && !joined('JO')) {
    // Alone, JF is what the format says it is: the full name.
    bib.journal = joined('JF');
    delete bib.journalAbbreviation;
  }
  const abstract = [joined('AB'), joined('N2')].filter(Boolean).join(' ');
  if (abstract) bib.abstract = abstract;
  const pages = joined('SP');
  const end = joined('EP');
  if (pages && end && /^\d{1,9}$/u.test(pages)) bib.pages = pages + '-' + end;
  else if (pages) bib.pages = pages;
  else if (end) note('end page ignored without a start page');
  // Publishers also export DOI resolver URLs in UR and labelled DOIs in M3.
  // Do not treat arbitrary article URLs or the usual M3 document type as identifiers.
  const dois = new Set<string>();
  const declared = new Set<string>();
  for (const field of ['DO', 'M3', 'UR']) {
    for (const value of fields.get(field) ?? []) {
      if (field === 'UR' && !/^https?:\/\/(?:dx\.)?doi\.org\//iu.test(value)) continue;
      if (field === 'M3' && !/^doi\s*:/iu.test(value)) {
        note('tag M3 is not representable and was ignored');
        continue;
      }
      const doi = reference('doi', value);
      if (doi) {
        dois.add(doi.value);
        if (field === 'DO') declared.add(doi.value);
      } else note('doi ignored');
    }
  }
  if (dois.size > 1)
    note(declared.size === 1 ? 'conflicting DOI fields, retained DO' : 'conflicting DOI fields ignored');
  const selected = declared.size ? declared : dois;
  if (selected.size === 1) pushRef(bib.identifiers, { type: 'doi', value: [...selected][0] });
  const notes = [joined('N1'), joined('NO')].filter(Boolean).join(' ');
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note('note text is not representable and was skipped');
  if (fields.has('KW')) note('keywords are not representable and were ignored');
  for (const tag of fields.keys()) {
    if (RIS_ATTACHMENTS.has(tag)) note('attachment tags were ignored');
    else if (!RIS_HANDLED.has(tag)) note(`tag ${tag} is not representable and was ignored`);
  }
  return { bib: capBib(bib, note), edition: 'unknown', events: [] };
}

// ------------------------------------------------------------ BibTeX ----

const BIB_KIND: Record<string, Bib['kind']> = {
  article: 'article',
  book: 'book',
  inbook: 'book',
  incollection: 'book',
  standard: 'standard',
  patent: 'patent',
  phdthesis: 'thesis',
  mastersthesis: 'thesis',
  thesis: 'thesis',
  techreport: 'report',
  report: 'report',
  web: 'web',
  online: 'web',
  misc: 'other',
};
const BIB_TEXT_FIELDS: Array<
  [
    string,
    (
      | 'year'
      | 'journal'
      | 'journalAbbreviation'
      | 'volume'
      | 'issue'
      | 'pages'
      | 'articleNumber'
      | 'issn'
      | 'publisher'
      | 'language'
      | 'abstract'
      | 'url'
    ),
  ]
> = [
  ['year', 'year'],
  ['journal', 'journal'],
  ['journaltitle', 'journal'],
  ['shortjournal', 'journalAbbreviation'],
  ['journalabbreviation', 'journalAbbreviation'],
  ['volume', 'volume'],
  ['number', 'issue'],
  ['pages', 'pages'],
  ['articlenumber', 'articleNumber'],
  ['issn', 'issn'],
  ['publisher', 'publisher'],
  ['language', 'language'],
  ['abstract', 'abstract'],
  ['url', 'url'],
];
const BIB_ID_FIELDS: Array<[string, Reference['type']]> = [
  ['doi', 'doi'],
  ['pmid', 'pmid'],
  ['pmcid', 'pmcid'],
  ['isbn', 'isbn'],
];
const BIB_ACCEPTED = new Set([
  'title',
  'author',
  'note',
  ...BIB_TEXT_FIELDS.map((entry) => entry[0]),
  ...BIB_ID_FIELDS.map((entry) => entry[0]),
]);

function scanGroup(text: string, start: number): number {
  const parenEntry = text[start] === '(';
  let depth = 0;
  let inQuote = false;
  for (let index = start; index < text.length; index += 1) {
    const ch = text[index];
    if (ch === '\\') {
      index += 1;
      continue;
    }
    if (!parenEntry) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return index + 1;
      }
      continue;
    }
    if (ch === '"' && depth === 0) {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === ')' && depth === 0) return index + 1;
  }
  return -1;
}

function unescapeValue(value: string): string {
  return value.replace(/\\([{}"\\])/gu, '$1');
}

function splitAuthorList(value: string): string[] {
  const parts: string[] = [];
  const lower = value.toLowerCase();
  const isSpace = (ch: string | undefined): boolean => ch !== undefined && /\s/u.test(ch);
  let depth = 0;
  let start = 0;
  for (let index = 0; index + 3 <= value.length; index += 1) {
    const ch = value[index];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (
      depth === 0 &&
      lower.startsWith('and', index) &&
      isSpace(value[index - 1]) &&
      isSpace(value[index + 3])
    ) {
      parts.push(value.slice(start, index));
      start = index + 3;
      index += 2;
    }
  }
  parts.push(value.slice(start));
  return parts.map((part) => sanitize(part).replace(/,+$/u, '')).filter(Boolean);
}

function parseBib(text: string, warn: (message: string) => void): SourceRecord[] {
  const records: SourceRecord[] = [];
  let seen = 0;
  let position = 0;
  while (position < text.length) {
    const at = text.indexOf('@', position);
    if (at === -1) break;
    const header = /^@([a-zA-Z]+)\s*([{(])/u.exec(text.slice(at));
    if (!header) {
      position = at + 1;
      continue;
    }
    const end = scanGroup(text, at + header[0].length - 1);
    ensure(end !== -1, 'invalid_bibtex', 'Check that every BibTeX entry has a closing brace.');
    const body = text.slice(at + header[0].length, end - 1);
    position = end;
    const type = header[1].toLowerCase();
    if (type === 'comment' || type === 'string' || type === 'preamble') {
      if (type === 'string') warn('bibtex: macro definitions are not expanded');
      continue;
    }
    seen += 1;
    const note = (message: string): void => warn(`bibtex: record ${seen}: ${message}`);
    const comma = body.indexOf(',');
    if (comma < 1) {
      note('entry without a citation key was skipped');
      continue;
    }
    const record = bibRecord(parseBibFields(body.slice(comma + 1), note), type, note);
    if (record) records.push(record);
  }
  return records;
}

function parseBibFields(body: string, note: (message: string) => void): Map<string, string[]> {
  const fields = new Map<string, string[]>();
  let position = 0;
  while (position < body.length) {
    const match = /^\s*([a-zA-Z]+)\s*=\s*/u.exec(body.slice(position));
    if (!match) {
      const comma = body.indexOf(',', position);
      if (comma === -1) break;
      position = comma + 1;
      note('malformed field was skipped');
      continue;
    }
    const name = match[1].toLowerCase();
    let cursor = position + match[0].length;
    let value = '';
    const opener = body[cursor];
    if (opener === '{') {
      const end = scanGroup(body, cursor);
      ensure(end !== -1, 'invalid_bibtex', 'Check that every BibTeX value has a closing brace.');
      value = unescapeValue(body.slice(cursor + 1, end - 1));
      cursor = end;
    } else if (opener === '"') {
      let index = cursor + 1;
      while (index < body.length) {
        if (body[index] === '\\') {
          index += 2;
          continue;
        }
        if (body[index] === '"') break;
        index += 1;
      }
      ensure(index < body.length, 'invalid_bibtex', 'Check that every quoted BibTeX value is closed.');
      value = unescapeValue(body.slice(cursor + 1, index));
      cursor = index + 1;
    } else {
      const bare = /^[^,]*/u.exec(body.slice(cursor))![0];
      value = unescapeValue(bare.trim());
      cursor += bare.length;
    }
    const values = fields.get(name) ?? [];
    values.push(value);
    fields.set(name, values);
    position = cursor;
    const comma = body.indexOf(',', position);
    if (comma === -1) break;
    position = comma + 1;
  }
  return fields;
}

function bibRecord(
  fields: Map<string, string[]>,
  type: string,
  note: (message: string) => void
): SourceRecord | null {
  const first = (name: string): string => (fields.get(name) ?? [])[0] ?? '';
  const bib = newBib();
  const title = first('title');
  if (!title) {
    note('entry without a title was skipped');
    return null;
  }
  if (title.length > 2000) {
    note('title exceeds the schema limit, entry was skipped');
    return null;
  }
  bib.title = title;
  for (const name of splitAuthorList((fields.get('author') ?? []).join(' '))) {
    if (bib.authors.length < 300) bib.authors.push(name);
    else {
      note('author limit reached, extra authors ignored');
      break;
    }
  }
  for (const [name, field] of BIB_TEXT_FIELDS) {
    const value = first(name);
    if (value && !bib[field]) bib[field] = value;
  }
  for (const [name, idType] of BIB_ID_FIELDS) {
    const value = first(name);
    if (value && !pushRef(bib.identifiers, reference(idType, value)))
      note(`${name} ignored as an identifier`);
  }
  const notes = first('note');
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note('note text is not representable and was skipped');
  const kind = BIB_KIND[type];
  if (kind) bib.kind = kind;
  else {
    bib.kind = 'other';
    note('entry type is not representable, treated as other');
  }
  for (const [name, values] of fields) {
    if (values.length > 1) note(`duplicate field ${name} ignored`);
    if (!BIB_ACCEPTED.has(name)) note(`field ${name} is not representable and was ignored`);
  }
  return { bib: capBib(bib, note), edition: 'unknown', events: [] };
}

// --------------------------------------------------------- EndNote XML ----

const XML_KIND: Record<string, Bib['kind']> = {
  'journal article': 'article',
  book: 'book',
  'book section': 'book',
  'edited book': 'book',
  report: 'report',
  thesis: 'thesis',
  patent: 'patent',
  standard: 'standard',
  'web page': 'web',
  generic: 'other',
};
const XML_TYPE_NUMBERS: Record<string, Bib['kind']> = { '17': 'article' };
const XML_TEXT_FIELDS: Array<
  [string[], 'year' | 'pages' | 'volume' | 'issue' | 'abstract' | 'language' | 'publisher']
> = [
  [['dates', 'year'], 'year'],
  [['pages'], 'pages'],
  [['volume'], 'volume'],
  [['number'], 'issue'],
  [['abstract'], 'abstract'],
  [['lang'], 'language'],
  [['publisher'], 'publisher'],
];
const XML_KNOWN = new Set([
  'rec-number',
  'ref-type',
  'contributors',
  'titles',
  'dates',
  'pub-dates',
  'pages',
  'volume',
  'number',
  'abstract',
  'lang',
  'isbn',
  'url',
  'urls',
  'notes',
  'alt-notes',
  'publisher',
  'electronic-resource-num',
  'electronic-resource-number',
  'electronic-resource-numbers',
  'accession-num',
  'remote-database-provider',
  'remote-database-name',
]);

function child(node: XmlNode | undefined, local: string): XmlNode | undefined {
  return node?.children.find((item) => item.local === local);
}

function findLocal(node: XmlNode, local: string): XmlNode | undefined {
  if (node.local === local) return node;
  for (const item of node.children) {
    const found = findLocal(item, local);
    if (found) return found;
  }
  return undefined;
}

function parseXml(text: string, warn: (message: string) => void): SourceRecord[] {
  const root = xml(text);
  const recordsNode = findLocal(root, 'records');
  ensure(recordsNode, 'invalid_exchange_xml', 'Check that the file contains an EndNote records section.');
  const nodes = recordsNode.children.filter((node) => node.local === 'record');
  if (!nodes.length) {
    warn('xml: no records were found');
    return [];
  }
  const records: SourceRecord[] = [];
  nodes.forEach((node, index) => {
    const record = xmlRecord(node, text, index + 1, warn);
    if (record) records.push(record);
  });
  return records;
}

function xmlRecord(
  node: XmlNode,
  source: string,
  no: number,
  warn: (message: string) => void
): SourceRecord | null {
  const note = (message: string): void => warn(`xml: record ${no}: ${message}`);
  const read = (item: XmlNode | undefined): string => (item ? sanitize(textOf(item, source)) : '');
  const bib = newBib();
  const contributors = child(node, 'contributors');
  const authorBox = child(contributors, 'authors') ?? contributors;
  for (const author of (authorBox?.children ?? []).filter((item) => item.local === 'author')) {
    const name = read(author);
    if (!name) continue;
    if (bib.authors.length < 300) bib.authors.push(name);
    else {
      note('author limit reached, extra authors ignored');
      break;
    }
  }
  if (child(contributors, 'editors')) note('editors are not representable and were ignored');
  const refType = child(node, 'ref-type');
  const typeName = refType ? (attr(refType, 'name') ?? '') : '';
  const kind =
    XML_KIND[typeName.toLowerCase()] ??
    (refType ? XML_TYPE_NUMBERS[textOf(refType, source).trim()] : undefined);
  if (kind) bib.kind = kind;
  else if (refType) {
    bib.kind = 'other';
    note('reference type is not representable, treated as other');
  }
  const titles = child(node, 'titles');
  const title = read(child(titles, 'title')) || read(child(titles, 'primary-title'));
  if (!title) {
    note('record without a title was skipped');
    return null;
  }
  if (title.length > 2000) {
    note('title exceeds the schema limit, record was skipped');
    return null;
  }
  bib.title = title;
  const journal = read(child(titles, 'secondary-title'));
  if (journal) bib.journal = journal;
  for (const [path, field] of XML_TEXT_FIELDS) {
    const value = read(path.reduce<XmlNode | undefined>((current, local) => child(current, local), node));
    if (value && !bib[field]) bib[field] = value;
  }
  const urlValue = read(findLocal(node, 'url'));
  if (urlValue) bib.url = urlValue;
  const isbn = read(child(node, 'isbn'));
  if (isbn && !pushRef(bib.identifiers, reference('isbn', isbn))) note('isbn ignored');
  for (const element of descendants(node)) {
    const value = read(element);
    if (!value) continue;
    if (element.local === 'electronic-resource-num' || element.local === 'electronic-resource-number') {
      if (/^10\./u.test(value)) {
        if (!pushRef(bib.identifiers, reference('doi', value))) note('doi ignored');
      } else if (/^PMC\d/iu.test(value)) {
        if (!pushRef(bib.identifiers, reference('pmcid', value))) note('pmcid ignored');
      } else note('electronic resource number is not a doi or pmcid and was ignored');
    } else if (element.local === 'pubmed-id' || element.local === 'pmid') {
      if (!pushRef(bib.identifiers, reference('pmid', value))) note('pmid ignored');
    }
  }
  const accession = read(child(node, 'accession-num'));
  if (accession) {
    const database = (
      read(child(node, 'remote-database-provider')) +
      ' ' +
      read(child(node, 'remote-database-name'))
    ).toLowerCase();
    if (/\b(nlm|pubmed)\b/u.test(database) || database.includes('national library of medicine')) {
      if (!pushRef(bib.identifiers, reference('pmid', accession))) note('accession-num is not a valid pmid');
    } else note('accession-num ignored without an NLM or PubMed database name');
  }
  const notes = read(child(node, 'notes')) || read(child(node, 'alt-notes'));
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note('note text is not representable and was skipped');
  const unknown = [...new Set(node.children.map((item) => item.local))].filter(
    (local) => !XML_KNOWN.has(local)
  );
  if (unknown.length) note('unsupported XML elements ignored');
  return { bib: capBib(bib, note), edition: 'unknown', events: [] };
}

// ------------------------------------------------------------- export ----

const RIS_TYPE_CODE: Record<Bib['kind'], string> = {
  article: 'JOUR',
  book: 'BOOK',
  standard: 'STD',
  patent: 'PAT',
  thesis: 'THES',
  report: 'RPRT',
  web: 'WEB',
  other: 'GENERIC',
};
const BIB_ENTRY_TYPE: Record<Bib['kind'], string> = {
  article: 'article',
  book: 'book',
  standard: 'standard',
  patent: 'patent',
  thesis: 'thesis',
  report: 'techreport',
  web: 'web',
  other: 'misc',
};

function escapeBibValue(value: string): string {
  return value.replace(/([\\{}])/gu, '\\$1');
}

function bibKey(bib: Bib, index: number, used: Set<string>): string {
  const year = (bib.year ?? '').replace(/\D/gu, '').slice(0, 4);
  const doi = bib.identifiers.find((ref) => ref.type === 'doi');
  const first = bib.authors[0] ?? '';
  const base =
    slug(doi ? (doi.value.split('/')[1] ?? '') : first.split(',')[0] || first.split(' ')[0] || '') || 'ref';
  let key = base + year;
  if (used.has(key)) {
    let serial = index + 1;
    while (used.has(base + '-' + serial)) serial += 1;
    key = base + '-' + serial;
  }
  used.add(key);
  return key;
}

function risRecordLines(bib: Bib, no: number, warn: (message: string) => void): string[] {
  const note = (message: string): void => warn(`ris: record ${no}: ${message}`);
  const lines = ['TY  - ' + (RIS_TYPE_CODE[bib.kind] ?? 'GENERIC')];
  const add = (tag: string, value: string): void => {
    const safe = sanitize(value);
    if (safe) lines.push(tag + '  - ' + safe);
  };
  add('TI', bib.title);
  for (const author of bib.authors) add('AU', author);
  if (bib.year) add('PY', bib.year);
  if (bib.journal) add('JO', bib.journal);
  if (bib.journalAbbreviation) add('JF', bib.journalAbbreviation);
  if (bib.volume) add('VL', bib.volume);
  if (bib.issue) add('IS', bib.issue);
  const range = (bib.pages ?? '').match(/^(\d{1,9})-(\d{1,9})$/u);
  if (range) {
    add('SP', range[1]);
    add('EP', range[2]);
  } else add('SP', bib.pages ?? '');
  for (const ref of bib.identifiers) {
    if (ref.type === 'doi') add('DO', ref.value);
    else if (ref.type === 'pmid') add('N1', 'PMID: ' + ref.value);
    else if (ref.type === 'pmcid') add('N1', 'PMCID: ' + ref.value);
    else if (ref.type === 'isbn') add('N1', 'ISBN: ' + ref.value);
    else note('note identifiers are not representable and were skipped');
  }
  if (bib.issn) add('SN', bib.issn);
  if (bib.publisher) add('PB', bib.publisher);
  if (bib.language) add('LA', bib.language);
  if (bib.abstract) add('AB', bib.abstract);
  if (bib.url) add('UR', bib.url);
  if (bib.articleNumber) note('article number is not representable');
  if (bib.bibliographyOnly) note('bibliography-only flag is not representable');
  lines.push('ER  - ');
  return lines;
}

function bibtexBlock(bib: Bib, index: number, used: Set<string>, warn: (message: string) => void): string {
  const note = (message: string): void => warn(`bibtex: record ${index + 1}: ${message}`);
  const fields: string[] = [];
  const add = (name: string, value: string): void => {
    const safe = sanitize(value);
    if (safe) fields.push('  ' + name + ' = {' + escapeBibValue(safe) + '}');
  };
  add('title', bib.title);
  add('author', bib.authors.join(' and '));
  if (bib.year) add('year', bib.year);
  if (bib.journal) add('journal', bib.journal);
  if (bib.journalAbbreviation) add('shortjournal', bib.journalAbbreviation);
  if (bib.volume) add('volume', bib.volume);
  if (bib.issue) add('number', bib.issue);
  if (bib.pages) add('pages', bib.pages);
  if (bib.articleNumber) add('articlenumber', bib.articleNumber);
  if (bib.issn) add('issn', bib.issn);
  if (bib.publisher) add('publisher', bib.publisher);
  if (bib.language) add('language', bib.language);
  if (bib.abstract) add('abstract', bib.abstract);
  if (bib.url) add('url', bib.url);
  const find = (type: Reference['type']): Reference | undefined =>
    bib.identifiers.find((ref) => ref.type === type);
  for (const [name, idType] of [
    ['doi', 'doi'],
    ['pmid', 'pmid'],
    ['pmcid', 'pmcid'],
    ['isbn', 'isbn'],
  ] as Array<[string, Reference['type']]>) {
    const ref = find(idType);
    if (ref) add(name, ref.value);
    if (bib.identifiers.filter((item) => item.type === idType).length > 1)
      note('multiple identifiers of one type, only the first was written');
  }
  for (const ref of bib.identifiers) {
    if (!['doi', 'pmid', 'pmcid', 'isbn'].includes(ref.type))
      note('note identifiers are not representable and were skipped');
  }
  if (bib.bibliographyOnly) note('bibliography-only flag is not representable');
  const type = BIB_ENTRY_TYPE[bib.kind] ?? 'misc';
  return '@' + type + '{' + bibKey(bib, index, used) + ',\n' + fields.join(',\n') + '\n}';
}

// ---------------------------------------------------------- dispatchers ----

export function parseExchange(
  text: string,
  format: 'ris' | 'bib' | 'xml'
): { records: SourceRecord[]; warnings: string[] } {
  ensure(typeof text === 'string', 'invalid_input', 'Provide the exchange file as text.');
  ensure(format === 'ris' || format === 'bib' || format === 'xml', 'invalid_format', 'Use ris, bib or xml.');
  const sink = warningSink();
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (!body.trim()) {
    sink.warn('empty exchange input');
    return { records: [], warnings: sink.result() };
  }
  const records =
    format === 'ris'
      ? parseRis(body, sink.warn)
      : format === 'bib'
        ? parseBib(body, sink.warn)
        : parseXml(body, sink.warn);
  return { records, warnings: sink.result() };
}

export function writeExchange(items: Bib[], format: 'ris' | 'bib'): { text: string; warnings: string[] } {
  ensure(Array.isArray(items), 'invalid_input', 'Provide a list of bibliography entries.');
  ensure(format === 'ris' || format === 'bib', 'invalid_format', 'Use ris or bib.');
  for (const item of items) {
    ensure(
      item !== null && typeof item === 'object' && typeof item.title === 'string' && item.title.trim() !== '',
      'invalid_bib',
      'Every entry needs a non-empty title.'
    );
  }
  const sink = warningSink();
  if (!items.length) sink.warn('no records to export');
  if (format === 'ris') {
    const text =
      items.map((item, index) => risRecordLines(item, index + 1, sink.warn).join('\r\n')).join('\r\n') +
      (items.length ? '\r\n' : '');
    return { text, warnings: sink.result() };
  }
  const used = new Set<string>();
  const text =
    items.map((item, index) => bibtexBlock(item, index, used, sink.warn)).join('\n\n') +
    (items.length ? '\n' : '');
  return { text, warnings: sink.result() };
}
