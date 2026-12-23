// What an export may change. A marker is replaced only when every reference in it is
// settled; otherwise it stays exactly as written. When an existing numbering cannot be
// rebuilt consistently, nothing in the manuscript is rewritten.
import { clean } from '../core/common.js';
import { intersects, type Edit, type EditPlan } from '../documents/types.js';
import type { Reference, Version } from '../providers/catalog.js';
import { bracketedNumber, citationLabel, type Manuscript, type Marker } from './manuscript.js';
import {
  alphabetical,
  authorYear,
  bibliographyEntry,
  dispositionFor,
  numericLabel,
  type Rules,
} from './style.js';

export type PlanRow = {
  c: number;
  marker: number;
  ref: Reference | null;
  version: Version | null;
  /** Why this reference cannot be listed, if it cannot. */
  blocked: string | null;
};

const listBlockers = new Set([
  'duplicate_bibliography_label',
  'bibliography_multiline_paragraph',
  'bibliography_region_ambiguous',
  'bibliography_entry_ambiguous',
  'ambiguous_bibliography_link',
]);

/** A Word or HWP field that carries a citation, as opposed to a page number or cross reference. */
export const citationField = (marker: Pick<Marker, 'kind' | 'original'>) =>
  marker.kind === 'field' &&
  /^\s*[[(]\s*\d{1,4}(?:\s*[,;–-]\s*\d{1,4})*\s*[\])]\s*$|\([^()]*\b(?:19|20)\d{2}[a-z]?\b[^()]*\)/u.test(marker.original);

/** Numbers that could be citations. A lone year, or a span from zero, is not one. */
const couldCite = (content: string) =>
  citationLabel.test(content) &&
  !/^(?:19|20)\d\d$/u.test(content) &&
  content.split(/[,;–-]/u).every((part) => Number(part) > 0);

const listHeading =
  /^(?:#{1,6}\s+)?(?:(?:\d{1,2}|[IVX]{1,4})[.)]\s*)?(?:references?(?:\s+(?:list|and notes))?|bibliography|works cited|literature cited|참고\s*(?:문헌|자료)|인용\s*문헌)\s*:?\s*$/iu;
const listLine = /^\s*(?:\[\d{1,4}\]|\d{1,4}[.)])\s+(?=.*(?:\b(?:19|20)\d\d|\bdoi\b|\bPMID\b))/iu;

/** A reference list the server cannot read, so that numbers in the text may point into it. */
function unreadList(document: Manuscript) {
  const lines = document.scan.paragraphs.flatMap((paragraph) => paragraph.text.split('\n'));
  return (
    lines.some((line) => listHeading.test(line.trim())) ||
    // An entry without a heading, even a single one. Identifiers cited in a line do not make it one.
    lines.some((line) => listLine.test(line.replace(/\[(?!\d{1,4}\])[^\]]*\]/gu, '')))
  );
}

/** The words around each bracketed number that may be a citation and is not rewritten as one. */
function uncertainNumbers(document: Manuscript) {
  const listed = document.bibliographyParagraphs.length
    ? new Set(document.entries.flatMap((entry) => entry.label || []))
    : null;
  if (!listed && !unreadList(document)) return [];
  const found = document.scan.paragraphs.flatMap((paragraph, index) =>
    document.bibliographyParagraphs.includes(index)
      ? []
      : [...paragraph.text.matchAll(/\[([^\[\]\r\n]{1,400})\]/gu)].flatMap((match) => {
          const at = { start: match.index, end: match.index + match[0].length };
          const kind = listed
            ? bracketedNumber(paragraph.text, at.start, at.end, listed)
            : couldCite(match[1]!.trim())
              ? 'uncertain'
              : 'other';
          const certain =
            kind === 'other' ||
            // Code, links and the like are not citations, here as when they are detected.
            paragraph.protected.some((range) => range.reason.startsWith('markdown_') && intersects(range, at)) ||
            (kind === 'citation' &&
              document.markers.some(
                (marker) => marker.paragraph === index && at.start >= marker.start && at.start < marker.end
              ));
          if (certain) return [];
          // The words before the number, and the one after it, which may be its unit.
          const before = paragraph.text.slice(Math.max(0, at.start - 30), at.start);
          const words =
            (at.start > 30 ? before.replace(/^\S*\s+/u, '') : before) +
            match[0] +
            /^\s*\S{0,12}/u.exec(paragraph.text.slice(at.end))![0];
          return [clean(words).replace(/\s+/gu, ' ').trim()];
        })
  );
  return [...new Set(found)];
}

