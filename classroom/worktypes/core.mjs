// Work types: definitions, answer keys and automatic grading (pure; tested with node).
// An item on an assignment: {id, type, prompt, config, key}. A student's answer: submission.answers[item.id].
// Word ids are "segment:word" from texts.mjs. Spans: {cat, words:[wordId...]} (contiguous, in reading order).
import {bare} from "../texts.mjs";

export const TYPES = {
  typed: {label: "Typed answer", icon: "✍️", needsText: false, hint: "A question the student answers in words"},
  select: {label: "Questions: select the words", icon: "🔢", needsText: true, hint: "Student selects the words that answer each question"},
  quote: {label: "Quote and narration", icon: "💬", needsText: true, hint: "Student marks which words are a quote and which are narration"},
  amdat: {label: "Amdat (Mishnayos)", icon: "📋", needsText: false, hint: "אומר · מקרה · דין · טעם table"},
  wordbox: {label: "Wordboxes", icon: "🔤", needsText: true, hint: "Break a word into its parts and meanings"},
  rashi: {label: "Rashi", icon: "📖", needsText: true, hint: "Mark Rashi's question, answers and proof"},
  trope: {label: "Marking trope", icon: "🎵", needsText: true, hint: "Circle connected words and mark the stops"}
};

export const QUOTE_CATS = [{id: "quote", label: "Quote", color: "#f9a8d4"}, {id: "narration", label: "Narration", color: "#93c5fd"}];
export const SPEAKER_ICONS = {boy: "👦", girl: "👧", man: "👨", woman: "👩"};
export const RASHI_CATS = [{id: "question", label: "Question", color: "#7c3aed"}, {id: "answer1", label: "Answer 1", color: "#059669"},
  {id: "answer2", label: "Answer 2", color: "#0284c7"}, {id: "answer3", label: "Answer 3", color: "#d97706"}, {id: "proof", label: "Proof", color: "#dc2626"}];
export const AMDAT_COLS = [{id: "omer", he: "אומר", en: "Who says it"}, {id: "mikre", he: "מקרה", en: "Case"}, {id: "din", he: "דין", en: "Ruling"}, {id: "taam", he: "טעם", en: "Reason"}];
export const QUESTION_COLORS = ["#1d4ed8", "#c2410c", "#15803d", "#7e22ce", "#be123c", "#0e7490", "#a16207", "#4338ca"];

// ---------- spans ----------
export const wordsOf = (spans, cat) => new Set((spans ?? []).filter(s => cat == null || s.cat === cat).flatMap(s => s.words));
// Category of each word (later spans win).
export function catByWord(spans) { const m = new Map(); for (const s of spans ?? []) for (const w of s.words) m.set(w, s.cat); return m; }
// Add a span; words already in another span of this list are taken out of it (a word has one category per item).
export function addSpan(spans, span) {
  const taken = new Set(span.words);
  const rest = (spans ?? []).map(s => ({...s, words: s.words.filter(w => !taken.has(w))})).filter(s => s.words.length);
  return [...rest, {cat: span.cat, words: [...span.words], ...(span.speaker ? {speaker: span.speaker} : {})}];
}
export function removeWord(spans, wordId) {
  const out = [];
  for (const s of spans ?? []) {
    const i = s.words.indexOf(wordId);
    if (i < 0) { out.push(s); continue; }
    // Removing a word from the middle splits the span in two.
    for (const part of [s.words.slice(0, i), s.words.slice(i + 1)]) if (part.length) out.push({...s, words: part});
  }
  return out;
}
// Words from a to b inclusive in reading order (ids from an ordered list).
export function range(order, a, b) {
  const i = order.indexOf(a), j = order.indexOf(b);
  if (i < 0 || j < 0) return [];
  return order.slice(Math.min(i, j), Math.max(i, j) + 1);
}

function f1(student, key) {
  if (!key.size) return student.size ? 0 : 1;
  let hit = 0; for (const w of student) if (key.has(w)) hit++;
  if (!hit) return 0;
  const p = hit / student.size, r = hit / key.size;
  return 2 * p * r / (p + r);
}
// Partial credit for one marked part: exact = 1, mostly right = ½, otherwise 0.
export const spanCredit = (student, key) => { const f = f1(student, key); return f === 1 ? 1 : f >= 0.5 ? 0.5 : 0; };

