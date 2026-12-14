// Pure helpers for Chumash / Mishnayos / Gemara texts (testable with node).
// A text: {id, kind, title, heTitle, segments:[{n, he}], hebrew:{license...}, translations:[{id, name, license, segments:[...]}], commentaries:[...]}
// Words are addressed as "segment:word" (both 0-based), e.g. "0:2" is the third word of the first pasuk.

export const KIND_LABELS = {chumash: "Chumash", mishna: "Mishnayos", gemara: "Gemara"};
// The kinds a teacher can choose for now. Mishnayos and Gemara are hidden while we focus on Chumash: add them back here.
// (Assignments that already use them still open.)
export const SHOWN_KINDS = ["chumash"];
export const LICENSE_CHOICES = ["My own translation (school use)", "Public Domain", "CC-BY", "CC-BY-SA", "CC-BY-NC", "Used with permission", "Other (describe in source)"];

// Words of a Hebrew text. Words joined by a maqaf (־) are two words (וַיְהִי־אוֹר is וַיְהִי־ and אוֹר): the maqaf stays on
// the first one, and joinWords puts them back together without a space.
export const words = text => String(text ?? "").split(/\s+/).flatMap(t => t.split(/(?<=־)/)).filter(Boolean);
export const joinWords = list => list.reduce((out, w, i) => out + (i && !/־$/.test(list[i - 1]) ? " " : "") + w, "");
export const wordId = (seg, i) => `${seg}:${i}`;
export function parseWordId(id) { const [s, w] = String(id).split(":").map(Number); return {seg: s, word: w}; }

// All word ids of a text range [from, to] (segment indexes, inclusive), in reading order.
export function wordList(text, from = 0, to = text.segments.length - 1) {
  const out = [];
  for (let s = from; s <= to && s < text.segments.length; s++) words(text.segments[s].he).forEach((w, i) => out.push({id: wordId(s, i), seg: s, i, text: w}));
  return out;
}
export const wordOrder = list => new Map(list.map((w, i) => [w.id, i]));

// Hebrew letters only (no nekudos, trope or punctuation) — for comparing answers and for matching.
export const bare = s => String(s ?? "").normalize("NFD").replace(/[֑-ׇ]/g, "").replace(/[^א-תa-z0-9 ]/gi, "").trim();

// Split a commentary piece into its dibur hamaschil (the quoted opening words) and the rest.
export function splitDibur(he) {
  const m = /^(.{1,80}?)(?:\s[–-]\s|\.\s)(.*)$/s.exec(String(he ?? ""));
  return m ? {dibur: m[1].trim(), rest: m[2].trim()} : {dibur: "", rest: String(he ?? "").trim()};
}

// Clean a teacher-loaded or edited translation: one string per segment, same count as the Hebrew.
export function normalizeTranslation(input, segmentCount) {
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) throw new Error("Give the translation a name.");
  const license = String(input.license ?? "").trim();
  if (!license) throw new Error("Say what license or permission the translation has.");
  let segs = Array.isArray(input.segments) ? input.segments : String(input.text ?? "").split(/\r?\n/);
  segs = segs.map(s => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 4000));
  if (!Array.isArray(input.segments)) while (segs.length && !segs.at(-1)) segs.pop();
  if (segs.length > segmentCount) throw new Error(`This text has ${segmentCount} parts but the translation has ${segs.length} lines. Put one line per part.`);
  while (segs.length < segmentCount) segs.push("");
  if (!segs.some(Boolean)) throw new Error("The translation is empty.");
  return {name: name.slice(0, 120), publisher: String(input.publisher ?? "").trim().slice(0, 200), license: license.slice(0, 120),
    source: String(input.source ?? "").trim().slice(0, 300), language: input.language || "en", based_on: input.based_on ?? null, segments: segs};
}

// Who gets credit, as shown under the text.
export function attribution(t) {
  const lic = t.license_url ? {text: t.license, url: t.license_url} : {text: t.license, url: null};
  return {name: t.name ?? t.versionTitle, by: t.publisher || null, license: lic, source: t.source || null, sefaria: t.sefaria_url || null,
    adapted: t.based_on ? "Edited by the teacher from the original" : null};
}

