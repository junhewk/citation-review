import { compact, key, sha } from '../core/common.js';
import { explicitReference, reference, type Bib, type Reference } from '../providers/catalog.js';
import { editFingerprint, intersects, type DocumentScan, type Range } from '../documents/types.js';

export type Marker = Range & {
  paragraph: number;
  original: string;
  protected: string[];
  claims: string[];
  context: string;
  fingerprint: string;
  references: Reference[];
  kind: 'marker' | 'numbered' | 'author_year' | 'field';
};
export type ExistingEntry = { label: string; text: string; paragraph: number; bib: Bib };
export type Manuscript = {
  scan: DocumentScan;
  markers: Marker[];
  entries: ExistingEntry[];
  bibliographyParagraphs: number[];
  diagnostics: string[];
};
const bibliographyHeading =
  /^(?:#{1,6}\s+)?(?:references|bibliography|literature cited|참고\s*문헌|인용\s*문헌)\s*:?\s*$/iu;
const numericHead = /^\s*(?:\[(\d{1,4})\]|(\d{1,4})[.)])\s+/u;
const nextSection =
  /^(?:#{1,6}\s+)?(?:appendix|supplement(?:ary)?|acknowledg(?:e)?ments?|figures?|tables?|figure legends?|figure captions?|부록|보충 자료|감사의 글|그림 설명|표 설명)(?:[\s.:(]|$)/iu;
const detectableId = /\b(?:doi\s*:|doi\.org\/|pmid\s*:?\s*\d)|\b10\.\d{4,9}\//iu;
const authorEntry = /^[\p{L}][\p{L}'’ -]{1,45},\s*(?:[A-Z]\b|[\p{L}]+,)/u;
const explicitBrackets = /\[(?:PMID|DOI|ISBN|PMCID)\s*:?\s+[^\]]+\]/giu;
const citationLabel = /^(?:\d{1,4})(?:\s*[-–]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[-–]\s*\d{1,4})?)*$/u;
const yearToken = /\b((?:18|19|20)\d{2}[a-z]?)\b/iu;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' });

function listEntry(text: string, paragraph: number) {
  const head = text.match(numericHead);
  const content = text.slice(head?.[0].length ?? 0).trim();
  const doi = content.match(/(?:https?:\/\/(?:dx\.)?doi\.org\/|\bDOI\s*:?\s*)(10\.\d{4,9}\/[^\s<>\]]+)/iu);
  const pmid = content.match(/\bPMID\s*:?\s*(\d{1,10})\b/iu);
  const year = content.match(yearToken);
  const identifiers = [
    doi ? reference('doi', doi[1]) : null,
    pmid ? reference('pmid', pmid[1]) : null,
  ].filter((item): item is Reference => !!item);
  const authorPattern = content.match(
    /^([\p{L}][^.]{0,200}?)(?:\s*\(?((?:18|19|20)\d{2}[a-z]?)\)?[.,]|\.\s+)/iu
  );
  const titlePart = content.slice(authorPattern?.[0].length ?? 0).trim();
  const quotedTitle = content.match(/["“]([^"”]+)["”]/u)?.[1];
  const title =
    quotedTitle ||
    titlePart
      .replace(/^(?:18|19|20)\d{2}[a-z]?\s*[.)]\s*/iu, '')
      .split(/\.\s+(?=[\p{L}\d])/u)[0]
      .replace(/\.$/u, '') ||
    content;
  const author = authorPattern?.[1] || content.split(/[,(]/u)[0];
  const label =
    head?.[1] ??
    head?.[2] ??
    (year
      ? key(author.split(/\s*,|\s+and\s+|\s*&\s*|\s+et al/iu)[0].replace(/\s+[A-Z]{1,4}$/u, '')) +
        ' ' +
        year[1].toLowerCase()
      : '');
  return {
    label,
    text: content,
    paragraph,
    bib: {
      title,
      kind: 'article',
      year: year?.[1].slice(0, 4),
      authors: author ? [author] : [],
      identifiers,
    },
  } satisfies ExistingEntry;
}

