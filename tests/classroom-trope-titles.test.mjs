// The teacher's own trope marks, and Hebrew assignment names (fictional data only).
import test from "node:test";
import assert from "node:assert/strict";
import {suggestTrope, TROPE_MARKS, DEFAULT_TROPE_MARKS} from "../classroom/worktypes/core.mjs";
import {hebrewTitle} from "../classroom/texts.mjs";

// Three words of one pasuk: a tipcha on the first, a pashta on the second.
const ws = [{id: "0:0", seg: 0, text: "וַיֹּ֖אמֶר"}, {id: "0:1", seg: 0, text: "אֱלֹהִ֑ים"}, {id: "0:2", seg: 0, text: "יְהִ֣י"}, {id: "0:3", seg: 0, text: "א֙וֹר"}];

test("my trope: only the marks the teacher chose stop (sof pasuk always)", () => {
  assert.deepEqual(suggestTrope(ws, {level: "mine", marks: ["etnachta"]}).stops, ["0:1", "0:3"], "etnachta and the end of the pasuk");
  assert.deepEqual(suggestTrope(ws, {level: "mine", marks: ["etnachta", "tipcha"]}).stops, ["0:0", "0:1", "0:3"]);
  assert.deepEqual(suggestTrope(ws, {level: "mine", marks: []}).stops, ["0:3"], "nothing chosen: only sof pasuk");
  assert.deepEqual(suggestTrope(ws, {level: 1}).stops, suggestTrope(ws, 1).stops, "the levels work as before");
  assert.ok(DEFAULT_TROPE_MARKS.every(id => TROPE_MARKS.some(m => m.id === id)));
});

test("Hebrew names: the sefer and perek, the pesukim in Hebrew numbers", () => {
  const t = {kind: "chumash", title: "Shemos 4", heTitle: "שמות ד", segments: Array.from({length: 31}, (_, i) => ({n: i + 1}))};
  assert.equal(hebrewTitle(t, 17, 20), "שמות ד, יח–כא");
  assert.equal(hebrewTitle(t, 14, 15), "שמות ד, טו–טז");
  assert.equal(hebrewTitle(t, 4, 4), "שמות ד, ה");
  assert.equal(hebrewTitle(t, 0, 30), "שמות ד", "the whole perek");
});