// Range label like "1:3–5" for a Chumash selection.
export function rangeLabel(text, from, to) {
  const a = text.segments[from]?.n, b = text.segments[to]?.n;
  return a === b ? `${a}` : `${a}–${b}`;
}

// ---------- line by line ----------
// How a text assignment is laid out: one column (default) or line by line; the translation shown, hidden, or as
// blank lines the teacher fills in during the lesson. Older assignments only have show_translation.
export const TEXT_LAYOUTS = {chumash: "Like a Chumash: the pesukim run together, the translation beside them", column: "One column", flow: "Paragraph (pesukim run together, like a printed page)", lines: "Line by line"};
export const TRANSLATION_MODES = {shown: "Show the translation", hidden: "Hide the translation", fill: "Blank lines: I fill in the translation during the lesson"};
export function textOptions(source = {}) {
  return {layout: TEXT_LAYOUTS[source.layout] ? source.layout : "column",
    translation: TRANSLATION_MODES[source.translation] ? source.translation : source.show_translation ? "shown" : "hidden"};
}
// Where a line ends: Chumash at the main dividing trope (etnachta, zakef, segol, shalshelet; tipcha or revia in a
// long phrase); Mishnayos and Gemara at punctuation. Returns [[first word index, last word index], ...] for a segment.
const MAIN_STOPS = /[֑֒֓֔֕]/, MINOR_STOPS = /[֖֗]/, PUNCT = /[.,:;?!׃]["'”’)\]]*$/;
export function phrases(he, kind = "chumash", {max = 9} = {}) {
  const ws = words(he), out = [];
  let start = 0;
  ws.forEach((w, i) => {
    const len = i - start + 1, last = i === ws.length - 1;
    const end = last || (kind === "chumash" ? MAIN_STOPS.test(w) || (len >= 5 && MINOR_STOPS.test(w)) : PUNCT.test(w)) || len >= max + 3;
    if (end && (len >= 2 || last)) { out.push([start, i]); start = i + 1; }
  });
  // A one-word last line joins the line before it.
  if (out.length > 1 && out.at(-1)[1] === out.at(-1)[0]) { const [, e] = out.pop(); out.at(-1)[1] = e; }
  return out;
}

// The rows of a pasuk in the translation table: the teacher's own split (source.splits[seg] = word indexes that start
// a new row, e.g. from an imported teichen table) or the trope phrases. Returns [[first, last], ...] like phrases().
export function textRows(he, kind, splits) {
  const n = words(he).length;
  if (!Array.isArray(splits) || !n) return phrases(he, kind);
  const starts = [...new Set([0, ...splits.filter(i => Number.isInteger(i) && i > 0 && i < n)])].sort((a, b) => a - b);
  return starts.map((s, k) => [s, (starts[k + 1] ?? n) - 1]);
}
// Split a row at a word (it starts a new row), or join it to the row before when it already starts one.
export function toggleSplit(he, kind, splits, wordIndex) {
  const starts = textRows(he, kind, splits).map(r => r[0]);
  if (wordIndex <= 0) return starts.slice(1);
  return (starts.includes(wordIndex) ? starts.filter(s => s !== wordIndex) : [...starts, wordIndex]).filter(s => s > 0).sort((a, b) => a - b);
}
// When rows change, keep each filled-in translation on the row that starts at the same word.
export function remapFills(fills, seg, before, after) {
  const out = {...fills}, byStart = new Map();
  before.forEach(([a], pi) => { const k = `${seg}.${pi}`; if (k in out) { byStart.set(a, out[k]); delete out[k]; } });
  after.forEach(([a], pi) => { if (byStart.has(a)) out[`${seg}.${pi}`] = byStart.get(a); });
  return out;
}

// Hebrew numbers for pasuk and perek numbers (1 → א, 15 → טו, 16 → טז).
const ONES = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"], HUNDREDS = ["", "ק", "ר", "ש", "ת"];
// An assignment's name in Hebrew: the sefer and perek with the pesukim in Hebrew numbers ("שמות ד, יח–כא").
export function hebrewTitle(t, from, to) {
  const part = t.kind !== "gemara" && (from > 0 || to < t.segments.length - 1);
  if (!part) return t.heTitle || t.title;
  const n = i => /^\d+$/.test(String(t.segments[i]?.n)) ? hebNum(t.segments[i].n) : String(t.segments[i]?.n ?? "");
  return `${t.heTitle || t.title}, ${n(from)}${to > from ? `–${n(to)}` : ""}`;
}
export function hebNum(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n <= 0 || n >= 500) return String(n);
  const h = HUNDREDS[Math.floor(n / 100)], r = n % 100;
  return h + (r === 15 ? "טו" : r === 16 ? "טז" : TENS[Math.floor(r / 10)] + ONES[r % 10]);
}