function nearby(text: string, end: number, start: number) {
  const before = text.slice(0, start).trimEnd();
  const after = text.slice(end).trimStart();
  const sentences = [...segmenter.segment(before)].map((item) => item.segment.trim()).filter(Boolean);
  let latest = sentences.at(-1) ?? '';
  if (!latest || /^(?:[,.;:]|\[[^\]]+\])+$/u.test(latest)) latest = sentences.at(-2) ?? latest;
  if (!latest && after) latest = [...segmenter.segment(after)][0]?.segment.trim() ?? '';
  latest = latest
    .replace(explicitBrackets, ' ')
    .replace(/^\s*[,.;:]\s*/u, '')
    .trim();
  // A coordinating conjunction can join subjects within a single proposition.
  const clauses = latest.split(/\s*;\s*|\s+(?:그리고|반면|whereas)\s+/iu).map(compact);
  const claims =
    clauses.length > 1 && clauses.every((value) => value.split(/\s+/u).length >= 3)
      ? clauses
      : [compact(latest)].filter(Boolean);
  return {
    claims: claims.length ? claims : [compact(latest) || '(claim unavailable)'],
    context: compact((sentences.at(-2) ?? '').slice(-220) + ' ' + after.slice(0, 220)),
  };
}

function numeric(value: string) {
  if (!citationLabel.test(value.trim())) return [];
  const numbers: number[] = [];
  for (const part of value.split(/[,;]/u)) {
    const [left, right] = part
      .trim()
      .split(/\s*[-–]\s*/u)
      .map(Number);
    if (left === 0 || (right !== undefined && (right < left || right - left > 50))) return [];
    for (let count = left; count <= (right ?? left); count++) numbers.push(count);
  }
  return [...new Set(numbers)].map(String);
}

function statistical(text: string, start: number, end: number) {
  const prefix = text.slice(Math.max(0, start - 45), start);
  const suffix = text.slice(end, end + 25);
  return (
    /(?:\bCI\b|\bIQR\b|\bSD\b|\brange\b|\bTable\b|\bFig(?:ure)?\.?|\bEquation\b|신뢰\s*구간|범위|그림|표)\s*[:=]?\s*$/iu.test(
      prefix
    ) || /^(?:\s*%|\s+(?:mg|mm|cm|kg|years?|points?)\b)/iu.test(suffix)
  );
}

function authors(value: string) {
  const parts = value.split(';').map((part) => part.trim());
  if (parts.some((part) => !part || !yearToken.test(part))) return [];
  return parts
    .map((part) => {
      const match = part.match(yearToken)!;
      const name = part
        .slice(0, match.index)
        .trim()
        .replace(/[,\s]+$/u, '')
        .split(/\s+et\s+al\.?|\s+(?:and|&)\s+|,/iu)[0];
      return key(name) + ' ' + match[1].toLowerCase();
    })
    .filter((item) => /^\p{L}/u.test(item));
}