// "Select the words that answer…": the teacher's words are mandatory; optional words (key spans of `${qid}:opt`)
// may be chosen or not; any other word is wrong. Right = every mandatory word and nothing wrong. "Grade easy" lets
// up to 2 mistakes (a mandatory word missing or a wrong word added) still be right. Otherwise mostly right is ½.
export const optionalCat = qid => qid + ":opt";
export const EASY_MISTAKES = 2;
export function selectMistakes(student, mandatory, optional = new Set()) {
  let wrong = 0, missing = 0;
  for (const w of student) if (!mandatory.has(w) && !optional.has(w)) wrong++;
  for (const w of mandatory) if (!student.has(w)) missing++;
  return {wrong, missing, total: wrong + missing};
}
export function selectCredit(student, mandatory, optional = new Set(), easy = false) {
  const m = selectMistakes(student, mandatory, optional);
  if (m.total === 0 || (easy && m.total <= EASY_MISTAKES)) return 1;
  return spanCredit(new Set([...student].filter(w => !optional.has(w))), mandatory) ? 0.5 : 0;
}

// ---------- typed answers ----------
export const keywordList = s => (Array.isArray(s) ? s : String(s ?? "").split(/[,\n]/)).map(x => x.trim()).filter(Boolean);
const norm = s => bare(String(s ?? "").toLowerCase()).replace(/\s+/g, " ").trim();
// Suggested credit for a typed answer (the teacher reviews every typed answer).
export function typedCredit(answer, {keywords, answer: model} = {}) {
  const a = norm(answer);
  if (!a) return 0;
  const kws = keywordList(keywords).map(norm).filter(Boolean);
  if (kws.length) return kws.filter(k => a.includes(k)).length / kws.length;
  if (model && norm(model)) return a === norm(model) ? 1 : 0;
  return 0;
}

// ---------- graphemes and wordbox suggestion ----------
const TROPE = /[֑-ֽ֯]/g;
export const stripTrope = s => String(s ?? "").replace(TROPE, "").replace(/[׃׀.,:;?!׃]/g, "");
// A letter with its nekudos as one tile.
export function graphemes(word) {
  const out = [];
  for (const ch of stripTrope(word).replace(/־/g, "")) {
    if (/[א-ת]/.test(ch) || !out.length) out.push(ch); else out[out.length - 1] += ch;
  }
  return out.filter(g => /[א-ת]/.test(g));
}
const PREFIX = {"ו": "and", "ה": "the", "ב": "in", "כ": "like", "ל": "to", "מ": "from", "ש": "that"};
const SUFFIXES = [["יהם", ["י", "הם"], ["S", "their"]], ["יהן", ["י", "הן"], ["S", "their"]], ["יכם", ["י", "כם"], ["S", "your"]], ["ינו", ["י", "נו"], ["S", "our"]],
  ["יה", ["י", "ה"], ["S", "her"]], ["יו", ["י", "ו"], ["S", "his"]], ["יך", ["י", "ך"], ["S", "your"]], ["הם", ["הם"], ["their"]], ["כם", ["כם"], ["your"]],
  ["נו", ["נו"], ["our"]], ["ים", ["ים"], ["S"]], ["ות", ["ות"], ["S"]]];
