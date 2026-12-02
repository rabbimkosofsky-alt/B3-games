import test from "node:test";
import assert from "node:assert/strict";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData, AccessError} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";
import {transition, studentCanEdit, libraryCard, folderPath, canMoveFolder, parseDue, sourceKindFromFile, dueLabel} from "../classroom/model.mjs";

const NOW = new Date("2026-11-27T12:00:00Z");
function setup() {
  const data = createData(createMemoryAdapter({seed: () => fictionalSeed(NOW.getTime())}), {now: () => NOW});
  const who = id => data.profile(id);
  return {data, who};
}

test("seed is fictional only", () => {
  const seed = fictionalSeed(NOW.getTime());
  assert.ok(seed.profiles.every(p => p.fictional === true));
  assert.ok(seed.profiles.filter(p => p.role === "student").every(p => /^(Alef|Beis|Gimmel) Student \d+$/.test(p.display_name)));
});

test("submission status flow: save, turn in, return with mark or for corrections", () => {
  assert.equal(transition("assigned", "save"), "in_progress");
  assert.equal(transition("in_progress", "turn_in"), "turned_in");
  assert.equal(transition("turned_in", "return_marked"), "returned_marked");
  assert.equal(transition("turned_in", "return_corrections"), "corrections");
  assert.equal(transition("corrections", "save"), "corrections");
  assert.equal(transition("corrections", "turn_in"), "turned_in");
  assert.throws(() => transition("turned_in", "save"));
  assert.throws(() => transition("assigned", "return_marked"));
  assert.ok(!studentCanEdit("turned_in") && !studentCanEdit("returned_marked") && studentCanEdit("corrections"));
});

test("library thumbnail counts given, completed and last assigned", () => {
  const card = libraryCard({id: "a"}, [{id: "g1", assignment_id: "a", assigned_at: "2026-01-01"}, {id: "g2", assignment_id: "a", assigned_at: "2026-02-01"}],
    [{class_assignment_id: "g1", status: "turned_in"}, {class_assignment_id: "g1", status: "corrections"}, {class_assignment_id: "g2", status: "returned_marked"}, {class_assignment_id: "x", status: "turned_in"}]);
  const {marks, ...counts} = card;
  assert.deepEqual(counts, {given: true, timesGiven: 2, lastAssigned: "2026-02-01", completed: 2, total: 3, toReview: 1});
  assert.equal(marks.rows.length, 3, "and the marks of the same work (tests/classroom-marks.test.mjs)");
  assert.equal(libraryCard({id: "b"}, [], []).given, false);
});

test("folders: path, no moving into itself, due dates and file kinds", () => {
  const f = [{id: "a", parent_id: null, name: "A"}, {id: "b", parent_id: "a", name: "B"}, {id: "c", parent_id: "b", name: "C"}];
  assert.deepEqual(folderPath(f, "c").map(x => x.id), ["a", "b", "c"]);
  assert.equal(canMoveFolder(f, "a", "c"), false);
  assert.equal(canMoveFolder(f, "c", "a"), true);
  assert.equal(parseDue(""), null);
  assert.match(parseDue("2026-12-01"), /^2026-12-0[12]T/);
  assert.throws(() => parseDue("next tuesday-ish"));
  assert.equal(dueLabel(null), "No due date");
  assert.equal(sourceKindFromFile("x.PDF", ""), "pdf");
  assert.equal(sourceKindFromFile("a.png", "image/png"), "image");
  assert.equal(sourceKindFromFile("slides.pptx", ""), "pptx");
  assert.equal(sourceKindFromFile("notes.docx", ""), null);
});

