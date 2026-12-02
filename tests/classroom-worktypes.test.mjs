import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {wordList} from "../classroom/texts.mjs";
import {addSpan, removeWord, range, spanCredit, typedCredit, graphemes, suggestWordbox, wordboxTiles, suggestTrope, gradeItem, gradeAll, catByWord} from "../classroom/worktypes/core.mjs";

const text = JSON.parse(readFileSync(new URL("../classroom/texts/bereishis-1.json", import.meta.url), "utf8"));

test("spans: a word has one category; erasing splits a span", () => {
  let s = addSpan([], {cat: "quote", words: ["0:0", "0:1", "0:2"]});
  s = addSpan(s, {cat: "narration", words: ["0:2", "0:3"]});
  assert.deepEqual(Object.fromEntries(catByWord(s)), {"0:0": "quote", "0:1": "quote", "0:2": "narration", "0:3": "narration"});
  assert.deepEqual(removeWord([{cat: "q", words: ["a", "b", "c"]}], "b"), [{cat: "q", words: ["a"]}, {cat: "q", words: ["c"]}]);
  assert.deepEqual(range(["a", "b", "c", "d"], "c", "a"), ["a", "b", "c"]);
});

test("span credit: exact 1, mostly right ½, wrong 0", () => {
  const key = new Set(["a", "b", "c", "d"]);
  assert.equal(spanCredit(new Set(["a", "b", "c", "d"]), key), 1);
  assert.equal(spanCredit(new Set(["a", "b", "c"]), key), 0.5);
  assert.equal(spanCredit(new Set(["x"]), key), 0);
});

test("typed answers: keywords give suggested credit, Hebrew compared without nekudos", () => {
  assert.equal(typedCredit("He hands her the book", {keywords: "hands, her"}), 1);
  assert.equal(typedCredit("hands", {keywords: "hands, her"}), 0.5);
  assert.equal(typedCredit("בֵּית שַׁמַּאי", {answer: "בית שמאי"}), 1);
  assert.equal(typedCredit("", {keywords: "x"}), 0);
});

test("wordbox: tiles are letters with their nekudos; suggestion splits prefix and suffix", () => {
  assert.deepEqual(graphemes("יָדֶ֫יהָ"), ["יָ", "דֶ", "י", "הָ"]);
  const s = suggestWordbox("יָדֶיהָ");
  assert.deepEqual(s.parts, ["יָדֶ", "י", "הָ"]);
  assert.deepEqual(s.meanings, ["", "S", "her"]);
  assert.deepEqual(suggestWordbox("וְהָאָרֶץ").parts, ["וְ", "הָ", "אָרֶץ"]);
  const tiles = wordboxTiles("יָדֶיהָ", 3, 7);
  assert.equal(tiles.length, 7);
  assert.deepEqual(tiles.map(t => t.t), wordboxTiles("יָדֶיהָ", 3, 7).map(t => t.t), "stable for the same seed");
});

test("trope: stops suggested from the accents of Bereishis 1:1", () => {
  const w = wordList(text, 0, 0);
  const {stops, groups} = suggestTrope(w, 1);
  // בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים | אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃ — etnachta on אֱלֹהִ֑ים, sof pasuk at the end.
  assert.deepEqual(stops, ["0:2", "0:6"]);
  assert.equal(groups.length, 2);
  assert.deepEqual(suggestTrope(w, 2).stops, ["0:0", "0:2", "0:4", "0:6"], "tipcha on בְּרֵאשִׁ֖ית and הַשָּׁמַ֖יִם");
});

test("grading each core type with partial credit", () => {
  const sel = {id: "s", type: "select", config: {questions: [{id: "q1"}, {id: "q2"}]}, key: {spans: [{cat: "q1", words: ["0:0", "0:1"]}, {cat: "q2", words: ["0:3"]}]}};
  assert.deepEqual([gradeItem(sel, {spans: [{cat: "q1", words: ["0:0", "0:1"]}]}).earned, gradeItem(sel, {}).possible], [1, 2]);
  const quote = {type: "quote", key: {spans: [{cat: "narration", words: ["0:0", "0:1"]}, {cat: "quote", words: ["0:2", "0:3"]}]}};
  assert.equal(gradeItem(quote, {spans: [{cat: "narration", words: ["0:0", "0:1", "0:2"]}, {cat: "quote", words: ["0:3"]}]}).earned, 1.5);
  const rashi = {type: "rashi", key: {spans: [{cat: "question", words: ["r:0", "r:1"]}, {cat: "proof", words: ["r:5"]}]}};
  assert.deepEqual([gradeItem(rashi, {spans: [{cat: "question", words: ["r:0", "r:1"]}, {cat: "answer1", words: ["r:5"]}]}).earned, gradeItem(rashi).possible], [1, 2]);
  const trope = {type: "trope", key: {stops: ["0:2", "0:6"], groups: [{words: ["0:0", "0:1", "0:2"]}, {words: ["0:3", "0:4", "0:5", "0:6"]}]}};
  const g = gradeItem(trope, {stops: ["0:2", "0:6", "0:4"], groups: [{words: ["0:0", "0:1", "0:2"]}]});
  assert.deepEqual([g.earned, g.possible], [2.5, 4]);
  const wb = {type: "wordbox", key: {boxes: [{word: "0:1", text: "יָדֶיהָ", parts: ["יָד", "י", "ָה"], meanings: ["hand", "S", "her"], whole: "her hands"}]}};
  const wg = gradeItem(wb, {boxes: {"0:1": {parts: [["יָ", "דֶ"], ["י"], ["הָ"]], meanings: ["hand", "", "her"], whole: "Her hands"}}});
  assert.deepEqual([wg.earned, wg.possible, wg.review], [6, 7, true], "letters graded without nekudos; meanings reviewed");
  const amdat = {type: "amdat", key: {cells: [[{text: "בית שמאי"}, {keywords: "ink, dyes"}, {}, {}]]}};
  assert.deepEqual([gradeItem(amdat, {cells: [["בית שמאי", "soaking ink"]]}).earned, gradeItem(amdat).possible], [1.5, 2]);
});

test("whole assignment: percent, teacher override, review flag", () => {
  const items = [{id: "a", type: "typed", key: {keywords: "light"}}, {id: "b", type: "select", config: {questions: [{id: "q"}]}, key: {spans: [{cat: "q", words: ["0:0"]}]}}];
  const auto = gradeAll(items, {a: {text: "Light"}, b: {spans: [{cat: "q", words: ["0:0"]}]}});
  assert.deepEqual([auto.earned, auto.possible, auto.percent, auto.review], [2, 2, 100, true]);
  const over = gradeAll(items, {a: {text: "Light"}}, {a: 0.5, b: 9});
  assert.deepEqual([over.earned, over.percent, over.review], [1.5, 75, false], "override clamps to the item's points");
});
