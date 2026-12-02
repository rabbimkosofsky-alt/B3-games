// "Select the words": mandatory and optional words, and Grade easy (classroom/worktypes/core.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import {gradeItem, selectCredit, selectMistakes, optionalCat} from "../classroom/worktypes/core.mjs";

const S = (...ids) => new Set(ids);
const item = (easy = false) => ({type: "select", config: {questions: [{id: "q1", prompt: "Which words describe Eretz Yisroel?", ...(easy ? {easy: true} : {})}]},
  key: {spans: [{cat: "q1", words: ["0:1", "0:2", "0:3", "0:4"]}, {cat: optionalCat("q1"), words: ["0:5", "0:6"]}]}});
const answer = (...ids) => ({spans: [{cat: "q1", words: ids}]});

test("every mandatory word and nothing wrong is right; optional words never hurt", () => {
  assert.equal(gradeItem(item(), answer("0:1", "0:2", "0:3", "0:4")).earned, 1);
  assert.equal(gradeItem(item(), answer("0:1", "0:2", "0:3", "0:4", "0:5")).earned, 1, "one optional word chosen");
  assert.equal(gradeItem(item(), answer("0:1", "0:2", "0:3", "0:4", "0:5", "0:6")).earned, 1, "both optional words chosen");
});

test("a missing mandatory word or a word that is not in the answer is a mistake (mostly right is ½)", () => {
  assert.equal(gradeItem(item(), answer("0:1", "0:2", "0:3")).earned, 0.5, "one mandatory word missing");
  assert.equal(gradeItem(item(), answer("0:1", "0:2", "0:3", "0:4", "0:9")).earned, 0.5, "a wrong word added");
  assert.equal(gradeItem(item(), answer("0:9")).earned, 0);
  assert.deepEqual(selectMistakes(S("0:1", "0:9"), S("0:1", "0:2"), S("0:5")), {wrong: 1, missing: 1, total: 2});
});

test("Grade easy: up to 2 mistakes is still right; 3 is not", () => {
  assert.equal(gradeItem(item(true), answer("0:1", "0:2", "0:3")).earned, 1, "1 missing");
  assert.equal(gradeItem(item(true), answer("0:1", "0:2", "0:3", "0:9")).earned, 1, "1 missing + 1 wrong");
  assert.equal(gradeItem(item(true), answer("0:1", "0:2", "0:9", "0:8")).earned, 0.5, "4 mistakes: ½");
  assert.equal(selectCredit(S("0:1"), S("0:1", "0:2", "0:3", "0:4"), S(), true), 0, "3 of 4 missing: not easy enough, and not mostly right");
});
