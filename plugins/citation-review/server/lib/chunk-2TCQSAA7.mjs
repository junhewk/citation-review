var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/providers/doi.ts
function normalizeDoi(raw) {
  let value = raw.trim().replace(/^doi\s*:?\s*/iu, "");
  if (/^https?:\/\/(?:dx\.)?doi\.org\//iu.test(value)) {
    try {
      value = decodeURIComponent(new URL(value).pathname.slice(1)).replace(/\/+$/u, "");
    } catch {
      return null;
    }
  }
  value = value.replace(/[.,;]+$/u, "").toLowerCase();
  return value.length <= 400 && /^10\.\d{4,9}\/[a-z0-9._;():/+%~-]+$/u.test(value) ? value : null;
}
function readings(lines, line, start) {
  const values = /* @__PURE__ */ new Set();
  let token = "";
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
function pdfDoiMentions(text) {
  const lines = text.normalize("NFKC").split(/\r?\n/u).map((line) => line.trim());
  const mentions = [];
  let citationStart = -1;
  let offset = 0;
  for (const [index, line] of lines.entries()) {
    const inHeader = offset < 4200;
    offset += line.length + 1;
    if (/^(?:citation|cite this article(?: as)?)\s*:/iu.test(line)) citationStart = index;
    else if (!line || /^[\p{L} ]+:/u.test(line)) citationStart = -1;
    for (const match of line.matchAll(/\S+/gu)) {
      const word = match[0].replace(/^[[(<]+/u, "");
      const tokenStart = match.index + match[0].length - word.length;
      const label = line.slice(tokenStart).match(/^doi\b\s*:?\s*/iu);
      if (!label && !/^https?:\/\//iu.test(word) && citationStart < 0) continue;
      const start = tokenStart + (label?.[0].length ?? 0);
      const { values, completeHeader } = readings(lines, index, start);
      if (!values.length) continue;
      const context = lines.slice(citationStart >= 0 ? citationStart : Math.max(0, index - 3), index + 1);
      const years = context.join(" ").match(/\b(?:19|20)\d{2}\b/gu) ?? [];
      const header = inHeader && match.index === 0 && !!label && completeHeader;
      mentions.push({ values, years, header });
      citationStart = -1;
    }
  }
  return mentions;
}

export {
  __commonJS,
  __export,
  __toESM,
  normalizeDoi,
  pdfDoiMentions
};
