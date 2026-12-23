import { ensure } from '../core/common.js';
import { expectedParagraph, type Edit, type EditPlan, type Paragraph, type ProtectedRange } from './types.js';
import { bytes, utf8 } from './xml.js';

type MarkdownParagraph = Paragraph & { offset: number };
const OPEN = '<!-- citation-review:references -->';
const CLOSE = '<!-- /citation-review:references -->';
// Manuscripts exported before the rename carry the earlier marker.
const OPENS = [OPEN, '<!-- med-ref:references -->'];
const CLOSES = [CLOSE, '<!-- /med-ref:references -->'];

function inline(text: string): ProtectedRange[] {
  const ranges: ProtectedRange[] = [];
  const add = (start: number, end: number, reason: string) => ranges.push({ start, end, reason });
  for (const match of text.matchAll(
    /\\[\[\]()$`]|<(?!!--)[^>\n]+>|<!--[\s\S]*?-->|\\\([^\n]*?\\\)|\\\[[\s\S]*?\\\]|\${1,2}[^\n$]+\${1,2}/gu
  )) {
    add(match.index, match.index + match[0].length, 'markdown_inline');
  }
  for (let index = 0; index < text.length; ) {
    if (text[index] === '`' && text[index - 1] !== '\\') {
      const length = text.slice(index).match(/^`+/u)![0].length;
      const closes = new RegExp('(?<!`)`{' + length + '}(?!`)', 'gu');
      closes.lastIndex = index + length;
      const end = closes.exec(text);
      if (end) {
        add(index, end.index + length, 'markdown_code');
        index = end.index + length;
        continue;
      }
      index += length;
      continue;
    }
    if (text[index] === '[' && text[index - 1] !== '\\') {
      const label = text.slice(index).match(/^\[(?:[^\[\]\n]|\[[^\[\]\n]*\])*\]\(/u);
      if (label) {
        let nesting = 1;
        let end = index + label[0].length;
        while (end < text.length && nesting) {
          if (text[end] === '\\') end++;
          else if (text[end] === '(') nesting++;
          else if (text[end] === ')') nesting--;
          end++;
        }
        if (!nesting) {
          add(index, end, 'markdown_link');
          index = end;
          continue;
        }
      }
    }
    index++;
  }
  return ranges;
}

function scan(data: Uint8Array) {
  const source = utf8(data);
  const paragraphs: MarkdownParagraph[] = [];
  const regionMarkers: { type: 'open' | 'close'; start: number; end: number }[] = [];
  const refs = new Set<string>();
  let fence: string | undefined;
  let math = false;
  let current: MarkdownParagraph | undefined;
  function push() {
    if (!current) return;
    current.protected = inline(current.text);
    paragraphs.push(current);
    current = undefined;
  }
  for (const match of source.matchAll(/[^\n]*(?:\n|$)/gu)) {
    if (!match[0]) continue;
    const line = match[0].replace(/\r?\n$/u, '');
    const trimmed = line.replace(/^\uFEFF/u, '');
    const marker = trimmed.match(/^ {0,3}(`{3,}|~{3,})/u)?.[1];
    if (
      marker &&
      (!fence || (marker[0] === fence[0] && marker.length >= fence.length && trimmed.trim() === marker))
    ) {
      push();
      fence = fence ? undefined : marker;
      continue;
    }
    if (fence) continue;
    if (/^\s*\$\$\s*$/u.test(line)) {
      push();
      math = !math;
      continue;
    }
    if (math || /^(?: {4}|\t)\S/u.test(line)) {
      push();
      continue;
    }
    const ref = line.match(/^ {0,3}\[([^\]]+)\]:\s+\S/u);
    if (ref) {
      push();
      refs.add(ref[1].toLowerCase());
      continue;
    }
    if (OPENS.includes(trimmed.trim()) || CLOSES.includes(trimmed.trim())) {
      push();
      regionMarkers.push({
        type: OPENS.includes(trimmed.trim()) ? 'open' : 'close',
        start: match.index,
        end: match.index + match[0].length,
      });
      continue;
    }
    if (!trimmed.trim()) {
      push();
      continue;
    }
    const offset = match.index + (line.startsWith('\uFEFF') ? 1 : 0);
    const table = /^\s*\|/u.test(trimmed);
    const separate = table || /^(?:\s*#{1,6}\s| {0,3}(?:[-*+]|\d+\.)\s)/u.test(trimmed);
    if (separate) push();
    if (current) current.text += source.slice(current.offset + current.text.length, offset) + trimmed;
    else
      current = {
        part: 'markdown',
        location: String(paragraphs.length),
        offset,
        kind: table ? 'table' : 'body',
        text: trimmed,
        protected: [],
      };
    if (separate) push();
  }
  push();
  for (const paragraph of paragraphs) {
    for (const match of paragraph.text.matchAll(/!?\[([^\]\n]+)\](?:\[([^\]\n]*)\])?/gu)) {
      if (refs.has((match[2] || match[1]).toLowerCase())) {
        paragraph.protected.push({
          start: match.index,
          end: match.index + match[0].length,
          reason: 'markdown_reference_link',
        });
      }
    }
  }
  return { source, paragraphs, regionMarkers };
}
export function scanMarkdown(data: Uint8Array): Paragraph[] {
  return scan(data).paragraphs.map(({ offset, ...paragraph }) => paragraph);
}

export function applyMarkdown(data: Uint8Array, plan: EditPlan, edits: Edit[]) {
  const base = scan(data);
  const newline = base.source.includes('\r\n') ? '\r\n' : '\n';
  const patches = edits.map((item) => {
    const offset = base.paragraphs[item.paragraph].offset;
    return { start: offset + item.start, end: offset + item.end, text: item.text };
  });
  if (plan.bibliography.length || plan.bibliographyParagraphs.length) {
    // Only the entries themselves are replaced, with their line ends. Code, comments and
    // anything else between them stays byte for byte.
    const entries = plan.bibliographyParagraphs.slice(1).map((index) => {
      const { offset, text } = base.paragraphs[index];
      const end = base.source.indexOf('\n', offset + text.length);
      return { start: offset, end: end < 0 ? base.source.length : end + 1 };
    });
    const blocks = plan.bibliography.map((line) => line + newline).join('');
    const replace = (spans: { start: number; end: number }[], text: string) =>
      spans.forEach((span, i) => patches.push({ ...span, text: i ? '' : text }));
    if (base.regionMarkers.length) {
      const [open, close] = base.regionMarkers;
      ensure(
        base.regionMarkers.length === 2 &&
          open.type === 'open' &&
          close.type === 'close' &&
          close.start >= open.end,
        'invalid_bibliography_region',
        'Use a single complete citation-review bibliography region.'
      );
      const inside = entries.filter((span) => span.start >= open.end && span.end <= close.start);
      let others = '';
      let from = open.end;
      for (const span of inside) {
        others += base.source.slice(from, span.start);
        from = span.end;
      }
      others += base.source.slice(from, close.start);
      if (!others.trim()) patches.push({ start: open.end, end: close.start, text: blocks });
      else {
        ensure(
          inside.length,
          'invalid_bibliography_region',
          'The reference region holds text that is not a recognised entry, so it was left as written.'
        );
        replace(inside, blocks);
      }
      for (const span of entries.filter((item) => !inside.includes(item))) patches.push({ ...span, text: '' });
    } else if (entries.length) replace(entries, OPEN + newline + blocks + CLOSE + newline);
    else if (plan.bibliographyParagraphs.length) {
      const head = base.paragraphs[plan.bibliographyParagraphs[0]];
      const end = head.offset + head.text.length;
      patches.push({ start: end, end, text: newline + newline + OPEN + newline + blocks + CLOSE });
    } else {
      const separator =
        !base.source || base.source.endsWith(newline + newline)
          ? ''
          : base.source.endsWith(newline)
            ? newline
            : newline + newline;
      patches.push({
        start: base.source.length,
        end: base.source.length,
        text: separator + '## References' + newline + newline + OPEN + newline + blocks + CLOSE + newline,
      });
    }
  }
  let result = base.source;
  let boundary = result.length;
  for (const patch of patches.sort((a, b) => b.start - a.start || b.end - a.end)) {
    ensure(
      patch.end <= boundary,
      'overlapping_document_edits',
      'Rescan the manuscript and use a separate reference section.'
    );
    result = result.slice(0, patch.start) + patch.text + result.slice(patch.end);
    boundary = patch.start;
  }
  const output = scan(bytes(result));
  const referenceSet = new Set(plan.bibliographyParagraphs.slice(1));
  const expected = base.paragraphs
    .filter((_, i) => !referenceSet.has(i))
    .map((paragraph) =>
      expectedParagraph(
        paragraph,
        edits.filter((item) => base.paragraphs[item.paragraph] === paragraph)
      )
    );
  let next = 0;
  for (const paragraph of output.paragraphs) if (paragraph.text === expected[next]) next++;
  ensure(
    next === expected.length,
    'markdown_validation_failed',
    'The rewritten copy changed more than the citations and reference list, so it was discarded.'
  );
  for (const item of plan.bibliography)
    ensure(result.includes(item), 'markdown_bibliography_validation_failed', 'Rebuild the bibliography.');
  return {
    data: bytes(result),
    validation: { paragraphs: output.paragraphs.length, preserved_ranges: expected.length },
  };
}