export function planExport(
  document: Manuscript,
  rules: Rules,
  rows: PlanRow[],
  fromManuscriptOnly: (versionId: string) => boolean
) {
  const byMarker = new Map<number, PlanRow[]>();
  for (const row of rows) byMarker.set(row.marker, [...(byMarker.get(row.marker) ?? []), row]);
  const settled = (index: number) => {
    const marker = document.markers[index]!;
    const items = byMarker.get(index) ?? [];
    return (
      marker.kind !== 'field' &&
      !marker.protected.length &&
      items.length > 0 &&
      items.every((row) => row.version && !row.blocked)
    );
  };

  const existing =
    document.entries.length > 0 ||
    document.markers.some((marker) => marker.kind === 'numbered' || marker.kind === 'author_year');
  const reasons = new Set<string>();
  if (existing) {
    if (
      document.markers.some(
        (marker, index) => (marker.kind === 'numbered' || marker.kind === 'author_year') && !settled(index)
      )
    )
      reasons.add('unresolved_existing_citation');
    for (const code of document.diagnostics) if (listBlockers.has(code)) reasons.add(code);
    if (document.markers.some(citationField)) reasons.add('citation_field');
  } else if (document.markers.some(citationField)) reasons.add('citation_field');
  // A number that may be a citation must neither keep its old target nor get a new one by chance.
  const doubtful = uncertainNumbers(document);
  for (const words of doubtful.slice(0, 3)) reasons.add('uncertain_number: "' + words + '"');
  if (doubtful.length > 3) reasons.add('uncertain_number: ' + (doubtful.length - 3) + ' more');

  const order = document.markers.map((_, index) => index);
  if (rules.order === 'body_then_captions') {
    const caption = (index: number) =>
      document.scan.paragraphs[document.markers[index]!.paragraph]!.kind === 'caption' ? 1 : 0;
    order.sort((a, b) => caption(a) - caption(b) || a - b);
  }
  const listed = new Map<string, Version>();
  const exchange = new Map<string, Version>();
  for (const index of order)
    for (const row of byMarker.get(index) ?? []) {
      if (!row.version || row.blocked) continue;
      exchange.set(row.version.id, row.version);
      if (settled(index) && dispositionFor(row.version.bib, rules) === 'list')
        listed.set(row.version.id, row.version);
    }
  const versions = [...listed.values()];
  if (rules.citation === 'author_year') versions.sort((a, b) => alphabetical(a.bib, b.bib));
  const numbers = new Map(versions.map((version, i) => [version.id, i + 1]));
  const labels = new Map<string, string>();
  if (rules.citation === 'author_year') {
    const groups = new Map<string, Version[]>();
    for (const version of versions) {
      const label = authorYear(version.bib);
      groups.set(label, [...(groups.get(label) ?? []), version]);
    }
    for (const [label, group] of groups)
      for (const [i, version] of group.entries())
        labels.set(version.id, group.length === 1 ? label : label + String.fromCharCode(97 + i));
  }

  const unresolved: { marker: number; original: string; c: number[]; reason: string }[] = [];
  const edits: Edit[] = [];
  for (const [index, marker] of document.markers.entries()) {
    const items = byMarker.get(index) ?? [];
    if (!settled(index)) {
      if (items.length)
        unresolved.push({
          marker: index,
          original: marker.original,
          c: items.map((row) => row.c),
          reason: marker.protected.length ? 'protected_location' : (items.find((row) => row.blocked)?.blocked ?? 'reference_unresolved'),
        });
      continue;
    }
    const selected = [...new Set(items.map((row) => row.version!.id))];
    const ranks = selected.flatMap((id) => numbers.get(id) ?? []);
    const inline = selected
      .filter((id) => !numbers.has(id))
      .map((id) => bibliographyEntry(items.find((row) => row.version!.id === id)!.version!.bib, rules));
    let text = ranks.length
      ? rules.citation === 'author_year'
        ? '(' + selected.flatMap((id) => labels.get(id) ?? []).join('; ') + ')'
        : numericLabel(ranks, rules)
      : '';
    if (inline.length) text = [text, '(' + inline.join('; ') + ')'].filter(Boolean).join(' ');
    text = clean(text);
    if (text && text !== marker.original)
      edits.push({
        paragraph: marker.paragraph,
        start: marker.start,
        end: marker.end,
        original: marker.original,
        text,
        fingerprint: marker.fingerprint,
      });
  }

  // Entries the manuscript only has as free text are kept word for word.
  const entryOf = (row: PlanRow) =>
    document.entries.find(
      (entry) =>
        row.ref &&
        (row.ref.value === 'bibliography ' + entry.label ||
          entry.bib.identifiers.some((ref) => ref.type === row.ref!.type && ref.value === row.ref!.value))
    );
  const written = new Map<string, string>();
  const used = new Set<number>();
  for (const row of rows) {
    const entry = entryOf(row);
    if (!entry) continue;
    used.add(document.entries.indexOf(entry));
    if (row.version && fromManuscriptOnly(row.version.id)) written.set(row.version.id, entry.text);
  }
  const prefix = (number: number) => (rules.citation === 'author_year' ? '' : '[' + number + '] ');
  const bibliography = versions.map((version, index) => {
    const kept = written.get(version.id);
    if (kept) return prefix(index + 1) + kept;
    const label = labels.get(version.id);
    const year = version.bib.year;
    const output =
      label && year && /[a-z]$/u.test(label) && label !== authorYear(version.bib)
        ? { ...version.bib, year: year + label.at(-1) }
        : version.bib;
    return bibliographyEntry(output, rules, rules.citation === 'author_year' ? undefined : index + 1);
  });
  const uncited = document.entries.filter((_, i) => !used.has(i));
  // A numbered entry nothing recognised cites may be cited another way, such as a superscript.
  // Moving its number would point that citation at another paper.
  if (
    uncited.some(
      (entry, i) =>
        /^\d+$/u.test(entry.label) &&
        (rules.citation === 'author_year' || Number(entry.label) !== versions.length + i + 1)
    )
  )
    reasons.add('uncited_numbered_entry');
  for (const entry of uncited) bibliography.push(prefix(bibliography.length + 1) + entry.text);

  const rewrite = !reasons.size && (edits.length > 0 || bibliography.length > 0);
  const plan: EditPlan = {
    hash: document.scan.hash,
    edits: rewrite ? edits : [],
    // An empty list must never blank the reference list that is already there.
    bibliography: rewrite && versions.length ? bibliography : [],
    bibliographyParagraphs: rewrite && versions.length ? document.bibliographyParagraphs : [],
  };
  return {
    plan,
    rewrite: rewrite && (plan.edits.length > 0 || plan.bibliography.length > 0),
    kept: [...reasons],
    versions,
    exchange: [...exchange.values()],
    unresolved,
    uncited: uncited.map((entry) => entry.label),
  };
}
