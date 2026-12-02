import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {wordList, words, bare} from "../classroom/texts.mjs";
import {gradeItem} from "../classroom/worktypes/core.mjs";
import {letters, findPassage, alignRows, isTeichenPage, familiesIn, suggestFamilies, suggestSpeech, speakerIn, markStyleFrom, autoAnswer, defaultLines,
  suggestQuoteKey, READING_TYPES} from "../classroom/worktypes/reading.mjs";
import {detectQuestions} from "../classroom/smart-import.mjs";

const dir = new URL("../classroom/texts/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
const shemos4 = read("shemos-4.json"), index = read("search.json");
const span = (ws, ids) => ids.map(id => bare(ws.find(w => w.id === id).text));

test("finds the pesukim on a worksheet from its letters, even when the PDF breaks words apart or stores them backwards", () => {
  const page = shemos4.segments.slice(13, 17).map((s, i) => `${["יד", "טו", "טז", "יז"][i]} ${s.he}`).join(" ") + "\n1. Fill the teichen into your workbook";
  assert.deepEqual(findPassage(page, index), {id: "shemos-4", from: 13, to: 16, score: 1, hits: findPassage(page, index).hits});
  // A letter or vowel at a time, with spaces in the wrong places.
  const broken = page.replace(/([א-ת])/g, "$1 ").replace(/\s+/g, " ");
  assert.equal(findPassage(broken, index).id, "shemos-4");
  // Stored backwards.
  assert.deepEqual((({id, from, to}) => ({id, from, to}))(findPassage([...page].reverse().join(""), index)), {id: "shemos-4", from: 13, to: 16});
  // A letter missing from one pasuk still finds it.
  const missing = page.replace("וְשַׂמְתָּ", "וְשַׂמְת");
  assert.deepEqual((({from, to}) => ({from, to}))(findPassage(missing, index)), {from: 13, to: 16});
  assert.equal(findPassage("1. What is your name? 2. Draw a picture of the mishkan.", index), null);
});

test("a teichen table lines up with the pesukim: the teacher's own split, translations given, pasuk numbers skipped", () => {
  // A printed worksheet has the pieces of the pasuk as printed: words joined by a maqaf are one piece there.
  const ws = shemos4.segments[13].he.split(/\s+/).filter(Boolean);
  const split = [2, 1, 1, 4, 1, 3, 1, 2, 1, 1, 2];
  let at = 0;
  const rows = split.map((n, r) => { const row = {he: (r === 0 ? "יד " : "") + ws.slice(at, at + n).join(" "), en: r === 0 ? "angry" : r === 8 ? "To greet you" : ""}; at += n; return row; });
  assert.ok(isTeichenPage(rows));
  const al = alignRows(rows, shemos4, 13, 14);
  assert.equal(al.matched, 11); assert.equal(al.unmatched, 0);
  const perRow = rows.map(r => words(r.he.replace(/^יד /, "")).length); // a maqaf piece is two words
  assert.deepEqual(al.lines.slice(0, 11).map(l => l.words.length), perRow);
  assert.equal(al.lines[0].given, "angry"); assert.equal(al.lines[8].given, "To greet you");
  // Pasuk 15 was not in the table: it keeps the usual phrases.
  assert.ok(al.lines.slice(11).every(l => l.words.every(id => id.startsWith("14:"))));
  assert.equal(al.lines.flatMap(l => l.words).length, wordList(shemos4, 13, 14).length, "every word once");
  // Words reversed in each row (some PDFs).
  const backwards = rows.map(r => ({...r, he: [...r.he].reverse().join("")}));
  assert.deepEqual(alignRows(backwards, shemos4, 13, 14).lines.slice(0, 11).map(l => l.words.length), perRow);
  assert.equal(isTeichenPage([{he: shemos4.segments[13].he}, {he: shemos4.segments[14].he}, {he: shemos4.segments[15].he}, {he: "a"}, {he: shemos4.segments[16].he}]), false, "a paragraph is not a table");
});

test("word families: כ family (you, your) and ו / ם families (him, his; them, their)", () => {
  const ws = wordList(shemos4, 13, 16);
  assert.deepEqual(familiesIn("Circle the כ family words"), ["you"]);
  assert.deepEqual(familiesIn("Underline the ו/ם family words"), ["his", "their"]);
  assert.deepEqual(familiesIn("Review the פסוקים with your chavrusa"), []);
  const you = suggestFamilies(ws, ["you"]).map(s => bare(ws.find(w => w.id === s.words[0]).text));
  // Words joined by a maqaf are two words: the mark is on the word with the ending (עִם־פִּיךָ → פִּיךָ).
  assert.deepEqual(you, ["אחיך", "לקראתך", "וראך", "פיך", "אתכם", "לך", "לך", "בידך"]);
  const his = suggestFamilies(ws, ["his", "their"]).map(s => bare(ws.find(w => w.id === s.words[0]).text));
  assert.deepEqual(his, ["בלבו", "אליו", "בפיו", "פיהו", "לו", "בו"]);
  // Plurals and names that end in ם are not "their".
  const b1 = wordList(read("bereishis-1.json"), 0, 0);
  assert.equal(suggestFamilies(b1, ["their"]).length, 0, "אֱלֹהִים, הַשָּׁמַיִם are not their-words");
});

test("who is speaking: Hashem's words in Shemos 4:14–17; the conversation in Bereishis 3", () => {
  const ws = wordList(shemos4, 13, 16);
  const sp = suggestSpeech(ws);
  assert.equal(sp.length, 1); assert.equal(sp[0].speaker, "Hashem");
  assert.deepEqual(span(ws, [sp[0].words[0], sp[0].words.at(-1)]), ["הלא", "האתת"]);
  const b3 = read("bereishis-3.json"), bw = wordList(b3, 8, 13);
  assert.deepEqual(suggestSpeech(bw).map(s => s.speaker), ["Hashem", "Adam", "Hashem", "Adam", "Hashem", "Chava", "Hashem"]);
  const s4 = wordList(shemos4, 0, 3);
  assert.deepEqual(suggestSpeech(s4).map(s => s.speaker), ["Moshe", "Hashem", "Moshe", "Hashem", "Hashem"]);
  assert.equal(speakerIn("What words does Moshe say? Highlight in light blue"), "Moshe");
  assert.equal(speakerIn("What words does Hashem say?"), "Hashem");
  const q = suggestQuoteKey(ws);
  const quote = q.spans.find(x => x.cat === "quote");
  assert.equal(quote.who, "Hashem"); assert.deepEqual(quote.words, sp[0].words);
  assert.equal(q.spans.filter(x => x.cat === "narration").flatMap(x => x.words).length + quote.words.length, ws.length, "every word is quote or narration");
});

test("the instruction says how to mark: circle, underline, highlight and the color", () => {
  assert.deepEqual(markStyleFrom("Circle the כ family words"), {style: "circle", color: "#dc2626", colorName: null});
  assert.equal(markStyleFrom("Underline the ו/ם family words").style, "underline");
  assert.deepEqual(markStyleFrom("What words does Hashem say? Highlight in dark blue"), {style: "highlight", color: "#2563eb", colorName: "dark blue"});
  assert.equal(markStyleFrom("Highlight in light blue").colorName, "light blue");
});

test("smart import: the worksheet's instructions get their kind and a suggested answer", () => {
  const sheet = `1. Fill the teichen into your workbook\n2. Mark the connector words and stop signs\n3. Review the פסוקים with your chavrusa\n4. Circle the כ family words
5. Underline the ו/ם family words\n6. What words does Moshe say? Highlight in light blue\n7. What words does Hashem say? Highlight in dark blue\n\f\nיד וַיִּחַר־אַף יְהוָה angry`;
  const qs = detectQuestions(sheet);
  assert.deepEqual(qs.map(q => q.type), ["teichen", "trope", "task", "mark", "mark", "mark", "mark"]);
  assert.equal(qs[6].prompt, "What words does Hashem say? Highlight in dark blue", "the next page is not part of the question");
  const items = qs.map((q, i) => ({id: "i" + i, type: q.type, prompt: q.prompt, config: {}, key: {}}));
  for (const it of items) autoAnswer(it, shemos4, 13, 16);
  assert.equal(items[0].config.lines.length, defaultLines(shemos4, 13, 16).length);
  assert.ok(items[1].key.stops.length > 10, "stops from the trope");
  assert.equal(items[3].key.spans.length, 8);
  assert.equal(items[3].config.style, "circle");
  assert.equal(items[5].key.spans.length, 0, "Moshe says nothing in these pesukim");
  assert.equal(items[6].key.spans[0].words.length, 58, "46 printed pieces: words joined by a maqaf count as two");
  assert.ok([1, 3, 4, 5, 6].every(i => items[i].key.suggested), "marked as suggested for the teacher to check");
});

test("grading: marking words, teichen lines with answers, a task", () => {
  const ws = wordList(shemos4, 13, 16);
  const mark = {id: "m", type: "mark", prompt: "Circle the כ family words", config: {}, key: {}};
  autoAnswer(mark, shemos4, 13, 16);
  assert.equal(gradeItem(mark, {spans: mark.key.spans}).earned, 1);
  assert.equal(gradeItem(mark, {spans: mark.key.spans.slice(0, 2)}).earned, 0);
  const te = {id: "t", type: "teichen", config: {lines: [{words: ["13:0"], given: "angry"}, {words: ["13:1"], given: ""}, {words: ["13:2"], given: ""}]}, key: {answers: {1: "Hashem / G-d"}}};
  const g = gradeItem(te, {lines: {1: "G-d"}});
  assert.deepEqual([g.earned, g.possible, g.review], [1, 1, true]);
  assert.equal(gradeItem(te, {lines: {1: "Moshe"}}).earned, 0);
  assert.equal(gradeItem({type: "task", config: {}, key: {}}, {done: true}).earned, 1);
  assert.ok(READING_TYPES.mark.needsText && !READING_TYPES.task.needsText);
  assert.ok(letters("לְךָ") === "לכ" && ws.length > 0);
});
