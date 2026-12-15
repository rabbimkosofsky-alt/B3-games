// Live questions from Class Pointer's whiteboard → a Classroom assignment (pure, tested with node).
// Class Pointer opens a text by book, perek and pesukim (or daf); its word ids count from the first pasuk it opened.
// The Classroom keeps the whole perek (or amud), so its word ids count from the start of the perek: every id is moved by
// the first pasuk. The words are compared first, so an answer can never land on the wrong words.
//   select → "Questions: select the words" (one question), typed → "Typed answer",
//   who    → "Multiple choice" with the quote, flow → "Gemara flowchart" (Shakla v'tarya),
//   quote  → "Quote and narration", mark → "Mark words" (highlight),
//   teichen → "Teichen" (the same lines), amdat → "Amdat" (the same rows),
//   match  → "Match translations" (or "Match pictures" when its matches are pictures), wordbox → "Wordboxes" (the same words, parts and meanings),
//   trope  → "Marking trope" (the same stops and groups, at the same level),
//   rashi  → "Rashi" (the same Rashi, found in the Classroom's copy, and the same parts),
//   timeline → "Timeline", family_tree → "Family tree" (the same relationships to check),
//   order  → "Sequence of events", sort → "Categorizer" (these need no text).
import {words, bare, joinWords} from "./texts.mjs";
import {syncConfig} from "./worktypes/advanced.mjs";
import {syncActivity} from "./worktypes/activities.mjs";

// The Classroom text for a Class Pointer choice: {textId, offset} or null.
export function classroomTextFor(choice) {
  const book = String(choice?.book ?? "");
  if (!/^[a-z-]{2,40}$/.test(book)) return null;
  if (choice.daf) return /^\d{1,3}[ab]$/.test(choice.daf) ? {textId: `${book}-${choice.daf}`, offset: 0} : null;
  const chapter = Math.floor(Number(choice.chapter));
  if (!(chapter > 0)) return null;
  const from = Math.max(1, Math.floor(Number(choice.from)) || 1);
  const textId = book.startsWith("m-") ? `mishnah-${book.slice(2)}-${chapter}` : `${book}-${chapter}`;
  return {textId, offset: from - 1};
}

const same = (a, b) => bare(a) === bare(b);
// The Classroom word id for a Class Pointer word id, or null when the words do not match there.
function idMapper(segments, text, offset) {
  const ok = new Map();
  return id => {
    const m = /^(\d+):(\d+)$/.exec(String(id)); if (!m) return null;
    const s = +m[1], w = +m[2];
    if (!ok.has(s)) {
      const mine = words(segments[s]?.he), theirs = words(text.segments[s + offset]?.he);
      ok.set(s, mine.length > 0 && mine.length === theirs.length && mine.every((x, i) => same(x, theirs[i])));
    }
    return ok.get(s) ? `${s + offset}:${w}` : null;
  };
}

