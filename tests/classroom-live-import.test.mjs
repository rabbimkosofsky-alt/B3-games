// Live questions from Class Pointer → a Classroom assignment (classroom/live-import.mjs) and the Multiple choice item.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classroomTextFor, liveToItems} from "../classroom/live-import.mjs";
import {gradeChoice, cleanChoices} from "../classroom/worktypes/choice.mjs";
import {gradeItem} from "../classroom/worktypes/core.mjs";
import "../classroom/worktypes/reading.mjs";

const shemos4 = JSON.parse(readFileSync(new URL("../classroom/texts/shemos-4.json", import.meta.url), "utf8"));
// Class Pointer opened Shemos 4:3–5: its segment 0 is pasuk 3 (index 2 in the Classroom's perek).
const lesson = {choice: {book: "shemos", chapter: "4", from: "3", to: "5", daf: ""}, title: "Shemos 4:3–5", kind: "chumash", translation: "fill",
  segments: shemos4.segments.slice(2, 5).map(s => ({he: s.he}))};

test("which Classroom text, and how far its pesukim are moved", () => {
  assert.deepEqual(classroomTextFor({book: "shemos", chapter: "4", from: "3"}), {textId: "shemos-4", offset: 2});
  assert.deepEqual(classroomTextFor({book: "shemos", chapter: "4"}), {textId: "shemos-4", offset: 0});
  assert.deepEqual(classroomTextFor({book: "m-shabbos", chapter: "1", from: "5"}), {textId: "mishnah-shabbos-1", offset: 4});
  assert.deepEqual(classroomTextFor({book: "bava-metzia", daf: "21a"}), {textId: "bava-metzia-21a", offset: 0});
  assert.equal(classroomTextFor({book: "../x", chapter: "1"}), null);
  assert.equal(classroomTextFor(null), null);
});

test("each kind of live question becomes Classroom work, its words moved to the Classroom's ids", () => {
  const questions = [
    {id: "a1", kind: "select", prompt: "Which words?", key: ["0:1", "0:2"]},
    {id: "b2", kind: "typed", prompt: "Why?", key: "Because"},
    {id: "c3", kind: "who", prompt: "Who said it, and to whom?", quote: ["1:0", "1:1"], choices: ["ה׳ to מֹשֶׁה", "מֹשֶׁה to ה׳"], key: "ה׳ to מֹשֶׁה"}
  ];
  const {source, items, skipped} = liveToItems({lesson, questions, text: shemos4});
  assert.deepEqual(skipped, []);
  assert.deepEqual({text_id: source.text_id, from: source.from, to: source.to, translation: source.translation}, {text_id: "shemos-4", from: 2, to: 4, translation: "fill"});
  assert.deepEqual(items.map(i => i.type), ["select", "typed", "choice"]);
  assert.deepEqual(items[0].config.questions, [{id: "q1", prompt: "Which words?"}]);
  assert.deepEqual(items[0].key.spans, [{cat: "q1", words: ["2:1", "2:2"]}]);
  assert.deepEqual(items[1].key, {answer: "Because", keywords: ""});
  assert.deepEqual(items[2].config.quote, ["3:0", "3:1"]);
  assert.equal(items[2].key.answer, "ה׳ to מֹשֶׁה");
  // Graded as in the Classroom.
  assert.equal(gradeItem(items[0], {spans: [{cat: "q1", words: ["2:1", "2:2"]}]}).earned, 1);
  assert.equal(gradeItem(items[2], {pick: "ה׳ to מֹשֶׁה"}).earned, 1);
  assert.equal(gradeItem(items[2], {pick: "מֹשֶׁה to ה׳"}).earned, 0);
});

test("an answer never lands on different words", () => {
  const changed = {...lesson, segments: [{he: "אחת שתים"}, ...lesson.segments.slice(1)]};
  const {items, skipped} = liveToItems({lesson: changed, questions: [{id: "a", kind: "select", prompt: "Q", key: ["0:1"]}, {id: "b", kind: "select", prompt: "R", key: ["1:0"]}], text: shemos4});
  assert.deepEqual(items.map(i => i.config.questions[0].prompt), ["R"]);
  assert.equal(skipped.length, 1);
  assert.throws(() => liveToItems({lesson: {...lesson, choice: {book: "shemos", chapter: "5"}}, questions: [], text: shemos4}), /not in the Classroom library/);
  assert.throws(() => liveToItems({lesson: {...lesson, segments: Array(40).fill({he: "x"})}, questions: [], text: shemos4}), /do not match/);
});

