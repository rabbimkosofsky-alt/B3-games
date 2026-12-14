// Where the teacher is up to in a perek, questions set for pesukim, and one pasuk at a time (fictional data only).
import test from "node:test";
import assert from "node:assert/strict";
import {perekProgress, nextRange, segsLabel, itemSegs, pasukGate} from "../classroom/texts.mjs";
import {answered} from "../classroom/marking.mjs";

const text = id => ({kind: "text", text_id: id});
const lib = [
  {id: "a1", title: "The three signs", draft: true, source: {...text("shemos-4"), from: 0, to: 4}},
  {id: "a2", title: "Other perek", source: {...text("shemos-3"), from: 0, to: 9}},
  {id: "a3", title: "Old one", source: {...text("shemos-4"), from: 0, to: 2}},
  {id: "a4", title: "A PDF", source: {kind: "pdf"}}
];

test("perek progress: drafts count, the next pasuk follows the furthest assignment", () => {
  const p = perekProgress(lib, "shemos-4", 31);
  assert.deepEqual(p.done, [0, 1, 2, 3, 4]);
  assert.equal(p.next, 5);
  assert.equal(p.last.id, "a1");
  assert.deepEqual(perekProgress(lib, "shemos-4", 31, "a1").done, [0, 1, 2], "the assignment being edited does not count");
  assert.equal(perekProgress(lib, "bereishis-1", 31).next, 0, "a new perek starts at the first pasuk");
  assert.equal(perekProgress(lib, "bereishis-1", 31).last, null);
  assert.equal(perekProgress([{id: "x", source: {...text("t"), from: 0, to: 4}}], "t", 5).next, null, "the whole perek done");
  assert.deepEqual(perekProgress([{id: "x", source: text("t")}], "t", 3).done, [0, 1, 2], "no range is the whole perek");
});

test("next pesukim: next 4, clipped at the end of the perek", () => {
  assert.deepEqual(nextRange(5, 4, 31), [5, 8]);
  assert.deepEqual(nextRange(29, 4, 31), [29, 30]);
});

test("pesukim labels", () => {
  const t = {segments: Array.from({length: 31}, (_, i) => ({n: i + 1}))};
  assert.equal(segsLabel([5], t), "pasuk 6");
  assert.equal(segsLabel([6, 5], t), "pesukim 6–7");
  assert.equal(segsLabel([5, 7], t), "pesukim 6, 8");
  assert.equal(segsLabel(null, t), "");
  assert.equal(itemSegs({segs: []}), null);
});

test("one pasuk at a time: later pesukim open once the questions before them are answered", () => {
  const items = [
    {id: "t6", type: "trope", segs: [5]}, {id: "t7", type: "trope", segs: [6]}, {id: "q8", type: "quote", segs: [7, 8]},
    {id: "ty", type: "typed"}
  ];
  let g = pasukGate(items, {}, answered);
  assert.equal(g.current, 5);
  assert.equal(g.openTo, 5);
  assert.deepEqual(items.map(g.locked), [false, true, true, false], "a question without pesukim is always open");
  g = pasukGate(items, {t6: {stops: ["5:3"]}}, answered);
  assert.equal(g.current, 6);
  assert.deepEqual(items.map(g.locked), [false, false, true, false]);
  g = pasukGate(items, {t6: {stops: ["5:3"]}, t7: {groups: [{cat: "group", words: ["6:0", "6:1"]}]}}, answered);
  assert.equal(g.current, 7);
  assert.equal(g.openTo, 8, "a question on pesukim 8–9 opens both");
  g = pasukGate(items, {t6: {stops: ["5:3"]}, t7: {stops: ["6:2"]}, q8: {spans: [{cat: "quote", words: ["7:0"]}]}}, answered);
  assert.equal(g.current, null);
  assert.equal(g.openTo, Infinity);
  assert.deepEqual(items.map(g.locked), [false, false, false, false]);
  assert.equal(pasukGate(items, {t6: {stops: []}}, answered).current, 5, "an empty answer is not an answer");
});
