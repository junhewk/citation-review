import { ensure, sha } from '../core/common.js';
import { archive, attr, bytes, descendants, pack, utf8, xml, xmlEscape, type XmlNode } from './xml.js';
import { expectedParagraph, type Edit, type EditPlan, type Paragraph } from './types.js';

const WORD = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const isWord = (node: XmlNode, name?: string) =>
  WORD.has(node.uri) && (name === undefined || node.local === name);
const protectedContainers = new Set([
  'ins',
  'del',
  'moveFrom',
  'moveTo',
  'fldSimple',
  'sdt',
  'hyperlink',
  'smartTag',
]);
const protectedAnchors = new Set([
  'drawing',
  'pict',
  'object',
  'bookmarkStart',
  'bookmarkEnd',
  'commentRangeStart',
  'commentRangeEnd',
  'commentReference',
  'footnoteReference',
  'endnoteReference',
  'br',
  'tab',
  'sym',
  'instrText',
  'delText',
  'separator',
  'continuationSeparator',
]);
type Piece = { node: XmlNode; start: number; end: number };
type WordParagraph = Paragraph & { node: XmlNode; pieces: Piece[] };
type Patch = { start: number; end: number; text: string };
type WordPart = { source: string; root: XmlNode };

function protection(node: XmlNode) {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (isWord(ancestor) && protectedContainers.has(ancestor.local)) return 'word_' + ancestor.local;
  }
  return undefined;
}

function inspect(data: Uint8Array) {
  const parts = archive(data);
  ensure(
    parts['[Content_Types].xml'] && parts['word/document.xml'],
    'invalid_docx',
    'This file is not a Word DOCX package.'
  );
  ensure(
    !Object.keys(parts).some((name) => /^_xmlsignatures\//iu.test(name) || /vbaProject\.bin$/iu.test(name)),
    'protected_docx_package',
    'Signed or macro DOCX files cannot be rewritten.'
  );
  if (parts['word/settings.xml']) {
    const settings = xml(utf8(parts['word/settings.xml']));
    ensure(
      ![...descendants(settings)].some(
        (node) =>
          isWord(node, 'documentProtection') && /^(?:on|true|1)$/iu.test(attr(node, 'enforcement') ?? '')
      ),
      'protected_docx_package',
      'This DOCX is protected against editing, so it was left as it is.'
    );
  }
  const included = new Set(['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']);
  const relevant = Object.keys(parts)
    .filter((name) => included.has(name))
    .sort((a, b) => [...included].indexOf(a) - [...included].indexOf(b));
  const parsed = new Map<string, WordPart>();
  const paragraphs: WordParagraph[] = [];
  let fields = 0;
  for (const part of relevant) {
    const source = utf8(parts[part]);
    const root = xml(source);
    parsed.set(part, { source, root });
    let position = 0;
    let depth = 0;
    const nodes = [...descendants(root)].filter((node) => isWord(node, 'p'));
    for (const node of nodes) {
      const ancestorNames = new Set<string>();
      for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
        if (isWord(ancestor)) ancestorNames.add(ancestor.local);
      }
      const caption = node.children
        .find((child) => isWord(child, 'pPr'))
        ?.children.some((child) => isWord(child, 'pStyle') && /caption/iu.test(attr(child, 'val') ?? ''));
      const paragraph: WordParagraph = {
        part,
        node,
        location: String(position++),
        kind: part.includes('footnotes')
          ? 'footnote'
          : part.includes('endnotes')
            ? 'endnote'
            : ancestorNames.has('tc')
              ? 'table'
              : caption
                ? 'caption'
                : 'body',
        text: '',
        protected: [],
        pieces: [],
      };
      function visit(item: XmlNode) {
        if (isWord(item, 'p')) return;
        const offset = paragraph.text.length;
        if (isWord(item, 'fldChar')) {
          const type = attr(item, 'fldCharType');
          if (type === 'begin') {
            depth++;
            fields++;
          } else if (type === 'end') depth = Math.max(0, depth - 1);
          paragraph.protected.push({ start: offset, end: offset, reason: 'word_field' });
        } else if (isWord(item, 't')) {
          paragraph.text += item.text;
          const end = paragraph.text.length;
          const blocked = depth ? 'word_field' : protection(item);
          if (blocked) paragraph.protected.push({ start: offset, end, reason: blocked });
          if (end > offset) paragraph.pieces.push({ node: item, start: offset, end });
        } else if (isWord(item) && protectedAnchors.has(item.local)) {
          paragraph.protected.push({ start: offset, end: offset, reason: 'word_' + item.local });
          if (item.local === 'tab' || item.local === 'br') {
            paragraph.text += item.local === 'tab' ? '\t' : '\n';
            paragraph.protected.push({ start: offset, end: offset + 1, reason: 'word_control' });
          }
          return;
        }
        for (const child of item.children) visit(child);
      }
      for (const child of node.children) visit(child);
      paragraphs.push(paragraph);
    }
    if (depth) {
      for (const paragraph of paragraphs.filter((item) => item.part === part)) {
        paragraph.protected.push({ start: 0, end: paragraph.text.length, reason: 'unbalanced_word_field' });
      }
    }
  }
  const counts = {
    tables: [...parsed.values()]
      .flatMap((part) => [...descendants(part.root)])
      .filter((node) => isWord(node, 'tbl')).length,
    footnotes: [...parsed.values()]
      .flatMap((part) => [...descendants(part.root)])
      .filter((node) => isWord(node, 'footnote')).length,
    endnotes: [...parsed.values()]
      .flatMap((part) => [...descendants(part.root)])
      .filter((node) => isWord(node, 'endnote')).length,
    fields,
  };
  return { parts, parsed, paragraphs, counts };
}