test("Shakla v'tarya becomes a Gemara flowchart, with its shapes and chunks made for students", () => {
  const bm = JSON.parse(readFileSync(new URL("../classroom/texts/bava-metzia-21a.json", import.meta.url), "utf8"));
  const gl = {choice: {book: "bava-metzia", daf: "21a"}, title: "Bava Metzia 21a", kind: "gemara", translation: "shown", segments: bm.segments.map(s => ({he: s.he}))};
  const {items, skipped} = liveToItems({lesson: gl, text: bm, questions: [
    {id: "f1", kind: "flow", prompt: "Mark the sugya", key: [{cat: "opening", ids: ["0:0", "0:1"]}, {cat: "difficulty", ids: ["0:2"]}]},
    {id: "f2", kind: "flow", prompt: "Not marked", key: []}]});
  assert.equal(items.length, 1);
  assert.equal(items[0].type, "flowchart");
  assert.deepEqual(items[0].config.shapes.map(s => s.cat), ["opening", "difficulty"]);
  assert.equal(items[0].config.chunks.length, 2);
  assert.equal(items[0].key.order.length, 2);
  assert.match(skipped[0].why, /not marked/);
});

test("Multiple choice: the answers as typed, graded on the one picked", () => {
  assert.deepEqual(cleanChoices(" a \n\nb\na\n" + "x\n".repeat(20)), ["a", "b", "x"]);
  assert.equal(cleanChoices(Array.from({length: 20}, (_, i) => "c" + i)).length, 8);
  assert.equal(gradeChoice({key: {answer: "b"}}, {pick: "b"}).earned, 1);
  assert.equal(gradeChoice({key: {answer: "b"}}, {}).earned, 0);
  assert.equal(gradeChoice({key: {answer: ""}}, {pick: ""}).earned, 0);
});

test("Quote and narration, and Mark words, become the Classroom's own items", () => {
  const {items} = liveToItems({lesson, text: shemos4, questions: [
    {id: "q1", kind: "quote", prompt: "Quote and narration", key: [{cat: "narration", ids: ["0:0"]}, {cat: "quote", ids: ["0:1", "0:2"]}]},
    {id: "m1", kind: "mark", prompt: "Mark what Hashem says", key: [{cat: "mark", ids: ["1:0"]}]}]});
  assert.deepEqual(items.map(i => i.type), ["quote", "mark"]);
  assert.deepEqual(items[0].key.spans, [{cat: "narration", words: ["2:0"]}, {cat: "quote", words: ["2:1", "2:2"]}]);
  assert.equal(gradeItem(items[0], {spans: items[0].key.spans}).earned, 2);
  assert.deepEqual(items[1].key.spans, [{cat: "mark", words: ["3:0"]}]);
});

test("Put in order and Sort into columns become a Sequence and a Categorizer, graded the same way", async () => {
  await import("../classroom/worktypes/activities.mjs");
  const order = {id: "o1", kind: "order", prompt: "Order the signs", items: [{id: "e2", text: "hand"}, {id: "e1", text: "staff"}, {id: "e3", text: "water"}], key: ["e1", "e2", "e3"]};
  const sort = {id: "s1", kind: "sort", prompt: "Who said it?", columns: [{id: "c1", label: "Moshe"}, {id: "c2", label: "Hashem"}], items: [{id: "t1", text: "They will not believe me"}, {id: "t2", text: "What is in your hand?"}], key: {t1: "c1", t2: "c2"}};
  const {items, skipped} = liveToItems({lesson, text: shemos4, questions: [order, sort]});
  assert.deepEqual(skipped, []);
  assert.deepEqual(items.map(i => i.type), ["sequence", "categorizer"]);
  assert.deepEqual(items[0].key.events.map(e => e.text), ["staff", "hand", "water"]);
  assert.equal(items[0].config.events.length, 3);
  assert.equal(gradeItem(items[0], {order: ["e1", "e2", "e3"]}).earned, 3);
  assert.deepEqual(items[1].key.items.map(i => i.column), ["c1", "c2"]);
  assert.equal(items[1].config.items.length, 2);
  assert.equal(gradeItem(items[1], {place: {t1: "c1", t2: "c1"}}).earned, 1);
});

