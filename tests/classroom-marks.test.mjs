// The marks of an assignment on its library card (model.mjs marksSummary / libraryCard).
import test from "node:test";
import assert from "node:assert/strict";
import {marksSummary, libraryCard} from "../classroom/model.mjs";

const sub = (id, status, mark = null, auto_score = null) => ({student_id: id, class_assignment_id: "g1", status, mark, auto_score});

test("the teacher's mark counts; otherwise the automatic score of work that was turned in", () => {
  const m = marksSummary([sub("a", "returned_marked", "90"), sub("b", "turned_in", null, 70), sub("c", "assigned"), sub("d", "in_progress", null, 40)]);
  assert.equal(m.marked, 1);
  assert.equal(m.toMark, 1, "turned in and not marked yet");
  assert.equal(m.average, 80, "(90 + 70) / 2: work not turned in does not count");
  assert.equal(m.counted, 2);
  assert.deepEqual(m.rows.map(r => [r.student_id, r.mark, r.auto]), [["a", "90", null], ["b", null, 70], ["c", null, null], ["d", null, null]]);
});

test("marks like 95% count; letter marks are listed but not averaged", () => {
  const m = marksSummary([sub("a", "returned_marked", "95%"), sub("b", "returned_marked", "A"), sub("c", "returned_marked", "85")]);
  assert.equal(m.average, 90);
  assert.equal(m.marked, 3);
  assert.equal(m.counted, 2);
});

test("the library card carries the marks of every time it was given", () => {
  const card = libraryCard({id: "as1"}, [{id: "g1", assignment_id: "as1", assigned_at: "2026-12-01"}], [sub("a", "returned_marked", "100"), {...sub("z", "returned_marked", "0"), class_assignment_id: "other"}]);
  assert.equal(card.marks.average, 100, "only this assignment's work");
  assert.equal(card.marks.rows.length, 1);
});
