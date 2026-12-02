// Advanced work types (pure): Gemara flowchart, matching pictures / translations, mastery quiz.
import {extraGraders, wordsOf, catByWord, QUOTE_CATS} from "./core.mjs";
import {bare, words as splitWords, joinWords, wordId} from "../texts.mjs";

// Gemara Brura legend (permission to use its shapes and rules is in place, per the scope document).
export const FLOW = [
  {id: "opening", he: "פתיחה", label: "Opening", shape: "rect-thick", color: "#111827", text: "#fff", icon: "▬", cues: ["מתני", "תנו רבנן", "ת\"ר", "איתמר", "אמר מר", "תנן", "תניא"]},
  {id: "completion", he: "השלמה", label: "Completion", shape: "parallelogram", color: "#d4a017", text: "#111", icon: "▱", cues: ["תנן התם", "הכל מודים", "בשלמא", "גופא"]},
  {id: "clarify", he: "שאלת בירור", label: "Question: clarifying", shape: "hexagon", color: "#7e22ce", text: "#fff", icon: "⬡", cues: ["מאי טעמא", "מנלן", "מנא הני מילי", "מאי קראה", "במאי קמיפלגי", "היכי דמי", "מאי", "מאימתי"]},
  {id: "difficulty", he: "קושיה", label: "Question: difficulty", shape: "notched", color: "#1d4ed8", text: "#fff", icon: "⬢", cues: ["מיתיבי", "איתיביה", "מה נפשך", "מאי קסבר", "לימא כתנאי", "והא", "ולא"]},
  {id: "contradiction", he: "סתירה", label: "Question: contradiction", shape: "bowtie", color: "#9333ea", text: "#fff", icon: "⋈", cues: ["ורמינהו", "הא גופא קשיא", "וכללא הוא", "ורמינהי"]},
  {id: "explain", he: "תשובה מבארת", label: "Answer: explaining", shape: "circle", color: "#166534", text: "#fff", icon: "●", cues: ["דאמר קרא", "הכי קאמר", "צריכא", "אמר קרא"]},
  {id: "ukimta", he: "אוקימתא", label: "Answer: אוקימתא", shape: "ellipse", color: "#86efac", text: "#111", icon: "⬭", cues: ["הכא במאי עסקינן", "הא ר'", "לא קשיא", "כאן ב"]},
  {id: "support", he: "סיוע", label: "Support", shape: "trapezoid", color: "#2563eb", text: "#fff", icon: "⏢", cues: ["דתניא", "דייקא נמי", "שנאמר", "תניא נמי הכי"]},
  {id: "conclusion", he: "מסקנה", label: "Conclusion", shape: "triangle", color: "#ea580c", text: "#fff", icon: "▲", cues: ["והלכתא", "שמע מינה", "תיובתא", "קשיא"]}
];
export const FLOW_BY_ID = Object.fromEntries(FLOW.map(f => [f.id, f]));

