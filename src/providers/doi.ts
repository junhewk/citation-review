// Resolver URLs carry transport syntax that is not part of the identifier.
export function normalizeDoi(raw: string): string | null {
  let value = raw.trim().replace(/^doi\s*:?\s*/iu, '');
  if (/^https?:\/\/(?:dx\.)?doi\.org\//iu.test(value)) {
    try {
      value = decodeURIComponent(new URL(value).pathname.slice(1)).replace(/\/+$/u, '');
    } catch {
      return null;
    }
  }
  value = value.replace(/[.,;]+$/u, '').toLowerCase();
  return value.length <= 400 && /^10\.\d{4,9}\/[a-z0-9._;():/+%~-]+$/u.test(value) ? value : null;
}

export type DoiMention = {
  values: string[];
  years: string[];
  header: boolean;
};

// The PDF text layer has no reliable end-of-identifier marker. At each physical
// line end keep a possible spelling, so the catalog can resolve it in either
// import order. A space within the line ends the token.
function readings(lines: string[], line: number, start: number) {
  const values = new Set<string>();
  let token = '';
  let completeHeader = false;
  for (let i = line; i < lines.length && lines[i]; i++) {
    const part = i === line ? lines[i].slice(start) : lines[i];
    const word = part.split(/[\s,<>"\[\]]/u, 1)[0];
    token += word;
    if (token.length > 512) break;
    const value = normalizeDoi(token);
    if (value) values.add(value);
    if (i === line && value) completeHeader = /[a-z0-9)]$/iu.test(word);
    if (word.length < part.length) break;
  }
  return { values: [...values], completeHeader };
}

export function pdfDoiMentions(text: string): DoiMention[] {
  const lines = text
    .normalize('NFKC')
    .split(/\r?\n/u)
    .map((line) => line.trim());
  const mentions: DoiMention[] = [];
  let citationStart = -1;
  let offset = 0;
  for (const [index, line] of lines.entries()) {
    const inHeader = offset < 4200;
    offset += line.length + 1;
    if (/^(?:citation|cite this article(?: as)?)\s*:/iu.test(line)) citationStart = index;
    else if (!line || /^[\p{L} ]+:/u.test(line)) citationStart = -1;

    for (const match of line.matchAll(/\S+/gu)) {
      const word = match[0].replace(/^[[(<]+/u, '');
      const tokenStart = match.index + match[0].length - word.length;
      const label = line.slice(tokenStart).match(/^doi\b\s*:?\s*/iu);
      if (!label && !/^https?:\/\//iu.test(word) && citationStart < 0) continue;
      const start = tokenStart + (label?.[0].length ?? 0);
      const { values, completeHeader } = readings(lines, index, start);
      if (!values.length) continue;
      const context = lines.slice(citationStart >= 0 ? citationStart : Math.max(0, index - 3), index + 1);
      const years = context.join(' ').match(/\b(?:19|20)\d{2}\b/gu) ?? [];
      const header = inHeader && match.index === 0 && !!label && completeHeader;
      mentions.push({ values, years, header });
      // An unlabelled identifier belongs only to the publisher's citation field.
      // Do not keep scanning later paragraphs for data or cited article identifiers.
      citationStart = -1;
    }
  }
  return mentions;
}
