import {
  pdfDoiMentions
} from "../lib/chunk-KATXRI7F.mjs";
import "../lib/chunk-NA3GDQWL.mjs";

// workers/pdf.ts
import { parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
async function extract(bytes, assets) {
  const source = new URL("pdfjs/", assets);
  const pdfjs = await import(new URL("legacy/build/pdf.mjs", source).href);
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
    cMapUrl: fileURLToPath(new URL("cmaps/", source)),
    cMapPacked: true,
    standardFontDataUrl: fileURLToPath(new URL("standard_fonts/", source))
  }).promise;
  try {
    if (doc.numPages > 2e4) throw new Error("pdf_page_limit");
    const labels = await doc.getPageLabels().catch(() => null);
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    const string = (name) => typeof info[name] === "string" ? String(info[name]).trim().slice(0, 1200) : "";
    const pages = [];
    let size = 0;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent({ disableNormalization: true });
      let raw = "";
      let previous;
      let layout = "text";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        if (previous && !raw.endsWith("\n") && item.str) {
          const dy = Math.abs(item.transform[5] - previous.transform[5]);
          const gap = item.transform[4] - previous.transform[4] - previous.width;
          if (dy > 3) raw += "\n";
          else if (gap > 1.5 && !/\s$/u.test(raw) && !/^\s/u.test(item.str)) raw += " ";
          if (dy < 3 && (gap > 40 || gap < -35)) layout = "visual_check";
        }
        raw += item.str;
        if (item.hasEOL) raw += "\n";
        previous = item;
      }
      if (!raw.trim()) layout = "empty_or_image";
      size += raw.length;
      if (raw.length > 35e4 || size > 14e6) throw new Error("pdf_text_limit");
      pages.push({ page: number, label: labels?.[number - 1] ?? null, raw, layout });
      page.cleanup();
    }
    const headerOf = (text) => text.split(/(?:^|\n)\s*(?:references|bibliography|참고문헌)\s*(?:\n|$)/iu)[0];
    const firstPage = headerOf(pages[0]?.raw ?? "").slice(0, 12e3);
    const header = firstPage.slice(0, 4200);
    const identifiers = (value) => [...value.matchAll(/^\s*(?:DOI|PMID|PMCID)\s*:?\s*(\S+)/gimu)].map(
      (match) => match[1].toLowerCase().replace(/[.,;]+$/u, "")
    );
    const firstIds = new Set(identifiers(header));
    const segmentStarts = [];
    for (const page of pages.slice(1)) {
      if (page.layout === "empty_or_image") continue;
      const lines = headerOf(page.raw.slice(0, 4200)).split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 13);
      const yearAt = lines.findIndex((line) => /^(?:19|20)\d{2}$/u.test(line));
      if (yearAt < 2 || yearAt > 6 || !new RegExp("^\\p{L}[\\p{L}\\s,.'-]{2,100}$", "u").test(lines[yearAt - 1])) continue;
      if (identifiers(lines.join("\n")).some((id) => !firstIds.has(id))) segmentStarts.push(page.page);
    }
    return {
      identity: {
        title: string("Title"),
        author: string("Author"),
        year: header.match(/\b(?:19|20)\d{2}\b/u)?.[0] ?? "",
        header,
        doiMentions: pdfDoiMentions(firstPage),
        segmentStarts,
        imageOnly: pages.every((page) => page.layout === "empty_or_image")
      },
      pages
    };
  } finally {
    await doc.destroy();
  }
}
var port = parentPort;
if (port) {
  const input = workerData;
  extract(input.bytes, new URL(input.assets)).then(
    (result) => port.postMessage({ result }),
    (error) => {
      const label = error instanceof Error ? error.name : "";
      const message = error instanceof Error ? error.message : "";
      const code = label === "PasswordException" ? "pdf_encrypted" : message === "pdf_text_limit" || message === "pdf_page_limit" ? message : "pdf_invalid";
      port.postMessage({ code });
    }
  ).finally(() => port.close());
}
