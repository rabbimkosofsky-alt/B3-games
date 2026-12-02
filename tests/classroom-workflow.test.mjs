import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData, AccessError} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";

const read = name => JSON.parse(readFileSync(new URL(`../classroom/texts/${name}`, import.meta.url), "utf8"));
const texts = {catalog: async () => read("index.json"), get: async id => read(`${id}.json`)};
const setup = () => { const data = createData(createMemoryAdapter({seed: () => fictionalSeed(Date.parse("2026-11-27"))}), {texts}); return {data, who: id => data.profile(id)}; };
const SUB = "sub-ca-4-student-gimmel-01";

test("override a grade; return with a mark awards tokens once", async () => {
  const {data, who} = setup();
  const s = await who("student-gimmel-01"), t = await who("teacher-a");
  await data.saveWork(s, SUB, {answers: {"i-typed": {text: "Because Hashem made everything"}}});
  await data.turnIn(s, SUB);
  const o = await data.setOverrides(t, SUB, {"i-typed": 1, "i-sel": 99});
  assert.equal(o.grade.items.find(i => i.id === "i-typed").earned, 1);
  assert.equal(o.grade.items.find(i => i.id === "i-sel").earned, 2, "override is capped at the item's points");
  assert.equal(o.grade.earned, 3);
  const cleared = await data.setOverrides(t, SUB, {"i-sel": ""});
  assert.equal(cleared.grade.items.find(i => i.id === "i-sel").earned, 0);
  await assert.rejects(data.setOverrides(s, SUB, {"i-typed": 1}), AccessError);
  await data.returnWork(t, SUB, {mode: "marked", mark: "85"});
  assert.equal((await data.tokens(s)).total, 10);
  await data.returnWork(t, SUB, {mode: "corrections"});
  await data.turnIn(s, SUB);
  await data.returnWork(t, SUB, {mode: "marked", mark: "90"});
  assert.equal((await data.tokens(s)).total, 10, "tokens only once per assignment");
  assert.equal((await data.tokens(t, "student-gimmel-01")).total, 10);
  await assert.rejects(data.tokens(await who("teacher-b"), "student-gimmel-01"), AccessError);
});

test("comments: teacher writes text and voice notes; the student reads them; others cannot", async () => {
  const {data, who} = setup();
  const s = await who("student-gimmel-01"), t = await who("teacher-a");
  await data.addComment(t, SUB, {body: "Look again at pasuk 3"});
  await data.addComment(t, SUB, {audio: new Blob(["fake audio"], {type: "audio/webm"}), duration: 4.2});
  const list = await data.comments(s, SUB);
  assert.deepEqual(list.map(c => c.kind), ["text", "voice"]);
  assert.ok(list[1].audio_file_id);
  assert.equal(list[0].author.display_name, "Demo Teacher A");
  await assert.rejects(data.addComment(s, SUB, {body: "hi"}), AccessError);
  await assert.rejects(data.comments(await who("student-gimmel-02"), SUB), AccessError);
  await assert.rejects(data.addComment(t, SUB, {body: "  "}), /Write a comment/);
});

test("templates: keep question kinds and token value; apply to another passage", async () => {
  const {data, who} = setup();
  const t = await who("teacher-a");
  const a = await data.getAssignment(t, "as-chumash");
  a.items.push({id: "i-tr", type: "trope", prompt: "Mark the stops", config: {level: 1}, key: {stops: ["0:2"], groups: []}});
  const tpl = await data.saveTemplate(t, {name: "Chumash worksheet", assignment: a});
  assert.equal(tpl.token_value, 10);
  assert.ok(tpl.items.every(i => !("key" in i)), "no passage answers stored in the template");
  assert.equal(tpl.items.find(i => i.type === "select").config.questions.length, 2);
  const made = await data.applyTemplate(t, tpl.id, {kind: "text", text_id: "bereishis-1", from: 3, to: 4});
  assert.equal(made.token_value, 10);
  assert.equal(made.items.length, 5);
  const trope = made.items.find(i => i.type === "trope");
  assert.ok(trope.key.stops.length >= 2 && trope.key.stops.every(w => /^[34]:/.test(w)), "trope key comes from the new passage's marks");
  assert.deepEqual(made.items.find(i => i.type === "wordbox").config.words, []);
  await assert.rejects(data.applyTemplate(await who("teacher-b"), tpl.id, {kind: "blank"}), AccessError);
  await assert.rejects(data.saveTemplate(t, {name: "empty", assignment: {items: []}}), /at least one/);
});