// Teichen lines ({words: ["seg:i", ...]}) as a row split for the translation table: {seg: [word indexes that start a row]}.
export function splitsFromLines(lines) {
  const out = {};
  for (const l of lines) {
    const first = l.words?.[0]; if (!first) continue;
    const [seg, i] = first.split(":").map(Number);
    out[seg] ??= [];
    if (i > 0) out[seg].push(i);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a - b);
  return out;
}

// ---------- pesukim: where the teacher is up to, and one pasuk at a time ----------
// The pesukim of one perek (text) that the teacher's assignments already have, drafts too, and the next one to do.
// assignments: the teacher's library. Returns {done: [segment indices], next: index or null, last: the assignment that
// reaches furthest (for "your last assignment had…")}.
export function perekProgress(assignments, textId, count, exceptId = null) {
  const done = new Set();
  let last = null, lastTo = -1;
  for (const a of assignments ?? []) {
    const s = a?.source;
    if (!s || s.kind !== "text" || s.text_id !== textId || (exceptId && a.id === exceptId)) continue;
    const from = Math.max(0, +s.from || 0), to = Math.min(count - 1, s.to == null ? count - 1 : +s.to);
    for (let i = from; i <= to; i++) done.add(i);
    if (to > lastTo) { lastTo = to; last = a; }
  }
  const next = lastTo + 1 < count ? lastTo + 1 : null;
  return {done: [...done].sort((x, y) => x - y), next, last};
}
// "Next 4": the range [from, to] of the next n pesukim (clipped to the perek).
export const nextRange = (next, n, count) => [next, Math.min(count - 1, next + n - 1)];
// An item's pesukim (segment indices), when the teacher set them for it; else null (the whole passage).
export const itemSegs = item => Array.isArray(item?.segs) && item.segs.length ? item.segs : null;
// "pasuk 6", "pesukim 6–7", "pesukim 6, 8".
export function segsLabel(segs, text = null) {
  if (!segs?.length) return "";
  const n = i => text?.segments?.[i]?.n ?? i + 1;
  const list = [...segs].sort((a, b) => a - b);
  if (list.length === 1) return `pasuk ${n(list[0])}`;
  const run = list.every((x, i) => !i || x === list[i - 1] + 1);
  return `pesukim ${run ? `${n(list[0])}–${n(list.at(-1))}` : list.map(n).join(", ")}`;
}
// One pasuk at a time: what a student may work on. Items with pesukim open one pasuk at a time (the first pasuk that
// still has an unanswered question); items without pesukim are always open. Returns {current, openTo, locked(item)}:
// current = that pasuk (null when everything is open), openTo = the last pasuk of the text he may see.
export function pasukGate(items, answers, isAnswered) {
  let current = Infinity;
  for (const it of items ?? []) { const segs = itemSegs(it); if (segs && !isAnswered(it, answers?.[it.id] ?? {})) current = Math.min(current, Math.min(...segs)); }
  if (current === Infinity) return {current: null, openTo: Infinity, locked: () => false};
  const locked = it => { const segs = itemSegs(it); return !!segs && Math.min(...segs) > current; };
  let openTo = current;
  for (const it of items ?? []) { const segs = itemSegs(it); if (segs && !locked(it)) openTo = Math.max(openTo, ...segs); }
  return {current, openTo, locked};
}