export function scanDocx(data: Uint8Array): Paragraph[] {
  return inspect(data).paragraphs.map(({ pieces, node, ...paragraph }) => paragraph);
}

export function applyDocx(data: Uint8Array, plan: EditPlan, edits: Edit[]) {
  const base = inspect(data);
  const patches = new Map<string, Patch[]>();
  const nodeValues = new Map<XmlNode, { part: string; text: string }>();
  const getPatches = (part: string) => {
    if (!patches.has(part)) patches.set(part, []);
    return patches.get(part)!;
  };
  const patchText = (paragraph: WordParagraph, start: number, end: number, text: string) => {
    const selected = paragraph.pieces.filter((piece) => piece.start < end && start < piece.end);
    ensure(
      selected.length && selected[0].start <= start && selected.at(-1)!.end >= end,
      'protected_document_range',
      'A citation is split over parts that cannot be rewritten safely, so no rewritten copy was made.'
    );
    for (const [i, piece] of selected.entries()) {
      const value = nodeValues.get(piece.node)?.text ?? piece.node.text;
      const portionStart = Math.max(0, start - piece.start);
      const portionEnd = Math.min(piece.end, end) - piece.start;
      nodeValues.set(piece.node, {
        part: paragraph.part,
        text: value.slice(0, portionStart) + (i === 0 ? text : '') + value.slice(portionEnd),
      });
    }
  };

  for (const item of edits) patchText(base.paragraphs[item.paragraph], item.start, item.end, item.text);
  const main = base.parsed.get('word/document.xml')!;
  const body = [...descendants(main.root)].find((node) => isWord(node, 'body'));
  ensure(body, 'invalid_docx', 'This DOCX has no main document body.');
  const referenceSet = new Set(plan.bibliographyParagraphs);
  const existing = plan.bibliographyParagraphs.map((index) => base.paragraphs[index]);
  const heading = existing[0];
  for (const [index, paragraph] of existing.slice(1).entries()) {
    ensure(
      paragraph.kind === 'body' && paragraph.node.parent === body && paragraph.protected.length === 0,
      'protected_bibliography',
      'The reference list holds fields or sits outside the main text, so it cannot be rewritten.'
    );
    const content = plan.bibliography[index] ?? '';
    if (paragraph.text.length) patchText(paragraph, 0, paragraph.text.length, content);
    else
      ensure(
        !content,
        'protected_bibliography',
        'The reference list has empty entries, so it cannot be rewritten.'
      );
  }
  const additional = plan.bibliography.slice(Math.max(0, existing.length - 1));
  let inserted = 0;
  let insertionIndex = base.paragraphs.filter((paragraph) => paragraph.part === 'word/document.xml').length;
  if (additional.length) {
    const after = existing.at(-1);
    ensure(
      !after || after.node.parent === body,
      'protected_bibliography',
      'The reference list is inside a table or box, so it cannot be rewritten.'
    );
    const sect = body.children.find((node) => isWord(node, 'sectPr'));
    const offset = after ? after.node.end : (sect?.start ?? body.closeStart);
    if (after) insertionIndex = base.paragraphs.indexOf(after) + 1;
    const prefix = body.name.includes(':') ? body.name.split(':')[0] + ':' : '';
    const paragraph = (value: string, index: number) => {
      // Paginate only a newly appended section. Never restyle the manuscript's own heading.
      const isHeading = !heading && index === 0;
      const pagination = isHeading
        ? '<' + prefix + 'keepNext/><' + prefix + 'pageBreakBefore/>'
        : '<' + prefix + 'keepLines/>';
      const emphasis = isHeading ? '<' + prefix + 'rPr><' + prefix + 'b/></' + prefix + 'rPr>' : '';
      return (
        '<' +
        prefix +
        'p><' +
        prefix +
        'pPr>' +
        pagination +
        '</' +
        prefix +
        'pPr>' +
        '<' +
        prefix +
        'r>' +
        emphasis +
        '<' +
        prefix +
        't xml:space="preserve">' +
        xmlEscape(value) +
        '</' +
        prefix +
        't></' +
        prefix +
        'r></' +
        prefix +
        'p>'
      );
    };
    const lines = heading ? additional : ['References', ...additional];
    inserted = lines.length;
    getPatches('word/document.xml').push({ start: offset, end: offset, text: lines.map(paragraph).join('') });
  }
  for (const [node, value] of nodeValues) {
    const source = base.parsed.get(value.part)!.source;
    const opening = source.slice(node.start, node.openEnd);
    const hasWhitespace = /^\s|\s$/u.test(value.text);
    const open =
      hasWhitespace && !/\bxml:space\s*=/u.test(opening)
        ? opening.slice(0, -1) + ' xml:space="preserve">'
        : opening;
    getPatches(value.part).push({
      start: node.start,
      end: node.closeStart,
      text: open + xmlEscape(value.text),
    });
  }

  const outputParts = { ...base.parts };
  for (const [part, changes] of patches) {
    let source = base.parsed.get(part)!.source;
    let boundary = source.length;
    for (const patch of changes.sort((a, b) => b.start - a.start || b.end - a.end)) {
      ensure(patch.end <= boundary, 'overlapping_document_edits', 'Rescan the current document.');
      source = source.slice(0, patch.start) + patch.text + source.slice(patch.end);
      boundary = patch.start;
    }
    outputParts[part] = bytes(source);
  }
  const result = pack(outputParts);
  const output = inspect(result);
  ensure(
    Object.keys(output.parts).length === Object.keys(base.parts).length &&
      Object.entries(base.parts).every(
        ([name, value]) => patches.has(name) || sha(value) === sha(output.parts[name])
      ) &&
      JSON.stringify(output.counts) === JSON.stringify(base.counts),
    'docx_preservation_failed',
    'The rewritten copy would have changed more than the citations, so it was discarded.'
  );
  for (const [index, paragraph] of base.paragraphs.entries()) {
    const previousRefIndex = plan.bibliographyParagraphs.indexOf(index);
    const expected =
      referenceSet.has(index) && previousRefIndex > 0
        ? (plan.bibliography[previousRefIndex - 1] ?? '')
        : expectedParagraph(
            paragraph,
            edits.filter((item) => item.paragraph === index)
          );
    ensure(
      output.paragraphs[index + (index >= insertionIndex ? inserted : 0)]?.text === expected,
      'docx_validation_failed',
      'The rewritten copy did not read back as planned, so it was discarded.'
    );
  }
  const expectedBibliography = heading ? additional : additional.length ? ['References', ...additional] : [];
  ensure(
    output.paragraphs
      .slice(insertionIndex, insertionIndex + inserted)
      .map((item) => item.text)
      .join('\n') === expectedBibliography.join('\n'),
    'docx_bibliography_validation_failed',
    'The rewritten reference list did not read back as planned, so the copy was discarded.'
  );
  return {
    data: result,
    validation: {
      ...output.counts,
      paragraphs: output.paragraphs.length,
      unchanged_parts: Object.keys(base.parts).length - patches.size,
    },
  };
}