test("home: teacher sees own recently assigned, student sees own class, admin sees chosen teacher", async () => {
  const {data, who} = setup();
  const teacher = await who("teacher-a"), student = await who("student-gimmel-01"), admin = await who("admin-1");
  const t = await data.recentlyAssigned(teacher);
  assert.deepEqual(t.map(r => r.given.id), ["ca-5", "ca-4", "ca-2", "ca-1"]);
  assert.equal(t[3].stats.total, 15);
  const s = await data.recentlyAssigned(student);
  assert.deepEqual(s.map(r => r.given.id), ["ca-4", "ca-1"]);
  assert.equal(s[0].submission.student_id, "student-gimmel-01");
  assert.deepEqual((await data.recentlyAssigned(admin, {teacherId: "teacher-b"})).map(r => r.given.id), ["ca-3"]);
});

test("messages: students reach only their teacher; teacher marks read", async () => {
  const {data, who} = setup();
  const teacher = await who("teacher-a"), student = await who("student-gimmel-01"), beis = await who("student-beis-01");
  await data.sendMessage(student, {to_id: "teacher-a", body: "  Hello  "});
  await assert.rejects(data.sendMessage(beis, {to_id: "teacher-a", body: "hi"}), AccessError);
  await assert.rejects(data.sendMessage(student, {to_id: "teacher-a", body: "   "}));
  const inbox = await data.inbox(teacher);
  assert.equal(inbox[0].body, "Hello");
  assert.equal(inbox[0].from.display_name, "Gimmel Student 1");
  await data.markRead(teacher, inbox[0].id);
  assert.ok((await data.inbox(teacher))[0].read_at);
  await assert.rejects(data.markRead(student, inbox[0].id), AccessError);
});

test("library: folders and subfolders belong to one teacher; principal is read-only", async () => {
  const {data, who} = setup();
  const a = await who("teacher-a"), b = await who("teacher-b"), admin = await who("admin-1");
  const sub = await data.createFolder(a, {name: "Perek 2", parent_id: "f-bereishis"});
  assert.equal(sub.parent_id, "f-bereishis");
  await assert.rejects(data.createFolder(b, {name: "Sneaky", parent_id: "f-bereishis"}), AccessError);
  await assert.rejects(data.createFolder(admin, {name: "x"}), /read-only/);
  await assert.rejects(data.deleteFolder(a, "f-chumash"), /Empty the folder/);
  await assert.rejects(data.moveFolder(a, "f-chumash", sub.id), /inside itself/);
  const level = await data.library(a, {folderId: "f-bereishis"});
  assert.deepEqual(level.map(r => r.assignment.id), ["as-match", "as-chumash", "as-worksheet"]);
  const ws = level.find(r => r.assignment.id === "as-worksheet");
  assert.equal(ws.card.given, true);
  assert.equal(ws.card.completed, 2);
  assert.equal((await data.library(admin, {teacherId: "teacher-a", folderId: "all"})).length, 7);
  await assert.rejects(data.library(await who("student-gimmel-01")), AccessError);
});

test("assign flow: whole class gets it, optional due date, only own class", async () => {
  const {data, who} = setup();
  const a = await who("teacher-a");
  const given = await data.assign(a, {assignment_id: "as-board", class_id: "demo-alef", due_at: ""});
  assert.equal(given.due_at, null);
  const detail = await data.givenDetail(a, given.id);
  assert.equal(detail.rows.length, 16);
  assert.ok(detail.rows.every(r => r.submission.status === "assigned"));
  assert.equal((await data.recentlyAssigned(a))[0].given.id, given.id);
  await assert.rejects(data.assign(a, {assignment_id: "as-board", class_id: "demo-beis"}), AccessError);
  await assert.rejects(data.assign(a, {assignment_id: "as-b-board", class_id: "demo-alef"}), AccessError);
  const dated = await data.assign(a, {assignment_id: "as-board", class_id: "demo-gimmel", due_at: "2026-12-03"});
  assert.ok(dated.due_at.startsWith("2026-12-0"));
});

