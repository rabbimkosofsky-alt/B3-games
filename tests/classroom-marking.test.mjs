// Mark by question: every answer as one short line (classroom/marking.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import {answerSummary, answered} from "../classroom/marking.mjs";

const words = {"0:3": "אֵת", "0:4": "הַשָּׁמַיִם", "2:2": "יְהִי", "2:3": "אוֹר", "0:6": "הָאָרֶץ"};
const wt = id => words[id] ?? "";

test("each kind of answer is one short line", () => {
  assert.equal(answerSummary({type: "typed"}, {text: "  To show   that Hashem made everything. "}), "To show that Hashem made everything.");
  assert.equal(answerSummary({type: "select", config: {questions: [{id: "q1"}, {id: "q2"}]}}, {spans: [{cat: "q1", words: ["0:3", "0:4"]}, {cat: "q2", words: ["2:2", "2:3"]}]}, wt), "1: אֵת הַשָּׁמַיִם · 2: יְהִי אוֹר");
  assert.equal(answerSummary({type: "quote"}, {spans: [{cat: "quote", words: ["2:2", "2:3"]}]}, wt), "Quote: יְהִי אוֹר");
  assert.equal(answerSummary({type: "amdat", config: {rows: [{label: "בית שמאי"}]}}, {cells: [["בית שמאי", "", "אסור"]]}), "בית שמאי אומר: בית שמאי · בית שמאי דין: אסור");
  assert.equal(answerSummary({type: "wordbox"}, {boxes: {"0:6": {parts: [[{t: "הָ"}], [{t: "אָ"}, {t: "רֶץ"}]], whole: "the earth"}}}, wt), "הָאָרֶץ → הָ | אָרֶץ → the earth");
  assert.equal(answerSummary({type: "task"}, {done: true}), "Done ✓");
  assert.equal(answerSummary({type: "timeline"}, {events: [{text: "x"}]}), "", "kinds with pictures: open the student's work");
});

test("answered: anything filled in counts; empty answers do not", () => {
  assert.equal(answered({type: "typed"}, {}), false);
  assert.equal(answered({type: "typed"}, {text: ""}), false);
  assert.equal(answered({type: "select"}, {spans: []}), false);
  assert.equal(answered({type: "typed"}, {text: "x"}), true);
  assert.equal(answered({type: "timeline"}, {events: [{text: "x"}]}), true);
});

test("points the teacher gives count as checked, even 0 for a typed answer (the same as the automatic score)", async () => {
  const {gradeAll} = await import("../classroom/worktypes/core.mjs");
  const items = [{id: "t", type: "typed", prompt: "Why?", key: {answer: "", keywords: ""}}];
  assert.equal(gradeAll(items, {t: {text: "I don't know"}}, {}).review, true, "waits for the teacher");
  const g = gradeAll(items, {t: {text: "I don't know"}}, {t: 0});
  assert.equal(g.review, false, "0 from the teacher: checked");
  assert.equal(g.items[0].overridden, true);
  assert.equal(g.items[0].changed, false, "and not a change from the automatic score");
});
