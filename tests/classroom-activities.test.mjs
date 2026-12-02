import test from "node:test";
import assert from "node:assert/strict";
import {gradeItem} from "../classroom/worktypes/core.mjs";
import {syncActivity, sortTimeline, buildTree, gradeFamilyTree} from "../classroom/worktypes/activities.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";

const seeded = id => fictionalSeed().assignments.find(a => a.id === "as-activities").items.find(i => i.id === id);

test("sequence: shuffled for the student, one point per event in place", () => {
  const item = syncActivity({id: "s1", type: "sequence", config: {}, key: {events: [{text: "a"}, {text: "b"}, {text: "c"}]}});
  const right = item.key.events.map(e => e.id);
  assert.notDeepEqual(item.config.events.map(e => e.id), right, "student order is not the answer");
  assert.equal(gradeItem(item, {order: right}).earned, 3);
  assert.equal(gradeItem(item, {order: [right[1], right[0], right[2]]}).earned, 1);
  const seed = seeded("i-seq");
  assert.notDeepEqual(seed.config.events.map(e => e.id), seed.key.events.map(e => e.id));
});

test("categorizer: sort mode graded per item; free mode waits for the teacher", () => {
  const item = seeded("i-cat");
  const all = Object.fromEntries(item.key.items.map(i => [i.id, i.column]));
  assert.equal(gradeItem(item, {place: all}).earned, 6);
  assert.equal(gradeItem(item, {place: {...all, "t-sun": "c-first"}}).earned, 5);
  const free = gradeItem({type: "categorizer", config: {points: 4}, key: {items: []}}, {columns: [{label: "x", items: ["a"]}]});
  assert.deepEqual([free.possible, free.review], [4, true]);
});

test("family tree: relationships found by name, ignoring case and nekudos", () => {
  const item = seeded("i-tree");
  const people = [{id: "1", name: "avraham", parent: null}, {id: "2", name: "Yitzchak", parent: "1"}, {id: "3", name: "Yaakov", parent: "2"}, {id: "4", name: "Esav", parent: "1"}];
  assert.equal(gradeFamilyTree(item, {people}).earned, 2);
  assert.equal(gradeItem({type: "family_tree", config: {points: 3}, key: {relations: []}}, {people}).review, true);
  const tree = buildTree([...people, {id: "5", name: "Loop", parent: "6"}, {id: "6", name: "Loop2", parent: "5"}]);
  assert.equal(tree[0].name, "avraham");
  assert.equal(tree[0].children.map(c => c.name).join(), "Yitzchak,Esav");
  assert.ok(tree.length >= 2, "a loop does not hide people");
});

test("timeline: sorted by year; suggested credit per complete event, teacher reviews", () => {
  assert.deepEqual(sortTimeline([{date: "Day 3"}, {date: "Day 1"}, {date: "2448"}, {date: "Day 2"}]).map(e => e.date), ["Day 1", "Day 2", "Day 3", "2448"]);
  const g = gradeItem(seeded("i-time"), {events: [{date: "Day 1", text: "light"}, {date: "Day 2", text: ""}, {date: "Day 3", text: "land"}]});
  assert.deepEqual([g.earned, g.possible, g.review], [2, 4, true]);
});
