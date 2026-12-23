import { key, sha } from '../core/common.js';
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
  /** Per claim: the whole sentence and its surroundings with every citation marker removed. */
  basis: Basis[];
};
export type Basis = {
  claim: string;
  context: string;
  /** The words this citation is attached to, when it does not end its sentence alone. */
  part?: string;
  /** The neighbouring paragraphs. A change there reopens the claim. */
  around?: string;
  /** The whole sentence, when the claim is one of its clauses. */
  sentence?: string;
  /** Neighbouring statements that limit the claim, shown with it. */
  before?: string;
  after?: string;
  /** Where the claim sits in the paragraph, markers included. Not compared between revisions. */
  start?: number;
  end?: number;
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
export const citationLabel = /^(?:\d{1,4})(?:\s*[-–]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[-–]\s*\d{1,4})?)*$/u;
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

// Case and symbols matter: "5 mg" and "5 Mg" are different claims.
const exact = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').trim();
// A first sentence that points back ("This effect", "이러한") also depends on the paragraph above.
export const pointsBack =
  /^(?:this|these|those|such|they|them|it|its|their|the same|however|similarly|in contrast|also|이(?=\s|러|들|는|와|에)|그(?=\s|러|들|는|와|에)|해당|상기|위의|앞서|또한|반면|한편|특히|즉|따라서)/iu;
