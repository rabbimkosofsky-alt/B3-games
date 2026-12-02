// Live class whiteboard (pure rules, testable with node). Modeled on Simcha Cohen's Class Pointer (B3-games
// class-pointer-prototype): the teacher decides who may point and who may draw: Nobody, Selected students or Everyone,
// and the rule is checked where the change arrives, not only in the student's buttons. Added for the Classroom:
// a separate Text permission (selecting words of a text), "choose a student to select words", translations filled in
// on the board, and sending those translations into an existing assignment.
import {textRows, words, wordId} from "./texts.mjs";

export const LIVE_TOOLS = {pointer: "Pointer", draw: "Drawing", text: "Select words in the text"};
export const POLICIES = {nobody: "Nobody", selected: "Selected students", everyone: "Everyone"};
export const LIMITS = {marksPerStudent: 150, wordsPerStudent: 120, pointerPerSecond: 20};
export const STUDENT_COLORS = ["#2563eb", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#dc2626", "#4f46e5", "#059669", "#c026d3", "#0d9488"];

export const defaultPermissions = () => ({pointer: "nobody", draw: "nobody", text: "nobody", selected: {pointer: [], draw: [], text: []}});
export function cleanPermissions(p = {}) {
  const out = defaultPermissions();
  for (const t of Object.keys(LIVE_TOOLS)) {
    if (POLICIES[p[t]]) out[t] = p[t];
    out.selected[t] = [...new Set((p.selected?.[t] ?? []).filter(x => typeof x === "string"))].slice(0, 200);
  }
  return out;
}
// May this student use this tool now? A "turn" (the teacher chose one student to select words) also allows text.
export function allowed(session, studentId, tool) {
  if (!session || session.status !== "open" || !studentId) return false;
  if (tool === "text" && session.turn?.student_id === studentId) return true;
  const p = cleanPermissions(session.permissions);
  return p[tool] === "everyone" || (p[tool] === "selected" && p.selected[tool].includes(studentId));
}
// The same color for a student on every screen (students do not see the class list, so it comes from the id alone).
export const colorFor = studentId => {
  let h = 0;
  for (const c of String(studentId)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return STUDENT_COLORS[h % STUDENT_COLORS.length];
};
// A pointer message: finite numbers between 0 and 1 (positions on the board).
export const cleanPoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? {x: p.x, y: p.y} : null;
// A student's selected words: word ids of the board's text only, no repeats, within the limit.
export function cleanWords(list, text, from, to) {
  if (!text) return [];
  const ok = new Set();
  for (let s = from; s <= to && s < text.segments.length; s++) words(text.segments[s].he).forEach((_, i) => ok.add(wordId(s, i)));
  return [...new Set((list ?? []).filter(id => ok.has(id)))].slice(0, LIMITS.wordsPerStudent);
}

// ---------- translations filled in on the board ----------
// Fills are keyed "seg" (one line per pasuk, older boards) or "seg.row" (a row of the translation table, split as
// in splits[seg]). Each becomes {key, words, text}.
export function fillsAsWords(fills = {}, text, splits = {}) {
  const out = [];
  for (const [key, value] of Object.entries(fills)) {
    const v = String(value ?? "").trim();
    if (!v) continue;
    const [seg, pi] = key.split(".").map(Number);
    const he = text.segments[seg]?.he;
    if (he == null) continue;
    const all = words(he).map((_, i) => wordId(seg, i));
    if (Number.isNaN(pi) || pi === undefined) { out.push({key, words: all, text: v}); continue; }
    const p = textRows(he, text.kind, splits?.[seg])[pi];
    if (p) out.push({key, words: all.slice(p[0], p[1] + 1), text: v});
  }
  return out;
}
// Put the board's translations into an assignment on the same text, so students have them when they do it:
//  - a teichen question: each line left blank gets the translations of the board lines inside it;
//  - the assignment's own blank translation lines (text material with "blank lines"): the same lines.
// Lines that already have a translation are kept unless overwrite is on. Returns {assignment, lines, fills}.
export function pushTranslations(assignment, boardSource, text, {overwrite = false} = {}) {
  const a = structuredClone(assignment);
  const from = fillsAsWords(boardSource?.fills, text, boardSource?.splits);
  // The board lines that go into a line of words: those inside it, or else one that covers all of it.
  const into = ws => {
    const inside = new Set(ws), parts = from.filter(f => f.words.every(w => inside.has(w)));
    return parts.length ? parts : from.filter(f => ws.every(w => f.words.includes(w))).slice(0, 1);
  };
  let lines = 0, fills = 0;
  if (!from.length || a.source?.kind !== "text" || a.source.text_id !== boardSource.text_id) return {assignment: a, lines, fills};
  for (const item of a.items ?? []) {
    if (item.type !== "teichen") continue;
    for (const line of item.config?.lines ?? []) {
      if (line.given && !overwrite) continue;
      const use = into(line.words);
      if (!use.length) continue;
      line.given = use.map(f => f.text).join(" ");
      lines++;
    }
  }
  const src = a.source;
  // The assignment's own translation table (blank lines), row by row as the assignment splits it.
  if (src.translation === "fill") {
    src.fills = {...(src.fills ?? {})};
    for (let seg = src.from ?? 0; seg <= (src.to ?? text.segments.length - 1) && seg < text.segments.length; seg++) {
      textRows(text.segments[seg].he, text.kind, src.splits?.[seg]).forEach(([a0, b0], pi) => {
        const key = `${seg}.${pi}`;
        if (!overwrite && String(src.fills[key] ?? (pi === 0 ? src.fills[seg] : "") ?? "").trim()) return;
        const ws = []; for (let i = a0; i <= b0; i++) ws.push(wordId(seg, i));
        const use = into(ws);
        if (!use.length) return;
        src.fills[key] = use.map(f => f.text).join(" ");
        fills++;
      });
    }
  }
  return {assignment: a, lines, fills};
}