// Rule-based stand-in for the scope doc's "AI guess": prefixes and suffixes only. The teacher always edits and confirms.
export function suggestWordbox(word) {
  const g = graphemes(word), letters = g.map(x => x[0]);
  const parts = [], meanings = [];
  let start = 0, end = g.length;
  while (start < 2 && end - start > 3 && PREFIX[letters[start]]) { parts.push(g[start]); meanings.push(PREFIX[letters[start]]); start++; }
  const tail = [];
  const restBare = letters.slice(start, end).join("");
  for (const [suf, split, mean] of SUFFIXES) {
    if (restBare.length - suf.length >= 2 && restBare.endsWith(suf)) {
      let cut = end;
      const pieces = split.map(p => p.length).reverse().map(len => { const piece = g.slice(cut - len, cut).join(""); cut -= len; return piece; }).reverse();
      end = cut; tail.push(...pieces.map((p, i) => [p, mean[i]]));
      break;
    }
  }
  parts.push(g.slice(start, end).join("")); meanings.push("");
  for (const [p, m] of tail) { parts.push(p); meanings.push(m); }
  return {parts, meanings, whole: "", suggested: true};
}
// Letters offered to the student: the word's own tiles plus a few extra letters, shuffled (seeded so it is stable).
export function wordboxTiles(word, extra = 3, seed = 1) {
  let x = seed >>> 0 || 1; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  const own = graphemes(word);
  const pool = "אבגדהוזחטיכלמנסעפצקרשת".split("").filter(l => !own.some(g => g[0] === l));
  const extras = Array.from({length: Math.max(0, Math.min(8, extra))}, () => pool.splice(Math.floor(rnd() * pool.length), 1)[0]).filter(Boolean);
  const tiles = [...own.map((t, i) => ({id: `t${i}`, t})), ...extras.map((t, i) => ({id: `x${i}`, t}))];
  for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  return tiles;
}

// ---------- trope ----------
// Disjunctive accents (stops), from strongest. Level 1: sof pasuk + etnachta. Level 2: + segol, shalshelet, zakef, tipcha, revia. Level 3: every disjunctive.
const LEVELS = {1: /[֑]/, 2: /[֑֖֒֓֔֕֗]/, 3: /[֑-֭֮֡]/};
export const TROPE_LEVELS = {1: "Sof pasuk and etnachta", 2: "Main stops (+ zakef, segol, shalshelet, tipcha, revia)", 3: "Every disjunctive accent", mine: "My trope (my account settings)"};
// The stopping trope (disjunctive accents) a teacher can choose for his account. Sof pasuk always stops.
export const TROPE_MARKS = [
  {id: "etnachta", he: "אתנחתא", en: "Etnachta", ch: "\u0591"}, {id: "segol", he: "סגול", en: "Segol", ch: "\u0592"},
  {id: "shalshelet", he: "שלשלת", en: "Shalshelet", ch: "\u0593"}, {id: "zakef_katan", he: "זקף קטן", en: "Zakef katan", ch: "\u0594"},
  {id: "zakef_gadol", he: "זקף גדול", en: "Zakef gadol", ch: "\u0595"}, {id: "tipcha", he: "טפחא", en: "Tipcha", ch: "\u0596"},
  {id: "revia", he: "רביע", en: "Revia", ch: "\u0597"}, {id: "zarka", he: "זרקא", en: "Zarka", ch: "\u0598\u05AE"},
  {id: "pashta", he: "פשטא", en: "Pashta", ch: "\u0599"}, {id: "yetiv", he: "יתיב", en: "Yetiv", ch: "\u059A"},
  {id: "tevir", he: "תביר", en: "Tevir", ch: "\u059B"}, {id: "geresh", he: "גרש", en: "Geresh", ch: "\u059C\u059D"},
  {id: "gershayim", he: "גרשיים", en: "Gershayim", ch: "\u059E"}, {id: "pazer", he: "פזר", en: "Pazer", ch: "\u05A1"},
  {id: "karnei_para", he: "קרני פרה", en: "Karnei para", ch: "\u059F"}, {id: "telisha_gedola", he: "תלישא גדולה", en: "Telisha gedola", ch: "\u05A0"}
];
export const DEFAULT_TROPE_MARKS = ["etnachta", "segol", "shalshelet", "zakef_katan", "zakef_gadol", "tipcha", "revia"];
// A trope question's rule: its level (1–3), or "mine" with the marks the teacher chose (config.marks).
function tropeRule(level) {
  if (level && typeof level === "object") {
    if (level.level === "mine") { const chs = TROPE_MARKS.filter(m => (level.marks ?? DEFAULT_TROPE_MARKS).includes(m.id)).map(m => m.ch).join("");
      return chs ? new RegExp(`[${chs}]`) : null; }
    level = +level.level || 2;
  }
  return LEVELS[level] ?? LEVELS[2];
}
// Suggested key from the trope marks: stops after words with a disjunctive accent, and the words between stops grouped.
export function suggestTrope(wordItems, level = 2) {
  const rule = tropeRule(level), stops = [], groups = [];
  let cur = [];
  wordItems.forEach((w, i) => {
    cur.push(w.id);
    const last = i === wordItems.length - 1 || wordItems[i + 1].seg !== w.seg;
    // Pashta (U+0599) and the postpositive marks sit on the last letter; qadma (U+05A8) looks the same but connects. Sefaria's text distinguishes them.
    if (last || rule?.test(w.text)) { stops.push(w.id); if (cur.length) groups.push({cat: "group", words: cur}); cur = []; }
  });
  return {stops, groups};
}

