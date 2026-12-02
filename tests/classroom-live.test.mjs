import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData, AccessError} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";
import {allowed, cleanPermissions, cleanPoint, cleanWords, fillsAsWords, pushTranslations} from "../classroom/live.mjs";
import {defaultLines} from "../classroom/worktypes/reading.mjs";

const dir = new URL("../classroom/texts/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
const texts = {catalog: async () => read("index.json"), get: async id => { try { return read(`${id}.json`); } catch { return null; } }};
const setup = () => {
  const adapter = createMemoryAdapter({seed: () => fictionalSeed(Date.parse("2026-11-28"))});
  return createData(adapter, {texts});
};

test("permissions: nobody, selected students, everyone; a turn lets one student choose words", () => {
  const s = {status: "open", permissions: {pointer: "everyone", draw: "selected", text: "nobody", selected: {draw: ["s1"]}}, turn: null};
  assert.equal(allowed(s, "s2", "pointer"), true);
  assert.equal(allowed(s, "s1", "draw"), true);
  assert.equal(allowed(s, "s2", "draw"), false);
  assert.equal(allowed(s, "s1", "text"), false);
  assert.equal(allowed({...s, turn: {student_id: "s2"}}, "s2", "text"), true, "the student whose turn it is");
  assert.equal(allowed({...s, status: "ended"}, "s2", "pointer"), false);
  assert.deepEqual(cleanPermissions({pointer: "anyone", selected: {text: ["a", "a", 3]}}).selected.text, ["a"]);
  assert.equal(cleanPermissions({pointer: "anyone"}).pointer, "nobody");
  assert.equal(cleanPoint({x: 0.5, y: 2}), null);
  assert.deepEqual(cleanPoint({x: 0.5, y: 0.25}), {x: 0.5, y: 0.25});
  const t = read("bereishis-1.json");
  assert.deepEqual(cleanWords(["0:0", "0:0", "9:0", "x"], t, 0, 2), ["0:0"], "only words of the board's text");
});

test("live class: the teacher starts it, students join, draw and choose words only when allowed", async () => {
  const data = setup();
  const t = await data.profile("teacher-a"), tb = await data.profile("teacher-b"), s1 = await data.profile("student-gimmel-01"), s2 = await data.profile("student-gimmel-02");
  const beis = await data.profile("student-beis-01"), admin = await data.profile("admin-1");
  await assert.rejects(data.startLive(s1, {class_id: "demo-gimmel"}), AccessError);
  await assert.rejects(data.startLive(tb, {class_id: "demo-gimmel"}), AccessError, "not her class");
  const live = await data.startLive(t, {class_id: "demo-gimmel"});
  assert.equal((await data.liveSession(s1)).id, live.id);
  assert.equal(await data.liveSession(beis), null, "another class does not see it");
  await data.joinLive(s1, live.id);
  await assert.rejects(data.joinLive(beis, live.id), AccessError);
  // Nothing allowed yet.
  await assert.rejects(data.saveLiveMine(s1, live.id, {marks: [{id: "m1", tool: "pen", points: [{x: 0.1, y: 0.1}]}]}), /not turned on drawing/);
  await data.updateLive(t, live.id, {permissions: {draw: "selected", selected: {draw: [s1.id]}}, board: {source: {kind: "text", text_id: "bereishis-1", from: 0, to: 2, layout: "lines", translation: "fill"}}});
  await data.saveLiveMine(s1, live.id, {marks: [{id: "m1", tool: "pen", points: [{x: 0.1, y: 0.1}]}]});
  await assert.rejects(data.saveLiveMine(s2, live.id, {marks: []}), /not turned on drawing/);
  // Choosing words: only the student whose turn it is, and only words of the text.
  await assert.rejects(data.saveLiveMine(s2, live.id, {words: ["0:0"]}), /choosing words/);
  await assert.rejects(data.updateLive(t, live.id, {turn: {student_id: beis.id}}), /not in this class/);
  await data.updateLive(t, live.id, {turn: {student_id: s2.id}});
  const row = await data.saveLiveMine(s2, live.id, {words: ["0:1", "0:2", "7:0", "0:1"]});
  assert.deepEqual(row.words, ["0:1", "0:2"]);
  await assert.rejects(data.saveLiveMine(s1, live.id, {words: ["0:0"]}), /choosing words/, "not his turn");
  // Everyone in the class sees the board's rows; the teacher can clear them; other teachers and classes cannot.
  assert.equal((await data.liveRows(s1, live.id)).length, 2);
  await assert.rejects(data.liveRows(beis, live.id), AccessError);
  await assert.rejects(data.updateLive(tb, live.id, {turn: null}), AccessError);
  await assert.rejects(data.updateLive(admin, live.id, {turn: null}), AccessError, "the principal looks, does not change");
  await data.clearLive(t, live.id, {studentId: s2.id, what: "words"});
  assert.deepEqual((await data.liveRows(t, live.id)).find(r => r.student_id === s2.id).words, []);
  // Ending the class closes it for everyone.
  await data.endLive(t, live.id);
  assert.equal(await data.liveSession(s1), null);
  await assert.rejects(data.saveLiveMine(s1, live.id, {marks: []}), /ended/);
});

test("pointers go to everyone on the board as messages (not saved), with the sender", async () => {
  const data = setup();
  const t = await data.profile("teacher-a"), s1 = await data.profile("student-gimmel-01");
  const live = await data.startLive(t, {class_id: "demo-gimmel"});
  const got = [];
  const off = data.onLivePoint(live.id, m => got.push(m));
  data.livePoint(s1, live.id, {x: 0.25, y: 0.5});
  data.livePoint(s1, live.id, {x: 5, y: 0.5});
  off();
  data.livePoint(s1, live.id, {x: 0.3, y: 0.3});
  assert.equal(got.length, 2);
  assert.deepEqual([got[0].from, got[0].x, got[0].y], [s1.id, 0.25, 0.5]);
  assert.equal(got[1].gone, true, "a bad position hides the pointer instead");
});

test("translations filled in on the board go into an assignment's teichen and blank lines", async () => {
  const t = read("shemos-4.json");
  const board = {kind: "text", text_id: "shemos-4", from: 13, to: 14, layout: "lines", translation: "fill", fills: {"13.0": "Hashem became angry", "13.1": "", "14.0": "You will speak to him"}};
  const fw = fillsAsWords(board.fills, t);
  assert.equal(fw.length, 2);
  // The assignment's teichen uses the same phrases for 4:14 but one long line for the start of 4:15.
  const lines = defaultLines(t, 13, 14).map(l => ({...l, given: ""}));
  const a = {id: "a1", source: {kind: "text", text_id: "shemos-4", from: 13, to: 14, layout: "flow", translation: "hidden"},
    items: [{id: "i", type: "teichen", config: {lines}, key: {answers: {}}}]};
  const out = pushTranslations(a, board, t);
  assert.equal(out.lines, 2);
  const given = out.assignment.items[0].config.lines.filter(l => l.given).map(l => l.given);
  assert.deepEqual(given, ["Hashem became angry", "You will speak to him"]);
  // A line that already has a translation is kept unless overwrite is on.
  out.assignment.items[0].config.lines[0].given = "angry";
  assert.equal(pushTranslations(out.assignment, board, t).assignment.items[0].config.lines[0].given, "angry");
  assert.equal(pushTranslations(out.assignment, board, t, {overwrite: true}).assignment.items[0].config.lines[0].given, "Hashem became angry");
  // Blank translation lines on the assignment's own text.
  const b = {id: "b", source: {kind: "text", text_id: "shemos-4", from: 13, to: 14, layout: "lines", translation: "fill", fills: {}}, items: []};
  assert.deepEqual(pushTranslations(b, board, t).assignment.source.fills, {"13.0": "Hashem became angry", "14.0": "You will speak to him"});
  // A different text is left alone.
  assert.equal(pushTranslations({...b, source: {...b.source, text_id: "shemos-5"}}, board, t).fills, 0);
});

test("data: the teacher sends the board's translations into an assignment", async () => {
  const data = setup();
  const t = await data.profile("teacher-a"), tb = await data.profile("teacher-b");
  const live = await data.startLive(t, {class_id: "demo-gimmel"});
  await data.updateLive(t, live.id, {board: {source: {kind: "text", text_id: "bereishis-1", from: 0, to: 2, layout: "lines", translation: "fill", fills: {"0.0": "In the beginning of Hashem's creating"}}}});
  const a = await data.saveAssignment(t, {title: "Teichen", source: {kind: "text", text_id: "bereishis-1", from: 0, to: 2, layout: "flow"},
    items: [{id: "i1", type: "teichen", prompt: "Fill the teichen", config: {lines: defaultLines(read("bereishis-1.json"), 0, 2).map(l => ({...l, given: ""}))}, key: {answers: {}}}]});
  assert.deepEqual(await data.pushLiveTranslations(t, live.id, a.id), {lines: 1, fills: 0});
  assert.equal((await data.getAssignment(t, a.id)).items[0].config.lines[0].given, "In the beginning of Hashem's creating");
  await assert.rejects(data.pushLiveTranslations(tb, live.id, a.id), AccessError);
});

test("translation table rows: the teacher's split, splitting and joining, fills kept on their row", async () => {
  const {textRows, toggleSplit, remapFills, splitsFromLines, words} = await import("../classroom/texts.mjs");
  const t = read("shemos-4.json"), he = t.segments[13].he, n = words(he).length;
  assert.deepEqual(textRows(he, "chumash", [2, 3]), [[0, 1], [2, 2], [3, n - 1]]);
  assert.deepEqual(toggleSplit(he, "chumash", [2, 3], 5), [2, 3, 5], "a word that is not a row start starts a new row");
  assert.deepEqual(toggleSplit(he, "chumash", [2, 3], 3), [2], "the first word of a row joins it to the row above");
  const before = textRows(he, "chumash", [2, 3]), after = textRows(he, "chumash", [3]);
  assert.deepEqual(remapFills({"13.0": "angry", "13.2": "and he said"}, 13, before, after), {"13.0": "angry", "13.1": "and he said"});
  assert.deepEqual(splitsFromLines([{words: ["13:0", "13:1"]}, {words: ["13:2"]}, {words: ["14:0"]}, {words: ["14:2", "14:3"]}]), {13: [2], 14: [2]});
  // The board split one way, the assignment another: translations go by words.
  const board = {kind: "text", text_id: "shemos-4", from: 13, to: 13, translation: "fill", splits: {13: [2]}, fills: {"13.0": "Hashem's anger flared", "13.1": "against Moshe"}};
  const a = {source: {kind: "text", text_id: "shemos-4", from: 13, to: 13, translation: "fill", splits: {13: [4]}, fills: {}}, items: []};
  const out = pushTranslations(a, board, t).assignment.source.fills;
  assert.equal(out["13.0"], "Hashem's anger flared", "the assignment's longer first row gets the board row inside it");
});

test("bringing the class to the board: only the teacher locks it; ending the class lets everyone go", async () => {
  const data = setup();
  const t = await data.profile("teacher-a"), s1 = await data.profile("student-gimmel-01");
  const live = await data.startLive(t, {class_id: "demo-gimmel", locked: true});
  assert.equal((await data.liveSession(s1)).locked, true);
  await assert.rejects(data.updateLive(s1, live.id, {locked: false}), AccessError);
  await data.updateLive(t, live.id, {locked: false});
  assert.equal((await data.liveSession(s1)).locked, false);
  await data.updateLive(t, live.id, {locked: true});
  await data.endLive(t, live.id);
  assert.equal(await data.liveSession(s1), null);
});