// lesson: {choice, title, kind, translation, segments:[{he}]} (Class Pointer); questions: Class Pointer questions
// (teacher side, with their answers); text: the Classroom text. Returns {source, items, skipped:[{prompt, why}]}.
export function liveToItems({lesson, questions, text}) {
  const where = classroomTextFor(lesson?.choice);
  if (!where || !text || text.id !== where.textId) throw new Error("This text is not in the Classroom library yet, so it cannot become an assignment.");
  const segs = lesson.segments ?? [];
  if (where.offset + segs.length > text.segments.length) throw new Error("The pesukim do not match the Classroom's copy of this text.");
  const map = idMapper(segs, text, where.offset), items = [], skipped = [];
  const mapAll = ids => { const out = (ids ?? []).map(map); return out.every(Boolean) ? out : null; };
  for (const q of questions ?? []) {
    const id = "i" + String(q.id).replace(/[^a-z0-9]/gi, "").slice(0, 12), had = items.length;
    // Questions set for some pesukim on the whiteboard keep them (the Classroom counts from the start of the text).
    const keepSegs = () => { const it = items[had]; if (!it) return; if (Array.isArray(q.segs) && q.segs.length) it.segs = q.segs.filter(s => s < segs.length).map(s => s + where.offset); if (q.group) it.group = "g" + String(q.group).replace(/[^a-z0-9]/gi, "").slice(0, 12); };
    if (q.kind === "select") {
      const answer = mapAll(q.key);
      if (!answer) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push({id, type: "select", prompt: "Select the words that answer the question.", config: {questions: [{id: "q1", prompt: q.prompt}]},
        key: {spans: answer.length ? [{cat: "q1", words: answer}] : []}});
    } else if (q.kind === "typed") {
      items.push({id, type: "typed", prompt: q.prompt, config: {}, key: {answer: String(q.key ?? ""), keywords: ""}});
    } else if (q.kind === "who") {
      const quote = mapAll(q.quote);
      if (!quote) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push({id, type: "choice", prompt: q.prompt, config: {choices: [...(q.choices ?? [])], quote}, key: {answer: q.key}});
    } else if (q.kind === "flow") {
      const spans = (q.key ?? []).map(s => ({cat: s.cat, words: mapAll(s.ids), label: ""}));
      if (spans.some(s => !s.words)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      if (!spans.length) { skipped.push({prompt: q.prompt, why: "its parts are not marked yet (Mark the answer first)"}); continue; }
      const textOf = wid => { const [s, w] = wid.split(":").map(Number); return words(text.segments[s]?.he)[w] ?? ""; };
      items.push(syncConfig({id, type: "flowchart", prompt: q.prompt, config: {mode: "shapes", sugya: "", shapes: [], chunks: []}, key: {spans, order: []}}, textOf));
    } else if (q.kind === "match") {
      // Match translations: each word (its first word id, and the Hebrew of all its words) with its translation.
      const textOf = wid => { const [s, w] = wid.split(":").map(Number); return words(text.segments[s]?.he)[w] ?? ""; };
      const pairs = (q.words ?? []).map(w => ({ids: mapAll(w.ids), opt: (q.options ?? []).find(o => o.id === q.key?.[w.id])}));
      if (pairs.some(p => !p.ids || !p.opt)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push(syncConfig({id, type: q.pictures ? "match_pictures" : "match_translations", prompt: q.prompt, config: {},
        key: {pairs: pairs.map(p => ({word: p.ids[0], text: joinWords(p.ids.map(textOf)), option: p.opt.id, label: p.opt.text}))}}, textOf));
    } else if (q.kind === "rashi") {
      // The same Rashi in the Classroom's text (same pasuk, same words), so its word ids (r:n) are the same.
      const all = (text.commentaries ?? []).find(c => c.name === "Rashi")?.items ?? [], mine = q.rashi?.words ?? [];
      const comment = all.findIndex(c => c.segment === where.offset + (q.rashi?.seg ?? -99) && words(c.he).length === mine.length && words(c.he).every((w, i) => same(w, mine[i])));
      if (comment < 0) { skipped.push({prompt: q.prompt, why: "this Rashi is different in the Classroom's copy"}); continue; }
      items.push({id, type: "rashi", prompt: q.prompt, config: {comment}, key: {spans: (q.key ?? []).map(s => ({cat: s.cat, words: [...s.ids]}))}});
    } else if (q.kind === "timeline") {
      items.push({id, type: "timeline", prompt: q.prompt, config: {points: 5}, key: {}});
    } else if (q.kind === "family_tree") {
      items.push({id, type: "family_tree", prompt: q.prompt, config: {points: 3}, key: {relations: (q.key ?? []).map(r => ({child: r.child, parent: r.parent}))}});
    } else if (q.kind === "trope") {
      const stops = mapAll(q.key?.stops), groups = (q.key?.groups ?? []).map(mapAll);
      if (!stops || groups.some(g => !g)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push({id, type: "trope", prompt: q.prompt, config: q.level === "mine" ? {level: "mine", marks: Array.isArray(q.marks) ? q.marks : undefined} : {level: [1, 2, 3].includes(+q.level) ? +q.level : 2}, key: {stops, groups: groups.map(words => ({cat: "group", words}))}});
    } else if (q.kind === "wordbox") {
      // Wordboxes: the same words with the teacher's parts and meanings (the Classroom makes its own letter tiles).
      const boxes = (q.boxes ?? []).map(b => ({b, word: map(b.word), k: q.key?.[b.id]}));
      if (!boxes.length || boxes.some(x => !x.word || !x.k)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push({id, type: "wordbox", prompt: q.prompt, config: {words: boxes.map(({b, word}) => ({word, text: b.text, count: b.count, extra: 3}))},
        key: {boxes: boxes.map(({b, word, k}) => ({word, text: b.text, parts: [...k.parts], meanings: [...k.meanings], whole: k.whole ?? ""}))}});
    } else if (q.kind === "amdat") {
      // Amdat: the same rows (who says it); the teacher can add the answers in the Classroom.
      const rows = (q.rows ?? []).map(label => ({label}));
      items.push({id, type: "amdat", prompt: q.prompt, config: {header: text.heTitle ?? "", rows}, key: {cells: rows.map(r => [{text: r.label}, {}, {}, {}])}});
    } else if (q.kind === "teichen") {
      // Teichen: the same lines; the students write the translation of each, the teacher checks them.
      const lines = (q.lines ?? []).map(mapAll);
      if (!lines.length || lines.some(l => !l)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push({id, type: "teichen", prompt: q.prompt, config: {lines: lines.map(words => ({words, given: ""}))}, key: {answers: {}}});
    } else if (q.kind === "order") {
      const text = id => q.items?.find(x => x.id === id)?.text ?? "";
      items.push(syncActivity({id, type: "sequence", prompt: q.prompt, config: {}, key: {events: (q.key ?? []).map(eid => ({id: eid, text: text(eid), picture: ""}))}}));
    } else if (q.kind === "sort") {
      items.push(syncActivity({id, type: "categorizer", prompt: q.prompt, config: {columns: (q.columns ?? []).map(c => ({id: c.id, label: c.label})), points: 3, items: []},
        key: {items: (q.items ?? []).map(it => ({id: it.id, text: it.text, column: q.key?.[it.id]}))}}));
    } else if (q.kind === "quote" || q.kind === "mark") {
      // Quote and narration, and Mark words: the same parts of the text in the Classroom's own items.
      const spans = (q.key ?? []).map(s => ({cat: s.cat, words: mapAll(s.ids)}));
      if (spans.some(s => !s.words)) { skipped.push({prompt: q.prompt, why: "its words are different in the Classroom's copy"}); continue; }
      items.push(q.kind === "quote"
        ? {id, type: "quote", prompt: q.prompt, config: {mode: "highlight", icons: true}, key: {spans}}
        : {id, type: "mark", prompt: q.prompt, config: {style: "highlight", color: "#dc2626"}, key: {spans}});
    }
    keepSegs();
  }
  const source = {kind: "text", text_id: text.id, from: where.offset, to: where.offset + segs.length - 1, translation_id: "default",
    translation: ["shown", "hidden", "fill"].includes(lesson.translation) ? lesson.translation : "shown",
    show_translation: lesson.translation !== "hidden", name: text.title};
  return {source, items, skipped};
}
