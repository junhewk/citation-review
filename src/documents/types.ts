import { ensure, sha } from '../core/common.js';

export type Format = 'docx' | 'doc' | 'hwpx' | 'hwp' | 'md';
export type Range = { start: number; end: number };
export type ProtectedRange = Range & { reason: string };
export type Paragraph = {
  part: string;
  location: string;
  kind: 'body' | 'table' | 'footnote' | 'endnote' | 'caption';
  text: string;
  protected: ProtectedRange[];
};
export type DocumentScan = {
  format: Format;
  outputFormat: 'docx' | 'hwpx' | 'md';
  hash: string;
  baselineHash: string;
  paragraphs: Paragraph[];
  conversion: { tool: string; version: string; warnings: string[] } | null;
};
export type Edit = Range & { paragraph: number; original: string; text: string; fingerprint: string };
export type EditPlan = {
  hash: string;
  edits: Edit[];
  bibliography: string[];
  bibliographyParagraphs: number[];
};

export function editFingerprint(paragraph: Paragraph, start: number, end: number) {
  return sha(paragraph.part + '\n' + paragraph.location + '\n' + paragraph.text + '\n' + start + ':' + end);
}

export function validatePlan(scan: DocumentScan, plan: EditPlan) {
  ensure(
    scan.hash === plan.hash,
    'manuscript_changed',
    'Rescan the manuscript and review changes before exporting.'
  );
  const edges = new Map<number, number>();
  const ordered = [...plan.edits].sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  for (const item of ordered) {
    const paragraph = scan.paragraphs[item.paragraph];
    ensure(
      paragraph &&
        item.start >= (edges.get(item.paragraph) ?? 0) &&
        item.end > item.start &&
        item.end <= paragraph.text.length &&
        item.original === paragraph.text.slice(item.start, item.end) &&
        item.fingerprint === editFingerprint(paragraph, item.start, item.end),
      'invalid_edit_plan',
      'Rebuild the citation plan from the current manuscript.'
    );
    ensure(
      !paragraph.protected.some((range) => intersects(range, item)),
      'protected_document_range',
      'A citation sits in a protected part of the document, so no rewritten copy was made.'
    );
    edges.set(item.paragraph, item.end);
  }
  return ordered.reverse();
}

export function intersects(left: Range, right: Range) {
  return left.start === left.end
    ? right.start < left.start && left.end < right.end
    : right.start < left.end && left.start < right.end;
}

export function expectedParagraph(paragraph: Paragraph, edits: Edit[]) {
  let value = paragraph.text;
  for (const edit of edits) value = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  return value;
}