const sentenceEnd = /[.!?。]["”’)\]]*$/u;
// A statement that narrows who or when a claim speaks of, or takes some of it back.
const limiting =
  /^(?:however|but|yet|only|except|although|nevertheless|다만|단,|그러나|하지만|반면)|\b(?:only|except|excluding|limited to|restricted to|patients?|participants?|subjects?|adults?|child(?:ren)?|adolescents?|infants?|elderly|older|pregnant|women|men|males?|females?|rats?|mice|animals?|in vitro)\b|환자|대상|참여자|참가자|성인|소아|아동|청소년|영유아|노인|고령|임산부|여성|남성|동물|시험관|만 *해당|에서만|에만|제외|한정|국한/iu;
const limitsNext = (statement: string) =>
  limiting.test(statement) || (pointsBack.test(statement) && /\b(?:not|no|never)\b|않|아니|못|없/iu.test(statement));
const words = /[\p{L}\p{N}]/u;

/** A paragraph without its markers, and the way back from a position in that text. */
function strip(text: string, group: Marker[]) {
  let stripped = '';
  let from = 0;
  // Kept pieces as [position in the stripped text, position in the paragraph, length].
  const pieces: [number, number, number][] = [];
  const keep = (to: number, trim: boolean) => {
    const piece = trim ? text.slice(from, to).replace(/[ \t]+$/u, '') : text.slice(from, to);
    pieces.push([stripped.length, from, piece.length]);
    stripped += piece;
  };
  const positions = group.map((marker) => {
    // "small [1]." reads as "small.", not "small .".
    keep(marker.start, /^[.,;:!?。]/u.test(text.slice(marker.end)));
    from = marker.end;
    return stripped.length;
  });
  keep(text.length, false);
  const startOf = (at: number) => {
    const [kept, raw] = pieces.find(([kept, , length]) => at < kept + length) ?? pieces.at(-1)!;
    return raw + at - kept;
  };
  const endOf = (at: number) => {
    const [kept, raw] = pieces.findLast(([kept, , length]) => length > 0 && kept < at) ?? pieces[0]!;
    return raw + at - kept;
  };
  return { stripped, positions, startOf, endOf };
}

/** The sentence around a marker. A marker after the period belongs to the sentence before. */
function sentenceAt(text: string, at: number) {
  const all = [...segmenter.segment(text)];
  let index = Math.max(0, all.findLastIndex((item) => item.index < at));
  while (index > 0 && !words.test(all[index]!.segment)) index--;
  const found = all[index];
  const raw = found?.segment ?? '';
  const lead = /^[\s,.;:]*/u.exec(raw)![0].length;
  const body = raw.slice(lead).trimEnd();
  const from = (found?.index ?? 0) + lead;
  return { body, from, to: from + body.length, before: all[index - 1]?.segment.trim() ?? '' };
}

/**
 * Claims from text with the markers taken out, whatever their style, so revisions compare.
 * The claim is the whole sentence. `part` says which of its words a citation is attached to.
 */
function bases(markers: Marker[], paragraphs: DocumentScan['paragraphs'], listed: (index: number) => boolean) {
  const byParagraph = new Map<number, Marker[]>();
  for (const marker of markers)
    byParagraph.set(marker.paragraph, [...(byParagraph.get(marker.paragraph) ?? []), marker]);
  const plain = (index: number) =>
    strip(paragraphs[index]!.text, byParagraph.get(index) ?? []).stripped.replace(explicitBrackets, ' ');
  const near = (index: number, from: number, step: number) => {
    for (let at = from + step; at >= 0 && at < paragraphs.length; at += step)
      if (!listed(at) && paragraphs[at]!.kind === paragraphs[index]!.kind && paragraphs[at]!.text.trim()) return at;
    return undefined;
  };
  const sentences = (text: string) => [...segmenter.segment(text)].map((item) => item.segment.trim()).filter(Boolean);
  const opening = (index: number) => {
    const after = near(index, index, 1);
    return after === undefined ? '' : (sentences(plain(after))[0] ?? '');
  };
  // The paragraphs next to this one: those before it back to the last full sentence (headings
  // on the way included), and the start of the one after it when that limits or points back.
  const around = (index: number) => {
    const found: string[] = [];
    for (let at = near(index, index, -1), count = 0; at !== undefined && count < 3; at = near(index, at, -1), count++) {
      const text = plain(at).trim();
      found.unshift(text);
      if (sentenceEnd.test(text)) break;
    }
    const next = opening(index);
    if (pointsBack.test(next) || limiting.test(next)) found.push(next);
    return exact(found.join(' '));
  };
  for (const [index, group] of byParagraph) {
    const { stripped, positions, startOf, endOf } = strip(paragraphs[index]!.text, group);
    const surroundings = around(index);
    const above = paragraphs
      .slice(0, index)
      .map((paragraph) => paragraph.text.trim())
      .findLast(Boolean);
    for (const [i, marker] of group.entries()) {
      const at = positions[i]!;
      const { body, from, to, before } = sentenceAt(stripped, at);
      const earlier = positions.slice(0, i).filter((position) => position >= from && position < at);
      const alone = !earlier.length && !words.test(stripped.slice(at, to));
      // A coordinating conjunction can join subjects within a single proposition.
      const clauses = body.split(/\s*;\s*|\s+(?:그리고|반면|whereas)\s+/iu);
      const claims =
        alone && clauses.length > 1 && clauses.every((value) => value.trim().split(/\s+/u).length >= 3)
          ? clauses
          : [body];
      const part = alone
        ? ''
        : exact(stripped.slice(Math.max(from, earlier.at(-1) ?? from), at).replace(/^[\s,.;:]+/u, ''));
      const carried =
        !before && pointsBack.test(body) && above ? ([...segmenter.segment(above)].at(-1)?.segment ?? '') : '';
      const context = exact(
        (before || carried.replace(explicitBrackets, ' ')).slice(-220) + ' ' + stripped.slice(to).trim().slice(0, 220)
      );
      // What is shown with the claim: the statement before it, or after it, that limits it.
      const previous = before || (sentences((above ?? '').replace(explicitBrackets, ' ')).at(-1) ?? '');
      const next = sentences(stripped.slice(to))[0] ?? opening(index);
      const shownBefore = previous && (pointsBack.test(body) || limiting.test(previous)) ? previous : '';
      const shownAfter = next && limitsNext(next) ? next : '';
      let searched = from;
      marker.basis = claims.map((claim) => {
        const found = stripped.indexOf(claim.trim(), searched);
        searched = found < 0 ? searched : found + claim.trim().length;
        const placed = found >= 0 && !!claim.trim();
        return compactBasis({
          claim: exact(claim) || '(claim unavailable)',
          context,
          part: words.test(part) ? part : undefined,
          around: surroundings || undefined,
          sentence: claims.length > 1 ? exact(body) : undefined,
          before: shownBefore ? exact(shownBefore).slice(-200) : undefined,
          after: shownAfter ? exact(shownAfter).slice(0, 200) : undefined,
          start: placed ? startOf(found) : undefined,
          end: placed ? endOf(found + claim.trim().length) : undefined,
        });
      });
      marker.claims = marker.basis.map((basis) => basis.claim);
      marker.context = context;
    }
  }
}

const compactBasis = (basis: Basis) =>
  Object.fromEntries(Object.entries(basis).filter(([, value]) => value !== undefined)) as Basis;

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

// Signs that a bracketed number may be a label, a measurement or an interval. A sign never
// skips a number: it only leaves every number as written.
const labelBefore =
  /(?:\b(?:Table|Fig\.?|Figure|Eq\.?|Equation)|(?<![\p{L}\p{N}])(?:그림|표))\s*$|(?:[=≤≥±≈~×]|[\s\d][<>])\s*$/u;
const unitAfter =
  /^\s*(?:[%‰°×=≤≥±]|[<>]\s*\d|(?:-?fold|[µμmnu]?g|kg|[µμmd]?[lL]|[µμmnc]m|mmHg|kPa|IU|[µμmn]?mol|ppm|bpm|kcal|[kM]?Hz|ms|min|h|hrs?|hours?|days?|weeks?|months?|years?|points?(?!\s+(?:out|to|toward|towards|that|at|of)\b))(?![\p{Script=Latin}-])|(?:명|개월|개|점|년|주|일|시간|분|초|회|배|세|건|례)(?=$|[\s.,;:)%]|의|간|동안|이상|이하|씩|미만|초과|당|였|이|으로|을|를|은|는))/u;