test("Teichen becomes the Classroom's Teichen on the same lines", () => {
  const {items} = liveToItems({lesson, text: shemos4, questions: [{id: "t1", kind: "teichen", prompt: "Teichen", lines: [["0:0", "0:1"], ["1:0"]]}]});
  assert.equal(items[0].type, "teichen");
  assert.deepEqual(items[0].config.lines, [{words: ["2:0", "2:1"], given: ""}, {words: ["3:0"], given: ""}]);
});

test("Amdat becomes the Classroom's Amdat with the same rows", () => {
  const sh = JSON.parse(readFileSync(new URL("../classroom/texts/mishnah-shabbos-1.json", import.meta.url), "utf8"));
  const ml = {choice: {book: "m-shabbos", chapter: "1", from: "5", to: "5"}, title: "Mishnah Shabbos 1:5", kind: "mishna", translation: "shown", segments: [{he: sh.segments[4].he}]};
  const {items, source} = liveToItems({lesson: ml, text: sh, questions: [{id: "a1", kind: "amdat", prompt: "Amdat", rows: ["בית שמאי", "בית הלל"]}]});
  assert.equal(source.from, 4);
  assert.equal(items[0].type, "amdat");
  assert.deepEqual(items[0].config.rows, [{label: "בית שמאי"}, {label: "בית הלל"}]);
  assert.equal(items[0].key.cells.length, 2);
});

test("Match translations becomes the Classroom's Match translations", async () => {
  await import("../classroom/worktypes/advanced.mjs");
  const q = {id: "m1", kind: "match", prompt: "Match", words: [{id: "w1", ids: ["0:0"]}, {id: "w2", ids: ["1:0", "1:1"]}], options: [{id: "oa", text: "and he said"}, {id: "ob", text: "throw it"}], key: {w1: "oa", w2: "ob"}};
  const {items} = liveToItems({lesson, text: shemos4, questions: [q]});
  assert.equal(items[0].type, "match_translations");
  assert.deepEqual(items[0].key.pairs.map(p => [p.word, p.label]), [["2:0", "and he said"], ["3:0", "throw it"]]);
  assert.equal(items[0].config.options.length, 2);
  assert.equal(gradeItem(items[0], {matches: {"2:0": "oa", "3:0": "ob"}}).earned, 2);
});

test("Wordboxes become the Classroom's Wordboxes, with the teacher's parts and meanings", () => {
  // Class Pointer's 0:0 is the first word of Shemos 4:3 (the Classroom's 2:0).
  const he = shemos4.segments[2].he.split(/\s+/)[0].replace(/[֑-֯׃]/g, "");
  const q = {id: "w1", kind: "wordbox", prompt: "Break it up", boxes: [{id: "b1", word: "0:0", text: he, count: 2, tiles: []}],
    key: {b1: {parts: ["ו", "יאמר"], meanings: ["and", "said"], whole: "and He said"}}};
  const {items, skipped} = liveToItems({lesson, text: shemos4, questions: [q, {...q, id: "w2", boxes: [{...q.boxes[0], word: "99:0"}]}]});
  assert.equal(items.length, 1);
  assert.equal(skipped.length, 1, "a word not in the Classroom's copy is not sent");
  assert.equal(items[0].type, "wordbox");
  assert.deepEqual(items[0].config.words, [{word: "2:0", text: he, count: 2, extra: 3}]);
  assert.deepEqual(items[0].key.boxes, [{word: "2:0", text: he, parts: ["ו", "יאמר"], meanings: ["and", "said"], whole: "and He said"}]);
  const g = gradeItem(items[0], {boxes: {"2:0": {parts: [[{t: "ו"}], ["י", "א", "מ", "ר"].map(t => ({t}))], meanings: ["and", "said"], whole: "and He said"}}});
  assert.equal(g.earned, g.possible);
});

