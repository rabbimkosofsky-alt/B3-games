// Questions left blank to mark later, and one mark for the same answer from many students (fictional data only).
import test from "node:test";
import assert from "node:assert/strict";
import {answerSig, gradeAll} from "../classroom/worktypes/core.mjs";

const select = {id: "s1", type: "select", segs: [17], config: {questions: [{id: "q1", prompt: ""}]}, key: {spans: []}};

test("the same answer gives the same fingerprint: words in any order, typed text in any case and spacing", () => {
  assert.equal(answerSig(select, {spans: [{cat: "q1", words: ["17:3", "17:1"]}]}), answerSig(select, {spans: [{cat: "q1", words: ["17:1", "17:3"]}]}));
  assert.notEqual(answerSig(select, {spans: [{cat: "q1", words: ["17:1"]}]}), answerSig(select, {spans: [{cat: "q1", words: ["17:2"]}]}));
  const typed = {id: "t", type: "typed"};
  assert.equal(answerSig(typed, {text: "  The Staff "}), answerSig(typed, {text: "the   staff"}));
  const wb = {id: "w", type: "wordbox"};
  assert.equal(answerSig(wb, {boxes: {"4:2": {parts: [[{id: "t0", t: "וַ"}], [{id: "t1", t: "יֹּ"}]], meanings: ["And ", "said"], whole: "and he said"}}}),
    answerSig(wb, {boxes: {"4:2": {parts: [["וַ"], ["יֹּ"]], meanings: ["and", "said"], whole: "And he said"}}}));
});

test("a question with no answer key yet is one point that waits for the teacher", () => {
  const g = gradeAll([select], {s1: {spans: [{cat: "q1", words: ["17:1"]}]}});
  assert.equal(g.items[0].possible, 1);
  assert.equal(g.items[0].earned, 0);
  assert.equal(g.items[0].nokey, true);
  assert.equal(g.review, true, "it waits for the teacher");
  const wordboxLater = {id: "w", type: "wordbox", config: {words: [], later: 2}, key: {boxes: []}};
  assert.equal(gradeAll([wordboxLater], {}).possible, 1, "wordboxes still to choose: one point to mark");
});

test("the teacher's mark for an answer counts for every student with that answer; his own points come first", () => {
  const ans = {s1: {spans: [{cat: "q1", words: ["17:3", "17:1"]}]}}, same = {s1: {spans: [{cat: "q1", words: ["17:1", "17:3"]}]}};
  const item = {...select, verdicts: {[answerSig(select, ans.s1)]: 1}};
  for (const a of [ans, same]) {
    const g = gradeAll([item], a);
    assert.equal(g.items[0].earned, 1);
    assert.equal(g.items[0].bySame, true);
    assert.equal(g.review, false, "marked: no longer waits");
  }
  assert.equal(gradeAll([item], {s1: {spans: [{cat: "q1", words: ["17:2"]}]}}).items[0].earned, 0, "another answer is not marked by it");
  assert.equal(gradeAll([item], same, {s1: 0}).items[0].earned, 0, "the student's own points come first");
  assert.equal(gradeAll([item], {}).items[0].earned, 0, "no answer: no points");
});

test("a key filled in later grades as usual, and the same-answer mark still comes first", () => {
  const keyed = {...select, key: {spans: [{cat: "q1", words: ["17:1", "17:3"]}]}};
  assert.equal(gradeAll([keyed], {s1: {spans: [{cat: "q1", words: ["17:1", "17:3"]}]}}).items[0].earned, 1);
  assert.equal(gradeAll([keyed], {s1: {spans: [{cat: "q1", words: ["17:1", "17:3"]}]}}).items[0].nokey, undefined);
});
