import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {wordList} from "../classroom/texts.mjs";
import {gradeItem} from "../classroom/worktypes/core.mjs";
import {FLOW, guessFlowchart, gradeFlowchart, syncConfig, masteryBank, pickQuiz} from "../classroom/worktypes/advanced.mjs";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData, AccessError} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";

const read = name => JSON.parse(readFileSync(new URL(`../classroom/texts/${name}`, import.meta.url), "utf8"));
const gemara = read("berachos-2a.json"), chumash = read("bereishis-1.json");

test("flowchart legend has the nine Gemara Brura components", () => {
  assert.deepEqual(FLOW.map(f => f.id), ["opening", "completion", "clarify", "difficulty", "contradiction", "explain", "ukimta", "support", "conclusion"]);
});

test("flowchart first guess splits the sugya at key phrases and covers every word once", () => {
  const ws = wordList(gemara);
  const parts = guessFlowchart(ws);
  assert.equal(parts[0].words[0], "0:0");
  assert.deepEqual(parts.flatMap(p => p.words), ws.map(w => w.id));
  // A made-up sugya built from the scope doc's example phrases.
  const sugya = "תנו רבנן המביא גט ממדינת הים מאי טעמא דאמר קרא כתב לה מיתיבי הכל כשרים הכא במאי עסקינן בגט שמע מינה".split(" ").map((text, i) => ({id: "0:" + i, text}));
  assert.deepEqual(guessFlowchart(sugya).map(p => p.cat), ["opening", "clarify", "explain", "difficulty", "ukimta", "conclusion"]);
});

test("flowchart grading: right only with type and words; says which is wrong", () => {
  const item = {type: "flowchart", config: {mode: "shapes"}, key: {spans: [{cat: "opening", words: ["0:0", "0:1"]}, {cat: "clarify", words: ["0:2", "0:3"]}, {cat: "explain", words: ["0:4"]}]}};
  const g = gradeFlowchart(item, {spans: [{cat: "opening", words: ["0:0", "0:1"]}, {cat: "difficulty", words: ["0:2", "0:3"]}, {cat: "explain", words: ["0:4", "0:5"]}]});
  assert.equal(g.earned, 1);
  assert.match(g.parts[1].note, /Words right, type wrong \(should be Question: clarifying\)/);
  assert.equal(g.parts[2].note, "Type right, words wrong");
  assert.equal(gradeItem(item, {}).possible, 3, "registered with the core grader");
});

test("student-facing config never gives answers away (flowchart drag, matching)", () => {
  const textOf = id => `w${id}`;
  const flow = syncConfig({id: "f1", type: "flowchart", config: {mode: "drag"}, key: {spans: [{cat: "opening", words: ["0:0"]}, {cat: "clarify", words: ["0:1"]}, {cat: "explain", words: ["0:2"]}, {cat: "conclusion", words: ["0:3"]}]}}, textOf);
  assert.deepEqual(flow.config.shapes.map(s => s.cat), ["opening", "clarify", "explain", "conclusion"]);
  assert.notDeepEqual(flow.config.chunks.map(c => c.id), flow.key.order, "chunks are shuffled");
  const right = Object.fromEntries(flow.key.order.map((id, i) => [i, id]));
  assert.equal(gradeItem(flow, {placed: right}).earned, 4);
  assert.equal(gradeItem(flow, {placed: {0: flow.key.order[1]}}).earned, 0);
  const match = syncConfig({id: "m1", type: "match_translations", config: {}, key: {pairs: [{word: "0:0", text: "א", option: "oa", label: "one"}, {word: "0:1", text: "ב", option: "ob", label: "two"}, {word: "0:2", text: "ג", option: "oc", label: "three"}]}}, textOf);
  assert.ok(match.config.options.every(o => !("word" in o)));
  assert.equal(gradeItem(match, {matches: {"0:0": "oa", "0:1": "oc", "0:2": "ob"}}).earned, 1);
});

test("mastery bank from the seeded Chumash worksheet mixes meanings, categories, speaker and questions", () => {
  const items = fictionalSeed().assignments.find(a => a.id === "as-chumash").items;
  const bank = masteryBank(items, chumash);
  const kinds = new Set(bank.map(q => q.kind));
  for (const k of ["meaning", "category", "speaker", "about"]) assert.ok(kinds.has(k), k);
  assert.ok(bank.every(q => q.choices.includes(q.answer) && q.choices.length >= 2 && new Set(q.choices).size === q.choices.length));
  assert.equal(bank.find(q => q.kind === "speaker").answer, "Hashem");
  const quiz = pickQuiz(bank, 5, 3);
  assert.equal(quiz.length, 5);
  assert.deepEqual(quiz.map(q => q.id), pickQuiz(bank, 5, 3).map(q => q.id), "same seed, same quiz");
});

test("mastery in the data layer: after turn in, no answers sent, checked on the server side", async () => {
  const texts = {catalog: async () => read("index.json"), get: async id => read(`${id}.json`)};
  const data = createData(createMemoryAdapter({seed: () => fictionalSeed(Date.parse("2026-11-27"))}), {texts});
  const s = await data.profile("student-gimmel-01"), t = await data.profile("teacher-a");
  const id = "sub-ca-4-student-gimmel-01";
  await assert.rejects(data.masteryQuiz(s, id), /after you turn in/);
  await data.turnIn(s, id);
  await assert.rejects(data.masteryQuiz(t, id), AccessError);
  const {questions} = await data.masteryQuiz(s, id);
  assert.ok(questions.length >= 4 && questions.every(q => !("answer" in q)));
  const r = await data.checkMastery(s, id, {[questions[0].id]: "surely wrong"});
  assert.equal(r.total, questions.length);
  assert.equal(r.results[0].correct, false);
  assert.equal((await data.work(t, id)).submission.mastery.attempts, 1, "teacher sees the mastery result");
  await assert.rejects(data.checkMastery(s, id, {}), /Start a mastery quiz/);
});