test("Trope becomes the Classroom's Marking trope, at the same level", () => {
  const q = {id: "t1", kind: "trope", prompt: "Stops", level: 1, key: {stops: ["0:3", "1:2"], groups: [["0:0", "0:1", "0:2", "0:3"], ["1:0", "1:1", "1:2"]]}};
  const {items} = liveToItems({lesson, text: shemos4, questions: [q]});
  assert.equal(items[0].type, "trope");
  assert.deepEqual(items[0].config, {level: 1});
  assert.deepEqual(items[0].key.stops, ["2:3", "3:2"]);
  assert.deepEqual(items[0].key.groups[1], {cat: "group", words: ["3:0", "3:1", "3:2"]});
  const g = gradeItem(items[0], {stops: ["2:3", "3:2"], groups: items[0].key.groups});
  assert.equal(g.earned, g.possible);
});

test("Timeline and Family tree become the Classroom's, with the same relationships to check", () => {
  const {items} = liveToItems({lesson, text: shemos4, questions: [{id: "a", kind: "timeline", prompt: "When?", key: ""}, {id: "b", kind: "family_tree", prompt: "Tree", key: [{child: "Moshe", parent: "Amram"}]}]});
  assert.deepEqual(items.map(i => i.type), ["timeline", "family_tree"]);
  assert.deepEqual(items[1].key.relations, [{child: "Moshe", parent: "Amram"}]);
  const g = gradeItem(items[1], {people: [{id: "a", name: "Amram", parent: null}, {id: "m", name: "Moshe", parent: "a"}]});
  assert.equal(g.earned, 1);
});

test("Rashi becomes the Classroom's Rashi: the same comment in its copy, the same parts", () => {
  // Class Pointer opened 4:3–5, so the Classroom's Rashi on 4:3 (segment 2) is its pasuk 0.
  const all = shemos4.commentaries.find(c => c.name === "Rashi").items, i = all.findIndex(c => c.segment === 2);
  const words = all[i].he.split(/\s+/).flatMap(t => t.split(/(?<=־)/)).filter(Boolean);
  const q = {id: "r1", kind: "rashi", prompt: "Mark it", rashi: {seg: 0, words}, key: [{cat: "question", ids: ["r:0", "r:1"]}]};
  const {items, skipped} = liveToItems({lesson, text: shemos4, questions: [q, {...q, id: "r2", rashi: {seg: 1, words}}]});
  assert.equal(items.length, 1);
  assert.match(skipped[0].why, /different/);
  assert.deepEqual(items[0].config, {comment: i});
  assert.deepEqual(items[0].key.spans, [{cat: "question", words: ["r:0", "r:1"]}]);
});

test("Match pictures becomes the Classroom's Match pictures", async () => {
  await import("../classroom/worktypes/advanced.mjs");
  const q = {id: "p1", kind: "match", pictures: true, prompt: "Pictures", words: [{id: "w1", ids: ["0:0"]}, {id: "w2", ids: ["1:0"]}], options: [{id: "oa", text: "🐍"}, {id: "ob", text: "✋"}], key: {w1: "oa", w2: "ob"}};
  const {items} = liveToItems({lesson, text: shemos4, questions: [q]});
  assert.equal(items[0].type, "match_pictures");
  assert.deepEqual(items[0].key.pairs.map(p => p.label), ["🐍", "✋"]);
});

test("a question set for some pesukim keeps them (counted from the Classroom's perek), and its group", () => {
  const questions = [{id: "s1", kind: "select", prompt: "Which words?", key: ["1:0"], segs: [1], group: "abc"}, {id: "s2", kind: "typed", prompt: "Why?", key: ""}];
  const {items} = liveToItems({lesson, questions, text: shemos4});
  assert.deepEqual(items[0].segs, [3]);
  assert.equal(items[0].group, "gabc");
  assert.equal(items[1].segs, undefined);
});
