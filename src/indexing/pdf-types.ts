import type { DoiMention } from '../providers/doi.js';

export const EXTRACTOR = 'pdfjs-4.10.38-med-ref-5';
export const PDF_MAX = 128 * 1024 * 1024;

export type PdfIdentity = {
  title: string;
  author: string;
  year: string;
  header: string;
  doiMentions?: DoiMention[];
  segmentStarts?: number[];
  imageOnly?: boolean;
};

export type PdfPage = {
  page: number;
  label: string | null;
  raw: string;
  layout: 'text' | 'empty_or_image' | 'visual_check';
};

export type PdfResult = { identity: PdfIdentity; pages: PdfPage[] };