// First guess at the flowchart (placeholder for the AI): start a new part at each cue phrase.
// wordItems: [{id, text}] in reading order. Returns key spans [{cat, words, label}].
export function guessFlowchart(wordItems) {
  const plain = wordItems.map(w => bare(w.text).replace(/["'״׳]/g, ""));
  const starts = [];
  for (let i = 0; i < wordItems.length; i++) {
    let best = null;
    for (const f of FLOW) for (const cue of f.cues) {
      const cw = bare(cue).replace(/["'״׳]/g, "").split(" ");
      if (cw.every((c, k) => (plain[i + k] ?? "").replace(/^ו/, "") === c.replace(/^ו/, "") || (k === 0 && plain[i] === c)) && (!best || cw.length > best.len)) best = {cat: f.id, len: cw.length};
    }
    if (best && (!starts.length || i - starts.at(-1).i >= 2)) starts.push({i, cat: best.cat});
  }
  if (!starts.length || starts[0].i > 0) starts.unshift({i: 0, cat: "opening"});
  return starts.map((s, n) => ({cat: s.cat, words: wordItems.slice(s.i, starts[n + 1]?.i ?? wordItems.length).map(w => w.id), label: `Part ${n + 1}`}));
}

// Mode "places shapes": a part is right only when the type AND the words are right; say which one is wrong.
export function gradeFlowchart(item, answer = {}) {
  const key = item.key?.spans ?? [];
  if (item.config?.mode === "drag") {
    const placed = answer.placed ?? {}, order = item.key?.order ?? [];
    const parts = key.map((k, i) => ({label: k.label || `Part ${i + 1}`, earned: order[i] && placed[i] === order[i] ? 1 : 0, possible: 1}));
    return finish(parts);
  }
  const mine = answer.spans ?? [];
  const parts = key.map((k, i) => {
    const kw = k.words.join(" ");
    const same = mine.find(s => s.words.join(" ") === kw);
    const overlapping = mine.filter(s => s.words.some(w => k.words.includes(w)));
    let earned = 0, note = "Not marked";
    if (same && same.cat === k.cat) { earned = 1; note = "Right"; }
    else if (same) note = `Words right, type wrong (should be ${FLOW_BY_ID[k.cat].label})`;
    else if (overlapping.some(s => s.cat === k.cat)) note = "Type right, words wrong";
    else if (overlapping.length) note = "Type and words wrong";
    return {label: `${k.label || `Part ${i + 1}`}: ${note}`, earned, possible: 1, note};
  });
  return finish(parts);
}
// What the student may see is rebuilt from the key whenever the teacher edits it, with opaque, shuffled ids,
// so the order of shapes, chunks or options never gives the answer away.
// Flowchart: config.shapes (type and label of each shape, in order), config.chunks (shuffled word chunks), key.order (chunk id per shape).
// Matching: key.pairs [{word, text, option: optionId}], config.words (in text order), config.options (shuffled [{id, label, image_file_id?}]).
export function syncConfig(item, textOf) {
  if (item.type === "flowchart") {
    const spans = item.key?.spans ?? [];
    const ids = spans.map((_, i) => "c" + hash(item.id + ":" + i + ":" + spans.length).toString(36));
    item.config.shapes = spans.map(s => ({cat: s.cat, label: s.label ?? ""}));
    item.config.chunks = shuffle(spans.map((s, i) => ({id: ids[i], text: joinWords(s.words.map(textOf))})), hash(item.id) + spans.length);
    item.key.order = ids;
  }
  if (item.type === "match_pictures" || item.type === "match_translations") {
    const pairs = item.key?.pairs ?? [];
    item.config.words = pairs.map(p => ({word: p.word, text: p.text})).sort((a, b) => a.word.localeCompare(b.word, undefined, {numeric: true}));
    item.config.options = shuffle(pairs.map(p => ({id: p.option, label: p.label ?? "", image_file_id: p.image_file_id ?? null})), hash(item.id) + pairs.length);
  }
  return item;
}

// Matching: one point for each word matched to its picture or translation.
export function gradeMatch(item, answer = {}) {
  const pairs = item.key?.pairs ?? [];
  return finish(pairs.map(p => ({label: p.text, earned: p.option && answer.matches?.[p.word] === p.option ? 1 : 0, possible: 1})));
}

extraGraders.flowchart = gradeFlowchart;
extraGraders.match_pictures = gradeMatch;
extraGraders.match_translations = gradeMatch;

function finish(parts) {
  return {earned: parts.reduce((t, p) => t + p.earned, 0), possible: parts.reduce((t, p) => t + p.possible, 0), review: false, parts};
}
export function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function shuffle(list, seed = 1) {
  const out = list.slice(); let x = seed || 1;
  const rnd = () => ((x = Math.imul(x ^ (x >>> 15), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909)) >>> 0) / 4294967296;
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// ---------- mastery ----------
// Question bank from the assignment's answer keys: word meanings (wordboxes, matching), categories (quote / narration,
// flowchart type), who is speaking (quotes with a speaker), and what answers each question (Questions items).
// text: the full text (for word spellings). Each question: {id, kind, prompt, he, choices[], answer}.
export function masteryBank(items, text) {
  const wordText = id => { const [s, w] = id.split(":").map(Number); return splitWords(text?.segments?.[s]?.he)[w] ?? ""; };
  const phrase = ids => joinWords(ids.map(wordText));
  const qs = [];
  const meanings = [];
  for (const it of items ?? []) {
    if (it.type === "wordbox") for (const b of it.key?.boxes ?? []) if (b.whole) meanings.push({he: b.text, en: b.whole});
    if (it.type === "match_translations") for (const p of it.key?.pairs ?? []) if (p.label) meanings.push({he: p.text, en: p.label});
    if (it.type === "match_pictures") for (const p of it.key?.pairs ?? []) if (p.label && !p.image_file_id) qs.push({kind: "picture", prompt: "Which picture matches this word?", he: p.text, answer: p.label, pool: it.key.pairs.filter(x => x.label && !x.image_file_id).map(x => x.label)});
    if (it.type === "quote") for (const s of it.key?.spans ?? []) {
      const ws = s.words.filter(Boolean); if (!ws.length) continue;
      const w = ws[Math.floor(ws.length / 2)];
      qs.push({kind: "category", prompt: "Is this word part of a quote or narration?", he: `${phrase(ws)}`, focus: wordText(w), answer: s.cat === "quote" ? "Quote" : "Narration", pool: ["Quote", "Narration"]});
      if (s.cat === "quote" && s.who) qs.push({kind: "speaker", prompt: "Who is speaking?", he: phrase(ws), answer: s.who, pool: null});
    }
    if (it.type === "flowchart") for (const s of it.key?.spans ?? []) qs.push({kind: "category", prompt: "Which part of the sugya is this?", he: phrase(s.words), answer: FLOW_BY_ID[s.cat]?.label, pool: FLOW.map(f => f.label)});
    if (it.type === "select") for (const q of it.config?.questions ?? []) {
      const ws = (it.key?.spans ?? []).filter(s => s.cat === q.id).flatMap(s => s.words);
      if (ws.length && q.prompt) qs.push({kind: "about", prompt: q.prompt, answer: phrase(ws), pool: null, hebrewChoices: true});
    }
  }
  for (const m of meanings) qs.push({kind: "meaning", prompt: "What does this word mean?", he: m.he, answer: m.en, pool: meanings.map(x => x.en)});
  // Speakers and "about" questions borrow wrong choices from the other answers of the same kind.
  for (const q of qs) if (!q.pool) q.pool = qs.filter(o => o.kind === q.kind).map(o => o.answer);
  const englishWords = [...new Set((text?.translations?.[0]?.segments ?? []).join(" ").toLowerCase().match(/\b[a-z]{4,}\b/g) ?? [])];
  const extraHebrew = text ? text.segments.flatMap(s => splitWords(s.he)).filter(w => bare(w).length > 2) : [];
  return qs.map((q, i) => {
    let wrong = [...new Set(q.pool.filter(x => x && x !== q.answer))];
    if (q.hebrewChoices && wrong.length < 2) wrong = [...wrong, ...shuffle(extraHebrew, i + 11).slice(0, 3).map(w => w)].filter(x => x !== q.answer);
    if (q.kind === "meaning" && wrong.length < 3) wrong.push(...shuffle(englishWords, i + 17).filter(x => x !== q.answer).slice(0, 3 - wrong.length));
    if (q.kind === "speaker" && wrong.length < 2) wrong.push(...["The narrator", "Moshe", "The people"].filter(x => x !== q.answer));
    const choices = shuffle([q.answer, ...shuffle(wrong, i + 5).slice(0, 3)], hash(q.prompt + q.answer + i));
    return {id: `m${i}`, kind: q.kind, prompt: q.prompt, he: q.he ?? null, focus: q.focus ?? null, choices, answer: q.answer};
  }).filter(q => q.choices.length >= 2);
}
// A quiz: up to n questions mixing kinds (seeded so a refresh shows the same quiz).
export function pickQuiz(bank, n = 8, seed = 1) {
  const byKind = {};
  for (const q of shuffle(bank, seed)) (byKind[q.kind] ??= []).push(q);
  const out = [];
  while (out.length < n && Object.values(byKind).some(l => l.length)) for (const l of Object.values(byKind)) if (l.length && out.length < n) out.push(l.shift());
  return out;
}
export const wordOf = wordId;
export {QUOTE_CATS, wordsOf, catByWord};