export function analyze(scan: DocumentScan, noteExists: (text: string) => boolean): Manuscript {
  const entries: ExistingEntry[] = [];
  const markers: Marker[] = [];
  const diagnostics = new Set<string>();
  const bibliographyParagraphs: number[] = [];
  const heading = scan.paragraphs.findIndex(
    (paragraph) => paragraph.kind === 'body' && bibliographyHeading.test(paragraph.text.trim())
  );
  let bibliographyEnd = heading;
  if (heading >= 0) {
    bibliographyParagraphs.push(heading);
    for (let index = heading + 1; index < scan.paragraphs.length; index++) {
      const paragraph = scan.paragraphs[index];
      if (paragraph.kind !== 'body') break;
      const text = paragraph.text.trim();
      if (/^\s*#{1,6}\s/u.test(text) || nextSection.test(text)) break;
      if (!text) continue;
      const looksLikeEntry =
        numericHead.test(text) ||
        (detectableId.test(text) && text.length < 2500) ||
        (yearToken.test(text) && authorEntry.test(text));
      if (!looksLikeEntry) {
        if (!entries.length || yearToken.test(text) || /^[\p{L}]+,\s*[A-Z]\b/u.test(text))
          diagnostics.add('bibliography_region_ambiguous');
        break;
      }
      bibliographyEnd = index;
      bibliographyParagraphs.push(index);
      let count = 0;
      const lines = paragraph.text.split(/\n(?=\s*(?:\[\d+\]|\d+[.)])\s+)/u);
      for (const line of lines)
        if (line.trim()) {
          entries.push(listEntry(line, index));
          count++;
        }
      if (count > 1 && scan.outputFormat !== 'md') diagnostics.add('bibliography_multiline_paragraph');
    }
  }
  const labels = new Map<string, ExistingEntry[]>();
  for (const entry of entries) {
    if (!entry.label) {
      diagnostics.add('bibliography_entry_ambiguous');
      continue;
    }
    labels.set(entry.label, [...(labels.get(entry.label) ?? []), entry]);
  }
  if ([...labels.values()].some((items) => items.length > 1)) diagnostics.add('duplicate_bibliography_label');
  const identified = new Set<string>();
  const used = new Set<string>();
  for (const entry of entries) {
    const signature =
      entry.bib.identifiers
        .map((ref) => ref.type + ':' + ref.value)
        .sort()
        .join('|') || key(entry.bib.title);
    if (identified.has(signature)) diagnostics.add('duplicate_bibliography_record');
    identified.add(signature);
  }
  for (const [index, paragraph] of scan.paragraphs.entries()) {
    if (heading >= 0 && index >= heading && index <= bibliographyEnd) continue;
    const text = paragraph.text;
    const add = (original: string, start: number, references: Reference[], kind: Marker['kind']) => {
      if (!references.length && kind !== 'field') return;
      const end = start + original.length;
      const protectedReasons = paragraph.protected
        .filter((span) => intersects(span, { start, end }))
        .map((span) => span.reason);
      if (protectedReasons.some((reason) => reason.startsWith('markdown_'))) return;
      const scope = nearby(text, end, start);
      markers.push({
        paragraph: index,
        start,
        end,
        original,
        references,
        kind,
        ...scope,
        protected: [...new Set(protectedReasons)],
        fingerprint: editFingerprint(paragraph, start, end),
      });
    };
    const labelRefs = (values: string[]) =>
      values.map((label) => {
        used.add(label);
        const options = labels.get(label);
        if (options?.length === 1)
          return options[0].bib.identifiers[0] ?? { type: 'local' as const, value: 'bibliography ' + label };
        diagnostics.add(
          options?.length ? 'ambiguous_bibliography_link' : 'body_citation_missing_from_bibliography'
        );
        return { type: 'local' as const, value: 'unresolved bibliography ' + label };
      });
    for (const match of text.matchAll(/\[([^\[\]\r\n]{1,400})\]|\(([^()\r\n]{4,400})\)/gu)) {
      const content = (match[1] ?? match[2]).trim();
      const start = match.index;
      const end = start + match[0].length;
      if (match[1]) {
        const wholeNote = noteExists(content) ? reference('note', content) : null;
        const whole =
          wholeNote || (!/[;,]\s*(?:PMID|DOI)\b/iu.test(content) ? explicitReference(content) : null);
        const split = content.split(/\s*[;|,]\s*/u);
        const parts = split.map(
          (item) => explicitReference(item) ?? (noteExists(item) ? reference('note', item) : null)
        );
        if (whole) {
          add(match[0], start, [whole], 'marker');
          continue;
        }
        if (split.length > 1 && parts.every(Boolean)) {
          add(match[0], start, parts as Reference[], 'marker');
          continue;
        }
        if (parts.some(Boolean) || /^(?:PMID|DOI|ISBN)\b/iu.test(content)) {
          diagnostics.add('unresolved_marker_component');
          add(
            match[0],
            start,
            parts.map((item, i) => item ?? { type: 'local', value: 'unresolved marker ' + sha(split[i]) }),
            'marker'
          );
          continue;
        }
        const numbers = heading >= 0 ? numeric(content) : [];
        if (numbers.length && !statistical(text, start, end)) {
          add(match[0], start, labelRefs(numbers), 'numbered');
          continue;
        }
      }
      const names = heading >= 0 ? authors(content) : [];
      if (names.length && names.some((name) => labels.has(name)))
        add(match[0], start, labelRefs(names), 'author_year');
    }
    for (const protectedRange of paragraph.protected) {
      if (
        !/field|fldSimple/u.test(protectedRange.reason) ||
        protectedRange.end <= protectedRange.start ||
        markers.some((marker) => marker.paragraph === index && intersects(marker, protectedRange))
      )
        continue;
      add(text.slice(protectedRange.start, protectedRange.end), protectedRange.start, [], 'field');
      diagnostics.add('existing_citation_field');
    }
  }
  if ([...labels.keys()].some((label) => !used.has(label)))
    diagnostics.add('bibliography_entries_without_body_citations');
  return {
    scan,
    markers: markers.sort((a, b) => a.paragraph - b.paragraph || a.start - b.start),
    entries,
    bibliographyParagraphs,
    diagnostics: [...diagnostics],
  };
}
