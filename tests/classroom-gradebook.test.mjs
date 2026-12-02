// The Marks table: the class and its marks, all assignments or by subject / by type (classroom/model.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import {gradebook, gradebookGroups, groupAverage, gradeCell} from "../classroom/model.mjs";

const folders = [{id: "f-ch", parent_id: null, name: "Chumash"}, {id: "f-be", parent_id: "f-ch", name: "Bereishis"}, {id: "f-mi", parent_id: null, name: "Mishnayos"}];
const assignments = [{id: "a1", title: "Perek 1 worksheet", folder_id: "f-be", source: {kind: "pdf"}}, {id: "a2", title: "Shabbos amdat", folder_id: "f-mi", source: {kind: "text"}}, {id: "a3", title: "Loose", folder_id: null, source: {kind: "text"}}];
const givens = [{id: "g2", assignment_id: "a2", assigned_at: "2026-11-20"}, {id: "g1", assignment_id: "a1", assigned_at: "2026-11-10"}, {id: "g3", assignment_id: "a3", assigned_at: "2026-11-25"}];
const students = [{id: "s1", display_name: "Avi"}, {id: "s2", display_name: "Beni"}];
const sub = (g, s, status, mark = null, auto_score = null) => ({id: g + s, class_assignment_id: g, student_id: s, status, mark, auto_score});
const submissions = [sub("g1", "s1", "returned_marked", "90"), sub("g1", "s2", "turned_in", null, 60), sub("g2", "s1", "returned_marked", "A"), sub("g2", "s2", "assigned"), sub("g3", "s1", "in_progress")];

test("each cell: the mark, else the automatic score of work turned in, else where the work stands", () => {
  assert.deepEqual(gradeCell(sub("g", "s", "returned_marked", "95%")), {state: "marked", value: 95, shown: "95%", subId: "gs"});
  assert.equal(gradeCell(sub("g", "s", "returned_marked", "A")).value, null, "a letter mark is shown, not averaged");
  assert.deepEqual(gradeCell(sub("g", "s", "turned_in", null, 60)), {state: "to-mark", value: 60, shown: "60%", subId: "gs"});
  assert.equal(gradeCell(sub("g", "s", "assigned")).state, "not-started");
  assert.equal(gradeCell(sub("g", "s", "in_progress")).state, "working");
  assert.equal(gradeCell(undefined).state, "none");
});

test("columns oldest first, with subject (the top folder) and type; averages per student, per column and the class", () => {
  const b = gradebook({students, givens, assignments, submissions, folders});
  assert.deepEqual(b.columns.map(c => [c.givenId, c.subject, c.type]), [["g1", "Chumash", "PDF"], ["g2", "Mishnayos", "Chumash / Mishnayos / Gemara text"], ["g3", "No subject", "Chumash / Mishnayos / Gemara text"]]);
  assert.equal(b.rows[0].average, 90, "Avi: 90 (the letter mark and the work in progress do not count)");
  assert.equal(b.rows[1].average, 60, "Beni: the automatic 60 of work turned in");
  assert.equal(b.columnAverage.g1, 75);
  assert.equal(b.columnAverage.g2, null);
  assert.equal(b.classAverage, 75);
});

test("by subject and by type: groups of columns, each with its own average", () => {
  const b = gradebook({students, givens, assignments, submissions, folders});
  assert.deepEqual(gradebookGroups(b, "all").map(g => g.columns.length), [3]);
  const bySubject = gradebookGroups(b, "subject");
  assert.deepEqual(bySubject.map(g => g.name), ["Chumash", "Mishnayos", "No subject"]);
  assert.equal(groupAverage(b.rows[0], bySubject[0].columns), 90);
  assert.deepEqual(gradebookGroups(b, "type").map(g => [g.name, g.columns.length]), [["Chumash / Mishnayos / Gemara text", 2], ["PDF", 1]]);
});