const intervalBefore = /(?:\b(?:CI|IQR|SD|SE)|[Rr]anges?|[Ii]ntervals?|구간|범위)\s*[:=,(]?\s*$/u;

function measured(text: string, start: number, end: number) {
  const prefix = text.slice(Math.max(0, start - 45), start);
  if (labelBefore.test(prefix) || unitAfter.test(text.slice(end, end + 25))) return true;
  // Only two numbers make an interval, named before it or around the estimate before it.
  const pair = /^\[\s*(\d+)\s*[,–-]\s*(\d+)\s*\]$/u.exec(text.slice(start, end));
  if (!pair) return false;
  const estimate = /(?<![\p{L}\d\-–])(\d+(?:\.\d+)?)\s*\(?\s*$/u.exec(prefix)?.[1];
  return (
    intervalBefore.test(prefix) ||
    (estimate !== undefined && Number(pair[1]) <= Number(estimate) && Number(estimate) <= Number(pair[2]))
  );
}

/**
 * What a bracket is, given the labels of the reference list (null when there is no list).
 * 'other' is certainly no citation. 'uncertain' is left as written, and so is every other number.
 */
export function bracketedNumber(text: string, start: number, end: number, labels: Set<string> | null) {
  const content = text.slice(start + 1, end - 1).trim();
  // Without a list nothing is a numbered citation. Decimals, negatives and zero never are.
  if (!labels || !citationLabel.test(content) || content.split(/[,;–-]/u).some((part) => Number(part) === 0))
    return 'other';
  const numbers = numeric(content);
  if (measured(text, start, end))
    return !numbers.length || numbers.some((number) => labels.has(number)) ? 'uncertain' : 'other';
  // A number that the list lacks is still a citation, to be reported as one.
  return numbers.length ? 'citation' : 'uncertain';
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

/**
 * The identifiers listed in one bracket. Commas and bars are never part of a DOI. A semicolon
 * may be ("3.0.CO;2-2"), so it separates only where a space or another item follows.
 */
function listedItems(content: string, noteExists: (text: string) => boolean) {
  const found: string[] = [];
  for (const piece of content.split(/\s*[,|]\s*/u)) {
    const [head, ...rest] = piece.split(';');
    found.push(head!);
    for (const part of rest)
      if (/^(?:\s|(?:PMID|PMCID|DOI|ISBN)\b|10\.\d{4,9}\/|https?:\/\/|\d{5,10}\s*$)/iu.test(part) || noteExists(part.trim()))
        found.push(part);
      else found[found.length - 1] += ';' + part;
  }
  return found.map((item) => item.trim());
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
  const listed = heading >= 0 ? new Set(labels.keys()) : null;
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
      markers.push({
        paragraph: index,
        start,
        end,
        original,
        references,
        kind,
        claims: [],
        context: '',
        basis: [],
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
    // Brackets and parentheses are read apart, so "(see [1])" still shows its [1].
    for (const match of [
      ...text.matchAll(/\[([^\[\]\r\n]{1,400})\]/gu),
      ...text.matchAll(/\(([^()\r\n]{4,400})\)/gu),
    ]) {
      const content = match[1]!.trim();
      const start = match.index;
      const end = start + match[0].length;
      if (match[0].startsWith('[')) {
        const wholeNote = noteExists(content) ? reference('note', content) : null;
        const split = listedItems(content, noteExists);
        const whole = wholeNote || (split.length === 1 ? explicitReference(content) : null);
        const parts = split.map(
          (item, at) =>
            explicitReference(item) ??
            // "[PMID 111111, 222222]": the label carries over to the bare numbers after it.
            (/^\d{5,10}$/u.test(item) && split.slice(0, at).some((earlier) => /^PMID\b/iu.test(earlier))
              ? reference('pmid', item)
              : noteExists(item)
                ? reference('note', item)
                : null)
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
        if (bracketedNumber(text, start, end, listed) === 'citation') {
          add(match[0], start, labelRefs(numeric(content)), 'numbered');
          continue;
        }
      } else if (markers.some((marker) => marker.paragraph === index && intersects(marker, { start, end }))) continue;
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
  markers.sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  bases(markers, scan.paragraphs, (index) => heading >= 0 && index >= heading && index <= bibliographyEnd);
  return {
    scan,
    markers,
    entries,
    bibliographyParagraphs,
    diagnostics: [...diagnostics],
  };
}
