// Picking passages for a claim, locating a quoted sentence on its page, and telling
// abstracts apart. No model or network: the chat's model judges what is returned.
import { normalizedText } from '../indexing/indexer.js';

export type PageText = { page: number; raw: string; layout: string };
/** A stretch of one page. lo/hi are UTF-16 offsets into the raw page text. */
export type Stretch = { page: number; lo: number; hi: number; text: string; whole?: number };

export const QUOTE_MAX = 1200;
const SENTENCE_MAX = 700;

type Ranges = [number, number, number, number][];

/** Map a position in normalized text back to the raw page. `end` positions are exclusive. */
function rawAt(ranges: Ranges, position: number, end: boolean) {
  const at = end ? position - 1 : position;
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const [start, stop, rawStart, rawStop] = ranges[middle]!;
    if (at < start) high = middle - 1;
    else if (at >= stop) low = middle + 1;
    else if (stop - start === rawStop - rawStart) return rawStart + (position - start);
    else return end ? rawStop : rawStart;
  }
  return ranges.length ? ranges.at(-1)![3] : 0;
}

// Headings and paragraph ends are short lines; they must not glue onto the next sentence.
function blocks(raw: string) {
  const lines = raw.split('\n');
  const lengths = lines.map((line) => line.trim().length).filter((length) => length > 20);
  lengths.sort((a, b) => a - b);
  const usual = lengths[lengths.length >> 1] ?? 60;
  const result: { start: number; text: string }[] = [];
  let start = 0;
  let offset = 0;
  for (const [index, line] of lines.entries()) {
    const text = line.trim();
    const next = lines[index + 1]?.trim() ?? '';
    offset += line.length + 1;
    const boundary =
      !text ||
      index === lines.length - 1 ||
      (text.length < usual * 0.6 && !/[-,;]$/u.test(text) && /^[\p{Lu}\p{N}"“(\[]/u.test(next));
    if (boundary) {
      const end = Math.min(offset, raw.length);
      if (raw.slice(start, end).trim()) result.push({ start, text: raw.slice(start, end) });
      start = end;
    }
  }
  return result;
}

const sentenceBreak =
  /(?<=[.!?。]["”’)\]]{0,2})(?<!\b(?:al|e\.g|i\.e|vs|Fig|Figs|No|Dr|approx|cf|ca|Ref|Refs|Vol)\.)\s+(?=["“‘(\[]?[\p{Lu}\p{N}\p{Script=Hangul}])/gu;

/** Cut a raw range that is too long to store, at a clause break or else a space. */
function fit(raw: string, lo: number, hi: number) {
  const parts: [number, number][] = [];
  while (hi - lo > QUOTE_MAX) {
    const window = raw.slice(lo, lo + QUOTE_MAX);
    let cut = Math.max(window.lastIndexOf(';'), window.lastIndexOf(',')) + 1;
    if (cut < QUOTE_MAX / 2) cut = window.search(/\s\S*$/u);
    if (cut <= 0) cut = QUOTE_MAX;
    parts.push([lo, lo + raw.slice(lo, lo + cut).trimEnd().length]);
    lo += cut;
    lo += /^\s*/u.exec(raw.slice(lo, hi))![0].length;
  }
  if (hi > lo) parts.push([lo, hi]);
  return parts;
}

/** Whole sentences of a page with their raw offsets. */
export function sentences(page: PageText): Stretch[] {
  const result: Stretch[] = [];
  for (const block of blocks(page.raw)) {
    const { text, ranges } = normalizedText(block.text);
    const cuts = [0];
    for (const match of text.matchAll(sentenceBreak)) cuts.push(match.index + match[0].length);
    cuts.push(text.length);
    for (let index = 0; index < cuts.length - 1; index++) {
      let from = cuts[index]!;
      const to = cuts[index + 1]!;
      // Very long sentences are split at semicolons, never in the middle of a clause.
      while (from < to) {
        let stop = to;
        if (to - from > SENTENCE_MAX) {
          const semicolon = text.lastIndexOf('; ', from + SENTENCE_MAX);
          stop = semicolon > from ? semicolon + 1 : Math.min(to, from + QUOTE_MAX);
        }
        const value = text.slice(from, stop).trim();
        if (value) {
          const lead = text.slice(from, stop).indexOf(value);
          const lo = block.start + rawAt(ranges, from + lead, false);
          const hi = block.start + rawAt(ranges, from + lead + value.length, true);
          if (hi - lo > QUOTE_MAX)
            for (const [from, to] of fit(page.raw, lo, hi))
              result.push({ page: page.page, lo: from, hi: to, text: normalizedText(page.raw.slice(from, to)).text.trim(), whole: lo });
          else if (hi > lo) result.push({ page: page.page, lo, hi, text: value });
        }
        from = stop;
      }
    }
  }
  return result;
}

// Curly quotes, dashes and hyphenation differ between what a reader types and the page.
function fold(text: string) {
  let folded = '';
  const map: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    const rest = text.slice(index);
    const hyphen = /^-\s+(?=\p{Ll})/u.exec(rest);
    if (hyphen && /\p{L}$/u.test(folded)) {
      index += hyphen[0].length - 1;
      continue;
    }
    const pair = /^(?:‘‘|’’|''|``)/u.exec(rest);
    if (pair) {
      folded += '"';
      map.push(index);
      index += 1;
      continue;
    }
    if (char === '\u00ad') continue;
    folded += /[‘’‚‛`´]/u.test(char)
      ? "'"
      : /[“”„‟«»]/u.test(char)
        ? '"'
        : /[\u2010-\u2015\u2212]/u.test(char)
          ? '-'
          : char;
    map.push(index);
  }
  map.push(text.length);
  return { folded, map };
}

/**
 * Find a quote on a page, forgiving whitespace, line breaks, ligatures, quote marks and
 * hyphenation. The stored text is always the raw page slice.
 */
export function locate(raw: string, quote: string, near?: number) {
  const page = normalizedText(raw);
  const wanted = fold(normalizedText(quote).text.trim()).folded;
  if (!wanted) return null;
  const { folded, map } = fold(page.text);
  let best: { lo: number; hi: number } | null = null;
  for (let at = folded.indexOf(wanted); at >= 0; at = folded.indexOf(wanted, at + 1)) {
    const lo = rawAt(page.ranges, map[at]!, false);
    const hi = rawAt(page.ranges, map[at + wanted.length - 1]! + 1, true);
    if (!best || (near !== undefined && Math.abs(lo - near) < Math.abs(best.lo - near))) best = { lo, hi };
    if (near === undefined) break;
  }
  return best;
}

/** Why a page's text cannot settle whether a quote is there; null when it can. */
export function unreadable(page: PageText): 'no_text' | 'poor_text' | null {
  const text = page.raw.replace(/\s+/gu, ' ').trim();
  if (page.layout === 'empty_or_image' || text.length < 40) return 'no_text';
  const broken = text.match(/[\ufffd\ue000-\uf8ff]/gu)?.length ?? 0;
  const words = text.split(' ');
  const letters = words.filter((word) => word.length === 1 && /\p{L}/u.test(word)).length;
  return broken > text.length * 0.02 || (words.length > 50 && letters > words.length * 0.45) ? 'poor_text' : null;
}

const abstractHead = /^[ \t]*(?:a ?b ?s ?t ?r ?a ?c ?t|abstract|summary|초 ?록|요 ?약)[ \t]*(?::|—|\.|$)/imu;
const bodyHead = /^[ \t]*(?:1\.?[ \t]*)?(?:introduction|서 ?론)\b[^\n]{0,30}$/imu;
const laterHead = /^[ \t]*(?:background|methods?|materials and methods|방법)\b[^\n]{0,20}$/imu;

/** Raw ranges that belong to the abstract, looked for on the first pages of an edition. */
export function abstractRanges(pages: PageText[]) {
  const result: { page: number; lo: number; hi: number }[] = [];
  let open = false;
  for (const page of pages.slice(0, 3)) {
    let lo = 0;
    if (!open) {
      const head = abstractHead.exec(page.raw);
      if (!head) continue;
      open = true;
      lo = head.index;
    }
    const rest = page.raw.slice(lo);
    const body = bodyHead.exec(rest);
    const later = laterHead.exec(rest);
    const stop = body ? body.index : later && later.index > 1200 ? later.index : null;
    if (stop !== null) {
      if (stop > 0) result.push({ page: page.page, lo, hi: lo + stop });
      break;
    }
    result.push({ page: page.page, lo, hi: Math.min(page.raw.length, lo + 5000) });
  }
  return result;
}

export const inAbstract = (ranges: { page: number; lo: number; hi: number }[], at: Stretch) =>
  2 *
    ranges.reduce(
      (inside, range) =>
        range.page === at.page ? inside + Math.max(0, Math.min(at.hi, range.hi) - Math.max(at.lo, range.lo)) : inside,
      0
    ) >
  at.hi - at.lo;

/** Where the reference list begins, so that cited titles are not offered as evidence. */
export function referencesStart(pages: PageText[]) {
  for (const page of [...pages].reverse()) {
    const head = /^[ \t]*(?:references|bibliography|참고 ?문헌)[ \t]*$/imu.exec(page.raw);
    if (head) return { page: page.page, lo: head.index };
  }
  return null;
}

const numerals: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, twenty: 20, thirty: 30, 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3,
  네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10,
};

// A small health-research glossary for Korean manuscripts citing English papers.
const glossary: [RegExp, string][] = [
  [/체크\s*리스트|점검\s*표/u, 'checklist'],
  [/항목/u, 'item'],
  [/관찰\s*연구/u, 'observational'],
  [/설계/u, 'design'],
  [/흐름\s*도/u, 'flow diagram'],
  [/선정|선택/u, 'select|inclu|eligib'],
  [/단계/u, 'phase|stage|step'],
  [/대체|개정/u, 'replace|updat|supersede|revis'],
  [/질\s*평가|의\s*질|질을/u, 'quality'],
  [/평가/u, 'assess|apprais|evaluat'],
  [/도구/u, 'instrument|tool'],
  [/공통/u, 'common'],
  [/단면/u, 'cross-sectional'],
  [/코호트/u, 'cohort'],
  [/환자\s*대조/u, 'case-control'],
  [/영역|구획/u, 'section|domain'],
  [/구성|이루어/u, 'consist|compris|includ'],
  [/포함/u, 'includ'],
  [/성명|선언/u, 'statement'],
  [/지침|가이드라인/u, 'guideline|guidance'],
  [/보고/u, 'report'],
  [/체계적\s*문헌\s*고찰|체계적\s*고찰/u, 'systematic review'],
  [/메타\s*분석/u, 'meta-analy'],
  [/무작위/u, 'random'],
  [/대조\s*(?:군|시험)/u, 'control'],
  [/환자/u, 'patient'],
  [/대상자?|참여자|표본/u, 'participant|subject|sample'],
  [/성인/u, 'adult'],
  [/소아|아동|어린이/u, 'child|paediatric|pediatric'],
  [/노인|고령/u, 'older|elderly|aged'],
  [/여성/u, 'women|female'],
  [/남성/u, 'men|male'],
  [/효과/u, 'effect|efficacy'],
  [/감소|줄[였이었]|낮췄|낮아/u, 'reduc|decreas|lower'],
  [/증가/u, 'increas|increment|higher|elevat'],
  [/개선|향상/u, 'improv'],
  [/위험/u, 'risk|hazard'],
  [/연관|상관|관련/u, 'associat|correlat|relat'],
  [/원인|유발|인과/u, 'caus'],
  [/사망/u, 'mortality|death'],
  [/생존/u, 'surviv'],
  [/통증/u, 'pain'],
  [/치료/u, 'treat|therap'],
  [/진단/u, 'diagnos'],
  [/예방/u, 'prevent'],
  [/발생|유병/u, 'inciden|prevalen'],
  [/유의/u, 'significan'],
  [/추적|관찰하|관찰되|관찰 ?기간/u, 'follow|observ'],
  [/결과/u, 'result|outcome'],
  [/치주/u, 'periodont'],
  [/치아/u, 'tooth|teeth|dental'],
  [/임플란트/u, 'implant'],
  [/흡연/u, 'smok'],
  [/음주/u, 'alcohol|drink'],
  [/당뇨/u, 'diabet'],
  [/고혈압/u, 'hypertens'],
  [/암/u, 'cancer|carcinoma|tumou?r'],
  [/우식|충치/u, 'caries|carious|decay'],
  [/치태|플라[그크]/u, 'plaque'],
  [/잇몸|치은/u, 'gingiv|periodont'],
  [/출혈/u, 'bleed'],
  [/불소/u, 'fluorid'],
  [/바니[시쉬]/u, 'varnish'],
  [/양치|가글|세정액/u, 'rinse|mouthwash'],
  // General research vocabulary.
  [/연구비|자금|재정\s*지원|후원/u, 'fund|grant|sponsor'],
  [/지원\s*기관|후원\s*기관/u, 'funder|sponsor'],
  [/등록/u, 'regist'],
  [/프로토콜|연구\s*계획서/u, 'protocol'],
  [/결측|누락/u, 'missing|omitted'],
  [/워크숍|회의|모임/u, 'workshop|meeting|conference'],
  [/대표성/u, 'representative'],
  [/지리/u, 'geograph'],
  [/지역|국가/u, 'region|countr|geograph'],
  [/저자/u, 'author'],
  [/연구진|연구자/u, 'author|investigator|researcher'],
  [/기여자|참여\s*전문가/u, 'contributor'],
  [/학술지|저널/u, 'journal'],
  [/학회/u, 'conference|societ'],
  [/초록/u, 'abstract'],
  [/원고|집필|작성/u, 'manuscript|writ|draft'],
  [/초안/u, 'draft'],
  [/개정|수정|변경/u, 'revis|modif|chang|amend'],
  [/권고|권장/u, 'recommend'],
  [/요구|의무/u, 'require|ask'],
  [/검색/u, 'search'],
  [/검토|살펴/u, 'review|examin'],
  [/조사|설문/u, 'survey|questionnaire'],
  [/편향|비뚤림|바이어스/u, 'bias'],
  [/교란/u, 'confound'],
  [/민감도/u, 'sensitivity'],
  [/하위\s*군|부분\s*군/u, 'subgroup'],
  [/상호\s*작용/u, 'interaction'],
  [/표본\s*(?:수|크기)|연구\s*규모/u, 'sample size|study size'],
  [/한계|제한점/u, 'limitation'],
  [/일반화/u, 'generali[sz]|external validity'],
  [/타당/u, 'valid'],
  [/신뢰\s*구간/u, 'confidence interval'],
  [/신뢰도|재현/u, 'reliab|reproducib'],
  [/확장/u, 'exten'],
  [/번역/u, 'translat'],
  [/해석/u, 'interpret'],
  [/방법론|방법/u, 'method'],
  [/목적|목표/u, 'objective|aim|purpose'],
  [/가설/u, 'hypothes'],
  [/노출/u, 'expos'],
  [/변수/u, 'variable'],
  [/자료|데이터/u, 'data'],
  [/분석/u, 'analy'],
  [/통계/u, 'statistic'],
  [/합성|통합|결합/u, 'synthes|integrat|combin|pool'],
  [/정량/u, 'quantitative'],
  [/정성|질적/u, 'qualitative'],
  [/적격|선정\s*기준|포함\s*기준/u, 'eligib|inclusion criteria'],
  [/제외|배제/u, 'exclu'],
  [/배정|할당/u, 'allocat|assign'],
  [/눈가림|맹검/u, 'blind|mask'],
  [/중재/u, 'intervention'],
  [/부작용|이상\s*반응|위해/u, 'adverse|harm|side effect'],
  [/안전/u, 'safe'],
  [/비용/u, 'cost'],
  [/삶의\s*질/u, 'quality of life'],
  [/윤리/u, 'ethic'],
  [/동의/u, 'consent'],
  [/기간/u, 'period|duration'],
  [/감염/u, 'infect'],
  [/수술/u, 'surg'],
  [/약물|투약|복용/u, 'drug|medication'],
  [/용량/u, 'dose|dosage'],
  [/백신|예방\s*접종/u, 'vaccin'],
  [/체중|비만/u, 'weight|obes|body mass'],
  [/운동|신체\s*활동/u, 'exercise|physical activity'],
  [/식이|식단|영양/u, 'diet|nutrit'],
  [/우울/u, 'depress'],
  [/불안/u, 'anxi'],
  [/학생|교육/u, 'student|educat|teach'],
  [/유전/u, 'genetic|genom'],
  [/질병|질환/u, 'disease|disorder'],
  [/무작위\s*시험/u, 'randomi[sz]ed'],
  [/드문|드물/u, 'rare|few'],
  [/대부분|다수/u, 'most|majority'],
  [/살아\s*있는/u, 'living'],
  [/의견|피드백/u, 'comment|feedback'],
  [/승인/u, 'approv'],
  [/온라인|웹/u, 'online|web'],
  [/대면/u, 'in-person|face to face'],
  [/출처/u, 'source'],
  [/역할/u, 'role'],
  [/설명|기술하/u, 'explain|explanat|describ'],
  [/처리|다루|다룬/u, 'handl|address|deal'],
  [/이름|명칭/u, 'name|renam'],
  [/초기|이른/u, 'early|initial'],
  [/참고|참조/u, 'refer|consult'],
  [/제시|제공/u, 'present|provid'],
  [/부족|결여/u, 'lack|insufficient|inadequa'],
  [/이전|기존/u, 'previous|prior|earlier'],
  [/최종/u, 'final'],
  [/필요/u, 'need|necess|requir'],
  [/치유/u, 'heal'],
  [/창상|상처/u, 'wound'],
  [/완전/u, 'complete'],
  [/비율/u, 'proportion|percent|rate'],
  [/점수|지수/u, 'score|index'],
  [/은폐/u, 'conceal'],
  [/착색|변색/u, 'stain|discolou?r'],
  [/미각/u, 'taste'],
  [/\d\s*일(?!본|부|반|상)|하루|매일/u, 'day|daily'],
  // A duration in the claim: any sentence that states a duration is a candidate.
  [/\d\s*(?:주(?!제|관)|개월|년)/u, 'week|month|year'],
];
const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const negation = /\b(?:not|no|never|without|neither|nor)\b|아니|않|없|못/iu;
const stopwords = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were', 'has', 'have', 'of', 'in', 'on', 'to', 'is', 'an', 'as', 'by', 'or', 'be', 'at']);

/** detail: a number, time unit, direction or function word. It says which result this is or
 *  which way it went, not what it is about. */
type Term = { weight: number; detail?: boolean; found: (text: string, numbers: Set<string>) => boolean };
const aside =
  /^(?:days?|weeks?|months?|years?|within|after|before|during|than|between|among|per|about|into|over|under|its|their|did|does|not|no|more|less|when|who|which|also|only|all|both|each|other|some|any|can|may|will|been|being|had|but|if|then|so|such|these|those|there|however)$/u;
// The same among the glossary's concepts.
const asides = new Set(['week|month|year', 'day|daily', 'reduc|decreas|lower', 'increas|increment|higher|elevat', 'improv']);

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

// A word also finds its plural and verb forms, never the inside of another word.
function wordPattern(word: string) {
  const cut = word.replace(/(?:ies|es|s|ing|ed)$/u, '');
  return new RegExp(word.length <= 3 ? `\\b${escaped(word)}\\b` : `\\b${escaped(cut.length >= 4 ? cut : word)}`, 'u');
}

function claimTerms(claim: string) {
  const text = claim.normalize('NFKC');
  const numbers = [...(text.match(/\d+(?:\.\d+)?/gu) ?? [])];
  for (const match of text.matchAll(/(한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(?=가지|개|단계|영역|항목|번|차례|명|배|종|차|건|군|년|개월|주|일)/gu))
    numbers.push(String(numerals[match[1]!]));
  const terms: Term[] = [...new Set(numbers)].map((number) => ({
    weight: /^(?:19|20)\d{2}$/u.test(number) ? 1 : 3,
    detail: true,
    found: (_, present) => present.has(number),
  }));
  const words = (text.match(/[A-Za-z][A-Za-z-]+/gu) ?? []).map((word) => word.toLowerCase());
  const patterns = new Map(
    words
      .filter((word) => !stopwords.has(word))
      .map((word) => [wordPattern(word).source, aside.test(word) || rises.test(word) || falls.test(word)])
  );
  for (const [pattern, detail] of patterns) {
    const word = new RegExp(pattern, 'u');
    terms.push({ weight: 1.5, detail, found: (sentence) => word.test(sentence) });
  }
  const months = [...text.matchAll(/(1[0-2]|[1-9])\s*월(?!\s*간)/gu)].map((match) => monthNames[Number(match[1]) - 1]!);
  for (const english of [...glossary.filter(([korean]) => korean.test(text)).map(([, value]) => value), ...months]) {
    const concept = new RegExp('\\b(?:' + english + ')', 'iu');
    const detail = asides.has(english) || monthNames.includes(english);
    terms.push({ weight: 2, detail, found: (sentence) => concept.test(sentence) });
  }
  return { terms, negated: negation.test(text) };
}

const month = `(?:${monthNames.join('|')})`;
const dayOfDate = new RegExp(`(?<=\\b${month} )\\d{1,2}(?=,? (?:19|20)\\d\\d)|\\b\\d{1,2}(?= ${month},? (?:19|20)\\d\\d)`, 'gu');
// Publication dates and licence text say nothing about a claim.
const frontMatter = /^(?:received|accepted|published)\s*:|^copyright\b|open-access article distributed/iu;

/** Numbers a sentence states, in digits or English words. Bracketed reference numbers and the
 *  day in a date are not values. */
function numbersIn(text: string) {
  const plain = text.replace(/\[\s*\d+(?:\s*[,–-]\s*\d+)*\s*\]/gu, ' ').replace(dayOfDate, ' ');
  const present = new Set(plain.match(/\d+(?:\.\d+)?/gu) ?? []);
  for (const [word, value] of Object.entries(numerals))
    if (/^[a-z]+$/u.test(word) && new RegExp('\\b' + word + '\\b', 'u').test(plain)) present.add(String(value));
  return present;
}

// Words that can turn a finding around, or move it to other people or another time.
// A bare "no" or "without" mostly describes a design, such as "no rinse" or "with or without".
const denies =
  /\b(?:not(?!\s+only)|neither|nor|never|fail(?:s|ed)?\s+to|unchanged|similar|comparable|non-?significant|no\s+(?:[\p{L}-]+\s+){0,2}?(?:difference|effect|association|evidence|benefit|change|improvement|reduction|increase|correlation|advantage|impact|influence|significance))\b|아니|않|없|못/iu;
const rises = /\b(?:increas|rais|elevat|higher|greater|worsen|exacerbat)|증가|높아|높였|악화/iu;
const falls = /\b(?:decreas|reduc|lower|declin|alleviat|reliev|fell\b|fewer)|감소|줄[였었이]|낮[아았췄]/iu;
// Words that say one thing did something to another, which a sentence elsewhere can take back.
const effects = /\b(?:effect|effica|associat|correlat|improv|benefit|affect|influenc|prevent)|효과|효능|개선|향상|연관|상관|영향|예방/iu;
const peoples = [
  /\badults?\b|성인/iu,
  /\bchild(?:ren)?\b|\bpa?ediatric|아동|소아|어린이/iu,
  /\badolescen|\bteenage|청소년/iu,
  /\binfants?\b|\bneonat|영아|신생아/iu,
  /\belderly\b|\bolder (?:adults|people|patients)\b|노인|고령/iu,
  /\bmen\b|\bmales?\b|남성|남자/iu,
  /\bwomen\b|\bfemales?\b|여성|여자/iu,
  /\bpregnan|임산부|임신/iu,
  /(?<!non-?)\bsmokers?\b|(?<!비)흡연자/iu,
  /\bnon-?smokers?\b|비흡연/iu,
  /\b(?:rats?|mice|mouse|animals?)\b|동물|백서/iu,
  /\bin vitro\b|시험관/iu,
];
const units: [RegExp, string][] = [
  [/(\d+(?:\.\d+)?)[\s-]*(?:days?\b|일(?!반|상|본|부))/giu, 'd'],
  [/(\d+(?:\.\d+)?)[\s-]*(?:weeks?\b|주(?!제|관))/giu, 'w'],
  [/(\d+(?:\.\d+)?)[\s-]*(?:months?\b|개월)/giu, 'm'],
  [/(\d+(?:\.\d+)?)[\s-]*(?:years?\b|년(?!대))/giu, 'y'],
];

function sides(text: string) {
  return {
    denies: denies.test(text),
    rises: rises.test(text),
    falls: falls.test(text),
    effect: rises.test(text) || falls.test(text) || effects.test(text),
    peoples: new Set(peoples.flatMap((pattern, index) => (pattern.test(text) ? [index] : []))),
    times: new Set(units.flatMap(([pattern, unit]) => [...text.matchAll(pattern)].map((match) => match[1] + unit))),
  };
}

/** How strongly a sentence may cut against the claim or the passage chosen for it. */
function contrast(of: ReturnType<typeof sides>, claim: ReturnType<typeof sides>, chosen: ReturnType<typeof sides>) {
  if (of.denies !== claim.denies || of.denies !== chosen.denies) return 2;
  if ((of.rises && !of.falls && (claim.falls || chosen.falls)) || (of.falls && !of.rises && (claim.rises || chosen.rises)))
    return 2;
  const other = (key: 'peoples' | 'times') =>
    [...of[key]].some((value) => !claim[key].has(value as never) && !chosen[key].has(value as never));
  return other('peoples') || (other('times') && claim.times.size + chosen.times.size > 0) ? 1 : 0;
}

/**
 * The sentences a claim is judged on: the best one, one that adds something new, and up to
 * two on the same matter that deny it, point the other way or speak of other people or times.
 */
export function choose(claim: string, pages: PageText[], count = 2): Stretch[] {
  const { terms, negated } = claimTerms(claim);
  const end = referencesStart(pages);
  const all: Stretch[] = [];
  const candidates: { at: Stretch; matched: number[] }[] = [];
  for (const page of pages) {
    for (const at of sentences(page)) {
      if (end && (at.page > end.page || (at.page === end.page && at.lo >= end.lo))) break;
      all.push(at);
      if (at.text.length < 15 || frontMatter.test(at.text)) continue;
      const text = at.text.normalize('NFKC').toLowerCase();
      const present = numbersIn(text);
      candidates.push({ at, matched: terms.flatMap((term, index) => (term.found(text, present) ? [index] : [])) });
    }
  }
  // What this paper says everywhere, such as its own name, tells its sentences apart less.
  const frequency = terms.map(() => 0);
  for (const { matched } of candidates) for (const index of matched) frequency[index]!++;
  const rarity = frequency.map(
    (found) => Math.log(1 + (candidates.length + 1) / (found + 0.5)) / Math.log(1 + (candidates.length + 1) / 1.5)
  );
  const scored = candidates.flatMap(({ at, matched }, index) => {
    let value = matched.reduce((sum, term) => sum + 2 * terms[term]!.weight * rarity[term]!, 0);
    if (!value) return [];
    if (negated && negation.test(at.text)) value += 1;
    // Titles and headings echo a claim without stating anything.
    value -= at.text.length / 2000 + (/[.!?。]["”’)\]]*$/u.test(at.text) ? 0 : 1.5);
    return value > 0 ? [{ at, matched, value, index }] : [];
  });
  scored.sort((a, b) => b.value - a.value || a.index - b.index);
  const first = scored[0];
  if (!first) return [];
  const result = [first];
  if (count > 1) {
    const second = scored.find(
      (item) =>
        item !== first &&
        item.value >= first.value * 0.8 &&
        item.at.text !== first.at.text &&
        item.matched.some((term) => !first.matched.includes(term) && rarity[term]! >= 0.55)
    );
    if (second) result.push(second);
    const wanted = sides(claim);
    const best = sides(first.at.text);
    const needed = Math.min(2, first.matched.length);
    // The same intervention and outcome, without the claim's numbers: a finding at another time
    // or in other people shares these words and not those.
    const topic = (item: (typeof scored)[number]) => item.matched.filter((term) => !terms[term]!.detail);
    const about = (item: (typeof scored)[number]) =>
      topic(item).reduce((sum, term) => sum + 2 * terms[term]!.weight * rarity[term]!, 0);
    // The claim's own subject words that this paper uses.
    const subject = terms.flatMap((term, index) => (!term.detail && frequency[index]! ? [index] : []));
    const sameSubject = (item: (typeof scored)[number]) =>
      subject.length > 1 && topic(item).length >= Math.min(3, subject.length) && about(item) >= about(first) * 0.5;
    const against = scored
      // Running text: a sentence, maybe with its reference numbers after the period. Table
      // rows and very long stretches are left out.
      .filter(
        (item) =>
          item.at.text.length <= 600 &&
          /[.!?。]["”’)\]]*(?:\s*\[?\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\]?)?$/u.test(item.at.text) &&
          result.every((chosen) => chosen.at.text !== item.at.text)
      )
      .flatMap((item) => {
        const of = sides(item.at.text);
        const close =
          item.value >= first.value * 0.5 && item.matched.filter((term) => first.matched.includes(term)).length >= needed;
        // Where an effect is claimed, a sentence on the same subject that denies, reverses or
        // moves it counts however few of the numbers it has. Where the claim itself says "not",
        // almost every sentence differs from it, so only the close ones count.
        const turns = !wanted.denies && !best.denies && (wanted.effect || best.effect) && sameSubject(item);
        const weight = close || turns ? contrast(of, wanted, best) : 0;
        return weight ? [{ item, weight }] : [];
      })
      .sort((a, b) => b.weight - a.weight || b.item.value - a.item.value);
    for (const { item } of against.slice(0, 2))
      if (result.every((chosen) => chosen.at.text !== item.at.text)) result.push(item);
  }
  // A sentence too long for one passage comes with its other parts.
  return result.flatMap(({ at }) =>
    at.whole === undefined ? [at] : all.filter((part) => part.page === at.page && part.whole === at.whole)
  );
}

/** The words of a query that are looked for. One Korean or Chinese letter can be a word, as 암. */
export function queryWords(query: string) {
  return [...new Set(query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(
    (word) => word.length > 1 || /[\p{N}\p{Script=Hangul}\p{Script=Han}]/u.test(word)
  );
}

/** Sentences matching any of the agent's search phrases, best first. */
export function search(queries: string[], pages: PageText[], count = 3): Stretch[] {
  const wanted = queries.flatMap((query) => {
    const phrase = query.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
    const words = queryWords(query);
    return words.length ? [{ phrase, words }] : [];
  });
  const end = referencesStart(pages);
  const scored: { at: Stretch; value: number; index: number }[] = [];
  let index = 0;
  for (const page of pages)
    for (const at of sentences(page)) {
      if (end && (at.page > end.page || (at.page === end.page && at.lo >= end.lo))) break;
      const text = at.text.normalize('NFKC').toLowerCase();
      let value = 0;
      for (const { phrase, words } of wanted) {
        const hits = words.filter((word) => text.includes(word)).length;
        if (hits * 2 >= words.length)
          value = Math.max(value, hits + (text.includes(phrase) ? words.length : 0) - at.text.length / 2000);
      }
      if (value > 0) scored.push({ at, value, index: index++ });
    }
  scored.sort((a, b) => b.value - a.value || a.index - b.index);
  return scored.slice(0, count).map((item) => item.at);
}

/** The sentences just before and after a passage on its page. */
export function around(page: PageText, lo: number, hi: number): Stretch[] {
  const all = sentences(page);
  const before = all.filter((at) => at.hi <= lo).slice(-2);
  const after = all.filter((at) => at.lo >= hi).slice(0, 2);
  return [...before, ...after];
}

/** Page text from an offset, cut at sentence ends and section boundaries, so the agent can
 *  read on. next is past everything returned. */
export function excerpt(page: PageText, start = 0, sections: { page: number; lo: number; hi: number }[] = []) {
  const rest = sentences(page).filter((at) => at.hi > start);
  if (!rest.length) return null;
  const lo = Math.max(start, rest[0]!.lo);
  let hi = Math.min(rest[0]!.hi, lo + QUOTE_MAX);
  for (const at of rest.slice(1)) {
    if (at.hi - lo > QUOTE_MAX) break;
    hi = at.hi;
  }
  const next = rest.find((at) => at.hi > hi);
  const cuts = sections
    .filter((range) => range.page === page.page)
    .flatMap((range) => [range.lo, range.hi])
    .filter((at) => at > lo && at < hi);
  const edges = [lo, ...[...new Set(cuts)].sort((a, b) => a - b), hi];
  const parts = edges.slice(1).flatMap((to, i): Stretch[] => {
    const slice = page.raw.slice(edges[i]!, to);
    const from = edges[i]! + slice.length - slice.trimStart().length;
    const end = from + slice.trim().length;
    return end > from
      ? [{ page: page.page, lo: from, hi: end, text: normalizedText(page.raw.slice(from, end)).text.trim() }]
      : [];
  });
  return { parts, next: next === undefined ? undefined : Math.max(next.lo, hi) };
}