test("simple mode round trip: student marks up and turns in, teacher returns for corrections then with a mark", async () => {
  const {data, who} = setup();
  const t = await who("teacher-a"), s = await who("student-gimmel-01"), other = await who("student-gimmel-02");
  const row = (await data.studentHome(s)).find(r => r.given.id === "ca-1");
  const id = row.submission.id;
  await assert.rejects(data.work(other, id), AccessError);
  const mark = {id: "m1", tool: "text", color: "#c62828", size: 0.03, points: [[0.2, 0.3]], text: "Hashem"};
  assert.equal((await data.saveWork(s, id, {marks: [mark]})).status, "in_progress");
  await assert.rejects(data.saveWork(t, id, {marks: []}), AccessError);
  assert.equal((await data.turnIn(s, id)).status, "turned_in");
  await assert.rejects(data.saveWork(s, id, {marks: []}), /turned in/);
  await assert.rejects(data.returnWork(t, id, {mode: "marked", mark: ""}), /Give a mark/);
  assert.equal((await data.returnWork(t, id, {mode: "corrections"})).status, "corrections");
  assert.equal((await data.saveWork(s, id, {marks: [mark, {...mark, id: "m2"}]})).status, "corrections");
  await data.turnIn(s, id);
  const done = await data.returnWork(t, id, {mode: "marked", mark: "95"});
  assert.equal(done.status, "returned_marked");
  assert.equal(done.mark, "95");
  assert.equal((await data.work(s, id)).submission.marks.length, 2);
  await assert.rejects(data.returnWork(await who("teacher-b"), id, {mode: "marked", mark: "1"}), AccessError);
});

test("assignments: save, hold the teacher's place, cannot delete once given", async () => {
  const {data, who} = setup();
  const a = await who("teacher-a");
  const saved = await data.saveAssignment(a, {title: "  My   draft ", source: {kind: "blank"}, draft: true, token_value: 400});
  assert.equal(saved.title, "My draft");
  assert.equal(saved.token_value, 100);
  await data.setPlace(a, saved.id);
  assert.equal(await data.lastPlace(a), saved.id);
  await assert.rejects(data.saveAssignment(await who("teacher-b"), {...saved, title: "mine now"}), AccessError);
  await assert.rejects(data.deleteAssignment(a, "as-worksheet"), /already given/);
  assert.equal(await data.deleteAssignment(a, saved.id), true);
});

test("adapter persists to storage and reports changes", async () => {
  const store = new Map(), storage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v)};
  const one = createMemoryAdapter({seed: () => ({messages: []}), storage});
  const seen = [];
  one.subscribe("messages", e => seen.push(e.type));
  await one.insert("messages", {body: "x"});
  const two = createMemoryAdapter({seed: () => ({messages: []}), storage});
  assert.equal((await two.select("messages")).length, 1);
  assert.deepEqual(seen, ["insert"]);
});

test("work types: students never receive answer keys; turning in grades the work", async () => {
  const {data, who} = setup();
  const s = await who("student-gimmel-01"), t = await who("teacher-a");
  const id = "sub-ca-4-student-gimmel-01";
  const mine = await data.work(s, id);
  assert.ok(mine.assignment.items.length === 4 && mine.assignment.items.every(i => !("key" in i)), "no keys for the student");
  assert.ok((await data.work(t, id)).assignment.items.every(i => i.key), "teacher sees keys");
  await data.saveWork(s, id, {answers: {"i-sel": {spans: [{cat: "q1", words: ["0:3", "0:4", "0:5", "0:6"]}]}, "i-wb": {boxes: {"0:6": {parts: [[{id: "t0", t: "הָ"}], [{id: "t1", t: "אָ"}, {id: "t2", t: "רֶ"}, {id: "t3", t: "ץ"}]], meanings: ["the", "earth"], whole: "the earth"}}}}});
  const done = await data.turnIn(s, id);
  assert.equal(done.grade.items.find(i => i.id === "i-sel").earned, 1);
  assert.equal(done.grade.items.find(i => i.id === "i-wb").earned, 5);
  assert.equal(done.grade.possible, 2 + 3 + 5 + 1, "select 2 questions, quote 3 spans, wordbox 2 parts + 2 meanings + whole, typed 1");
  assert.equal(done.auto_score, Math.round(6 / 11 * 100));
});