// ---------- grading ----------
// Returns {earned, possible, review} — review: points that wait for the teacher (typed answers).
export function gradeItem(item, answer = {}) {
  const key = item.key ?? {}, cfg = item.config ?? {};
  switch (item.type) {
    case "typed": {
      const r = typedCredit(answer.text, key);
      return {earned: r, possible: 1, review: true, parts: [{label: "Answer", earned: r, possible: 1, review: true}]};
    }
    case "select": {
      const parts = (cfg.questions ?? []).map((q, i) => {
        const k = wordsOf(key.spans, q.id), opt = wordsOf(key.spans, optionalCat(q.id));
        return {label: `Question ${i + 1}`, earned: k.size ? selectCredit(wordsOf(answer.spans, q.id), k, opt, q.easy === true) : 0, possible: k.size ? 1 : 0};
      });
      return sum(parts);
    }
    case "rashi": {
      const parts = RASHI_CATS.map(c => ({c, k: wordsOf(key.spans, c.id)})).filter(p => p.k.size)
        .map(({c, k}) => ({label: c.label, earned: spanCredit(wordsOf(answer.spans, c.id), k), possible: 1}));
      return sum(parts);
    }
    case "quote": {
      const mine = catByWord(answer.spans);
      const parts = (key.spans ?? []).map((s, i) => ({label: `${s.cat === "quote" ? "Quote" : "Narration"} ${i + 1}`,
        earned: s.words.filter(w => mine.get(w) === s.cat).length / s.words.length, possible: 1}));
      return sum(parts);
    }
    case "trope": {
      const mineStops = new Set(answer.stops ?? []), keyStops = new Set(key.stops ?? []);
      const extra = [...mineStops].filter(w => !keyStops.has(w)).length;
      const stopHits = [...keyStops].filter(w => mineStops.has(w)).length;
      const parts = [{label: "Stops", earned: Math.max(0, stopHits - extra * 0.5), possible: keyStops.size}];
      for (const [i, g] of (key.groups ?? []).entries()) {
        const set = new Set(g.words);
        const match = (answer.groups ?? []).some(a => a.words.length === set.size && a.words.every(w => set.has(w)));
        parts.push({label: `Group ${i + 1}`, earned: match ? 1 : 0, possible: 1});
      }
      return sum(parts.filter(p => p.possible));
    }
    case "wordbox": {
      const parts = [];
      for (const box of key.boxes ?? []) {
        const a = answer.boxes?.[box.word] ?? {};
        box.parts.forEach((p, i) => parts.push({label: `${box.text}: part ${i + 1}`, earned: bare(stripTrope((a.parts?.[i] ?? []).map(t => t?.t ?? t).join(""))) === bare(stripTrope(p)) ? 1 : 0, possible: 1}));
        box.meanings.forEach((m, i) => parts.push({label: `${box.text}: meaning ${i + 1}`, earned: typedCredit(a.meanings?.[i], {answer: m, keywords: box.keywords?.[i]}), possible: 1, review: true}));
        parts.push({label: `${box.text}: whole word`, earned: typedCredit(a.whole, {answer: box.whole, keywords: box.wholeKeywords}), possible: 1, review: true});
      }
      return sum(parts);
    }
    case "amdat": {
      const parts = [];
      (key.cells ?? []).forEach((row, r) => row.forEach((cell, c) => {
        if (!cell?.text && !keywordList(cell?.keywords).length) return;
        parts.push({label: `Row ${r + 1} ${AMDAT_COLS[c].he}`, earned: typedCredit(answer.cells?.[r]?.[c], {answer: cell.text, keywords: cell.keywords}), possible: 1, review: true});
      }));
      return sum(parts);
    }
    default: {
      const g = extraGraders[item.type];
      return g ? g(item, answer) : {earned: 0, possible: 0, review: false, parts: []};
    }
  }
}
// Later work types register their graders here.
export const extraGraders = {};
function sum(parts) {
  return {earned: parts.reduce((t, p) => t + p.earned, 0), possible: parts.reduce((t, p) => t + p.possible, 0), review: parts.some(p => p.review), parts};
}

