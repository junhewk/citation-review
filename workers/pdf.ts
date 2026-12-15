import { parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import type { PdfPage, PdfResult } from '../src/indexing/pdf-types.js';

type TextItem = { str: string; transform: number[]; width: number; hasEOL: boolean };
type PdfDocument = {
  numPages: number;
  getPageLabels(): Promise<string[] | null>;
  getMetadata(): Promise<{ info: Record<string, unknown> }>;
  getPage(
    page: number
  ): Promise<{ getTextContent(options: object): Promise<{ items: (TextItem | object)[] }>; cleanup(): void }>;
  destroy(): Promise<void>;
};

async function extract(bytes: Uint8Array, assets: URL): Promise<PdfResult> {
  const source = new URL('pdfjs/', assets);
  const pdfjs = (await import(new URL('legacy/build/pdf.mjs', source).href)) as {
    getDocument(options: object): { promise: Promise<PdfDocument> };
  };
  const doc = await pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    useSystemFonts: false,
    useWorkerFetch: false,
    disableFontFace: true,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    stopAtErrors: true,
    enableXfa: false,
    verbosity: 0,
    cMapUrl: fileURLToPath(new URL('cmaps/', source)),
    cMapPacked: true,
    standardFontDataUrl: fileURLToPath(new URL('standard_fonts/', source)),
  }).promise;
  try {
    if (doc.numPages > 20000) throw new Error('pdf_page_limit');
    const labels = await doc.getPageLabels().catch(() => null);
    const { info } = await doc.getMetadata().catch(() => ({ info: {} as Record<string, unknown> }));
    const string = (name: string) =>
      typeof info[name] === 'string' ? String(info[name]).trim().slice(0, 1200) : '';
    const pages: PdfPage[] = [];
    let size = 0;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent({ disableNormalization: true });
      let raw = '';
      let previous: TextItem | undefined;
      let layout: PdfPage['layout'] = 'text';
      for (const item of content.items) {
        if (!('str' in item)) continue;
        if (previous && !raw.endsWith('\n') && item.str) {
          const dy = Math.abs(item.transform[5] - previous.transform[5]);
          const gap = item.transform[4] - previous.transform[4] - previous.width;
          if (dy > 3) raw += '\n';
          else if (gap > 1.5 && !/\s$/u.test(raw) && !/^\s/u.test(item.str)) raw += ' ';
          if (dy < 3 && (gap > 40 || gap < -35)) layout = 'visual_check';
        }
        raw += item.str;
        if (item.hasEOL) raw += '\n';
        previous = item;
      }
      if (!raw.trim()) layout = 'empty_or_image';
      size += raw.length;
      if (raw.length > 350000 || size > 14000000) throw new Error('pdf_text_limit');
      pages.push({ page: number, label: labels?.[number - 1] ?? null, raw, layout });
      page.cleanup();
    }
    const headerOf = (text: string) =>
      text.split(/(?:^|\n)\s*(?:references|bibliography|참고문헌)\s*(?:\n|$)/iu)[0];
    // A journal's self-citation can appear below a long abstract, with a DOI split at the slash.
    const firstPage = headerOf(pages[0]?.raw ?? '').slice(0, 12000);
    const header = firstPage.slice(0, 4200);
    const citationBlock = firstPage.replace(/(10\.\d{4,9}\/)[ \t]*\n[ \t]*/gu, '$1');
    const identifiers = (value: string) =>
      [...value.matchAll(/^\s*(?:DOI|PMID|PMCID)\s*:?\s*(\S+)/gimu)].map((match) =>
        match[1].toLowerCase().replace(/[.,;]+$/u, '')
      );
    const firstIds = new Set(identifiers(header));
    const segmentStarts: number[] = [];
    for (const page of pages.slice(1)) {
      if (page.layout === 'empty_or_image') continue;
      const lines = headerOf(page.raw.slice(0, 4200))
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 13);
      const yearAt = lines.findIndex((line) => /^(?:19|20)\d{2}$/u.test(line));
      if (yearAt < 2 || yearAt > 6 || !/^\p{L}[\p{L}\s,.'-]{2,100}$/u.test(lines[yearAt - 1])) continue;
      if (identifiers(lines.join('\n')).some((id) => !firstIds.has(id))) segmentStarts.push(page.page);
    }
    return {
      identity: {
        title: string('Title'),
        author: string('Author'),
        year: header.match(/\b(?:19|20)\d{2}\b/u)?.[0] ?? '',
        header,
        citationBlock,
        segmentStarts,
        imageOnly: pages.every((page) => page.layout === 'empty_or_image'),
      },
      pages,
    };
  } finally {
    await doc.destroy();
  }
}

const port = parentPort;
if (port) {
  const input = workerData as { bytes: Uint8Array; assets: string };
  extract(input.bytes, new URL(input.assets))
    .then(
      (result) => port.postMessage({ result }),
      (error) => {
        const label = error instanceof Error ? error.name : '';
        const message = error instanceof Error ? error.message : '';
        const code =
          label === 'PasswordException'
            ? 'pdf_encrypted'
            : message === 'pdf_text_limit' || message === 'pdf_page_limit'
              ? message
              : 'pdf_invalid';
        port.postMessage({ code });
      }
    )
    .finally(() => port.close());
}
