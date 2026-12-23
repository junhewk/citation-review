import { z } from 'zod';
import { clean, compact, key } from '../core/common.js';
import type { Bib } from '../providers/catalog.js';

const disposition = z.enum(['list', 'inline', 'hold']);
export const labRulesSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  abstractOnly: z.enum(['hold', 'allow_exception']).optional(),
  requireFullText: z.boolean().default(false),
  requirePublicationCheck: z.boolean().default(false),
  allowRetractionException: z.boolean().default(true),
});
export const rulesSchema = z.object({
  journal: z.string().trim().min(1).max(200),
  issn: z.string().max(25).optional(),
  manuscriptType: z.string().trim().min(1).max(100).default('article'),
  citation: z.enum(['brackets', 'superscript', 'author_year']).default('brackets'),
  separator: z.enum([',', ', ', '; ', '/']).default(','),
  compressRanges: z.boolean().default(false),
  order: z.enum(['document', 'body_then_captions']).default('document'),
  maxAuthors: z.number().int().min(1).max(100).default(6),
  abbreviatedJournal: z.boolean().default(true),
  doiFinalPeriod: z.boolean().default(false),
  expandPageRange: z.boolean().default(false),
  nonEnglish: disposition.default('inline'),
  book: disposition.default('inline'),
  web: disposition.default('inline'),
  standard: disposition.default('list'),
  patent: disposition.default('list'),
  abstractOnly: z.enum(['hold', 'allow_exception']).default('hold'),
  lab: z.object({ sourceHash: z.string(), grantId: z.string(), policy: labRulesSchema }).optional(),
  ruleEvidence: z
    .array(z.object({ page: z.number().int().positive().optional(), description: z.string().max(250) }))
    .max(30)
    .default([]),
});
export type Rules = z.infer<typeof rulesSchema>;
export const oralScience = rulesSchema.parse({
  journal: 'Journal of Oral Science',
  issn: '1880-4926',
  citation: 'brackets',
  maxAuthors: 6,
  doiFinalPeriod: false,
  nonEnglish: 'inline',
  book: 'inline',
  web: 'inline',
  patent: 'list',
  standard: 'list',
  ruleEvidence: [{ description: 'Journal of Oral Science instructions, June 2026 fixed example' }],
});
export const standardStyle = rulesSchema.parse({
  journal: 'Numbered references',
  nonEnglish: 'list',
  book: 'list',
  web: 'list',
});

export function dispositionFor(bib: Bib, rules: Rules) {
  if (bib.kind === 'standard') return rules.standard;
  if (bib.kind === 'patent') return rules.patent;
  if (bib.kind === 'book') return rules.book;
  if (bib.kind === 'web') return rules.web;
  const english = bib.language
    ? /^(?:en|eng|english)(?:-|$)/iu.test(bib.language)
    : !/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(bib.title);
  return bib.kind === 'article' && !english ? rules.nonEnglish : 'list';
}

function author(name: string) {
  const [family, given, ...rest] = name.split(',').map((value) => value.trim());
  if (!given) return compact(name);
  const initials = given
    .split(/[\s.-]+/u)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return [family, initials, ...rest].filter(Boolean).join(' ');
}

const initials = (given: string) =>
  /^\p{Lu}{1,4}$/u.test(given)
    ? given
    : given
        .split(/[\s.-]+/u)
        .filter(Boolean)
        .map((part) => part[0]!.toUpperCase())
        .join('');

/** Structured names need no guessing; display strings are the fallback. */
function names(bib: Bib) {
  if (!bib.contributors?.length) return bib.authors.map((name) => ({ entry: author(name), family: surnameOf(name) }));
  return bib.contributors.map((person) => {
    if ('literal' in person) return { entry: compact(person.literal), family: compact(person.literal) };
    const family = [person.particle, person.family].filter(Boolean).join(' ');
    return {
      entry: [family, person.given ? initials(person.given) : '', person.suffix].filter(Boolean).join(' '),
      family,
    };
  });
}

export const surnameOf = (name: string) =>
  name.includes(',') ? name.split(',')[0]!.trim() : name.replace(/\s+[A-Z]{1,4}$/u, '').trim();

function pageRange(value: string, rules: Rules) {
  if (!rules.expandPageRange) return value;
  return value.replace(/\b(\d{2,})[-\u2013](\d+)\b/gu, (raw: string, start: string, end: string) => {
    return end.length < start.length ? start + '-' + start.slice(0, -end.length) + end : raw;
  });
}

/** The journal of a record whose style asks for an abbreviation that the record does not have. */
export function unabbreviated(bib: Bib, rules: Rules) {
  const journal = bib.journal?.trim();
  if (!rules.abbreviatedJournal || !journal || !/\s/u.test(journal)) return null;
  const short = bib.journalAbbreviation?.trim();
  return !short || short.toLowerCase() === journal.toLowerCase() ? journal : null;
}

export function bibliographyEntry(bib: Bib, rules: Rules, number?: number) {
  const all = names(bib);
  const people =
    all
      .slice(0, rules.maxAuthors)
      .map((item) => item.entry)
      .join(', ') + (all.length > rules.maxAuthors || bib.authorListComplete === false ? ', et al.' : '');
  const chunks: string[] = [];
  if (people) chunks.push(people.replace(/\.$/u, '') + '.');
  chunks.push(bib.title.replace(/[.!?]$/u, '') + '.');
  const journal =
    (rules.abbreviatedJournal ? bib.journalAbbreviation || bib.journal : bib.journal) || bib.publisher || '';
  const location = [
    bib.year,
    bib.volume ? (bib.year ? ';' : '') + bib.volume : '',
    bib.issue ? '(' + bib.issue + ')' : '',
    bib.pages || bib.articleNumber
      ? (bib.volume || bib.year ? ':' : '') + pageRange(bib.pages || bib.articleNumber || '', rules)
      : '',
  ].join('');
  if (journal || location)
    chunks.push([journal, location].filter(Boolean).join(' ').replace(/\.$/u, '') + '.');
  const doi = bib.identifiers.find((ref) => ref.type === 'doi')?.value;
  if (doi) chunks.push('https://doi.org/' + doi + (rules.doiFinalPeriod ? '.' : ''));
  if (!doi && bib.url && /^https:\/\/\S+$/u.test(bib.url)) chunks.push(bib.url);
  return clean((number === undefined ? '' : '[' + number + '] ') + chunks.join(' '));
}

export function authorYear(bib: Bib) {
  const families = names(bib)
    .map((item) => item.family)
    .filter(Boolean);
  const lead =
    families.length > 2 ? families[0] + ' et al.' : families.join(' & ') || bib.publisher || bib.title;
  return clean(lead + ' ' + (bib.year || 'n.d.'));
}

const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function numericLabel(numbers: number[], rules: Rules) {
  const unique = [...new Set(numbers)];
  const output: string[] = [];
  for (let i = 0; i < unique.length; i++) {
    let end = i;
    if (rules.compressRanges) while (unique[end + 1] === unique[end] + 1) end++;
    if (end - i >= 2) {
      output.push(unique[i] + '–' + unique[end]);
      i = end;
    } else output.push(String(unique[i]));
  }
  const joined = output.join(rules.separator);
  return rules.citation === 'superscript'
    ? joined.replace(/\d/gu, (char) => superscripts[Number(char)])
    : '[' + joined + ']';
}
export const alphabetical = (a: Bib, b: Bib) =>
  key(authorYear(a)).localeCompare(key(authorYear(b))) || key(a.title).localeCompare(key(b.title));