// A question's name: its kind, or for a wordbox its word ("Wordbox: וַיֹּאמֶר"; no word yet: chosen later).
export function questionTitle(item) {
  if (item?.type === "wordbox") {
    // The words are in the config (students' copies have no key).
    const boxes = item.config?.words?.length ? item.config.words : item.key?.boxes ?? [];
    if (boxes.length === 1) return `Wordbox: ${boxes[0].text}`;
    if (!boxes.length) return "Wordbox (word chosen later)";
  }
  return TYPES[item?.type]?.label ?? item?.type ?? "";
}

// One answer's fingerprint: two students with the same answer get the same string (words in any order, typed text
// without extra spaces, any letter case). The teacher's mark for an answer (item.verdicts[sig]) goes to all of them.
export function answerSig(item, a) {
  if (!a || typeof a !== "object") return "";
  const t = s => stripTrope(String(s ?? "")).replace(/\s+/g, " ").trim().toLowerCase();
  const spans = s => (s ?? []).filter(x => x?.words?.length).map(x => `${x.cat}:${[...x.words].sort().join(",")}`).sort();
  const out = {};
  if (a.text != null) out.text = t(a.text);
  if (a.spans) out.spans = spans(a.spans);
  if (a.stops) out.stops = [...a.stops].sort();
  if (a.groups) out.groups = spans(a.groups);
  if (a.boxes) out.boxes = Object.keys(a.boxes).sort().map(k => { const b = a.boxes[k] ?? {};
    return [k, (b.parts ?? []).map(p => (p ?? []).map(x => x?.t ?? x).join("")), (b.meanings ?? []).map(t), t(b.whole)]; });
  if (a.cells) out.cells = a.cells.map(r => (r ?? []).map(t));
  if (a.lines) out.lines = Object.keys(a.lines).sort().filter(k => t(a.lines[k])).map(k => [k, t(a.lines[k])]);
  for (const k of Object.keys(a).sort()) if (!(k in out)) out[k] = a[k];
  return JSON.stringify(out);
}
const hasAnswer = a => !!a && typeof a === "object" && Object.values(a).some(v => v != null && v !== "" && v !== false && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length));
const isPoints = x => x != null && x !== "" && Number.isFinite(+x);

// Whole assignment. overrides: {itemId: earnedPoints} the teacher gave this student. A question with no answer key yet
// is worth one point that waits for the teacher; his mark for an answer (item.verdicts) counts for every student with
// that same answer. A student's own override comes first.
export function gradeAll(items, answers = {}, overrides = {}) {
  const per = (items ?? []).map(item => {
    const a = answers[item.id] ?? {}, g0 = gradeItem(item, a);
    const g = g0.possible ? g0 : {...g0, earned: 0, possible: 1, review: true, nokey: true};
    const o = overrides?.[item.id], v = hasAnswer(a) ? item.verdicts?.[answerSig(item, a)] : undefined;
    const set = isPoints(o), bySame = !set && isPoints(v);
    const earned = set ? Math.max(0, Math.min(g.possible, +o)) : bySame ? Math.max(0, Math.min(g.possible, +v)) : g.earned;
    // overridden: the teacher gave the points (even when they are the same as the automatic ones, e.g. 0 for a typed
    // answer): the question is checked and no longer waits for review.
    return {id: item.id, type: item.type, ...g, auto: g.earned, earned, overridden: set || bySame, bySame, changed: earned !== g.earned};
  });
  const earned = per.reduce((t, p) => t + p.earned, 0), possible = per.reduce((t, p) => t + p.possible, 0);
  return {items: per, earned, possible, percent: possible ? Math.round(earned / possible * 100) : null, review: per.some(p => p.review && !p.overridden)};
}
