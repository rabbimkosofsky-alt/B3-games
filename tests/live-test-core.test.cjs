'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../live-test/live-test-core.js');
const D = require('../class-pointer-prototype/chumash-drills.js');
const DATA = require('../class-pointer-prototype/chumash-drills-data.js');

const Q = T.cleanQuestions([
  {id: 'mc', type: 'mc', prompt: 'Who?', options: ['Moshe', 'Aharon', 'Miriam'], answer: 1, points: 2},
  {id: 'multi', type: 'multi', prompt: 'Which?', options: ['a', 'b', 'c', 'd'], answer: [0, 2], points: 4},
  {id: 'tf', type: 'tf', prompt: 'True?', answer: false},
  {id: 'short', type: 'short', prompt: 'Name?', answer: ['פַּרְעֹה', 'Paroh']},
  {id: 'long', type: 'short', prompt: 'Why?', answer: ['because he was afraid']},
  {id: 'num', type: 'number', prompt: 'How many?', answer: {value: 70, tol: 0}},
  {id: 'ord', type: 'order', prompt: 'Order', options: ['one', 'two', 'three', 'four'], points: 4},
  {id: 'match', type: 'match', prompt: 'Match', options: ['וַיֹּאמֶר', 'אֵלָיו'], answer: ['and he said', 'to him'], points: 2},
  {id: 'open', type: 'open', prompt: 'Explain', guide: 'A good answer…', points: 3},
]);
const byId = id => Q.find(q => q.id === id);

test('grading: right, wrong, partial, and what the teacher marks by hand', () => {
  assert.equal(T.grade(byId('mc'), 1), 2);
  assert.equal(T.grade(byId('mc'), 0), 0);
  assert.equal(T.grade(byId('multi'), [0, 2]), 4);
  assert.equal(T.grade(byId('multi'), [0]), 2, 'half the right ones');
  assert.equal(T.grade(byId('multi'), [0, 1]), 0, 'a wrong pick takes one off');
  assert.equal(T.grade(byId('tf'), false), 1);
  assert.equal(T.grade(byId('short'), 'פרעה'), 1, 'nekudos do not matter');
  assert.equal(T.grade(byId('short'), '  paroh! '), 1);
  assert.equal(T.grade(byId('long'), 'anything'), null, 'a longer answer is marked by hand');
  assert.equal(T.grade(byId('num'), '70'), 1);
  assert.equal(T.grade(byId('ord'), [0, 1, 3, 2]), 2, 'two in the right place');
  assert.equal(T.grade(byId('match'), [0, null]), 1);
  assert.equal(T.grade(byId('open'), 'x'), null);
  assert.equal(T.grade(byId('mc'), null), 0);
});

test('a student never gets the answer key, and gets his own shuffle', () => {
  for (const q of Q) {
    const p = T.publicQuestion(q, 'demo-1');
    assert.equal('answer' in p, false, q.id);
    assert.equal('guide' in p, false, q.id);
  }
  const o1 = T.publicQuestion(byId('ord'), 'demo-1').items, o1b = T.publicQuestion(byId('ord'), 'demo-1').items;
  assert.deepEqual(o1, o1b, 'the same each time for the same student');
  assert.notDeepEqual(o1.map(x => x.i), [0, 1, 2, 3], 'never already in order');
  assert.deepEqual(T.publicQuestion(byId('match'), 's').words, ['וַיֹּאמֶר', 'אֵלָיו']);
});

test('what a student sends is checked against the question', () => {
  assert.equal(T.cleanAnswer(byId('mc'), 5), null);
  assert.equal(T.cleanAnswer(byId('mc'), '1'), null, 'not a number');
  assert.deepEqual(T.cleanAnswer(byId('multi'), [2, 2, 0, 9]), [2, 0]);
  assert.equal(T.cleanAnswer(byId('ord'), [0, 0, 1, 2]), null, 'every item once');
  assert.deepEqual(T.cleanAnswer(byId('ord'), [3, 2, 1, 0]), [3, 2, 1, 0]);
  assert.equal(T.cleanAnswer(byId('match'), [0]), null);
  assert.equal(T.cleanAnswer(byId('open'), 'x'.repeat(5000)).length, 3000);
  assert.equal(T.cleanAnswer(byId('tf'), 'yes'), null);
});

test('scores: the teacher’s mark wins; parts get their own grade; cells read ✓ ½ ✗ ?', () => {
  const answers = {mc: 1, multi: [0], tf: true, open: 'because'}, s1 = T.scoreOf(Q, answers, {});
  assert.equal(s1.got, 2 + 2 + 0);
  assert.equal(s1.pending, 1, 'the open answer is still to mark');
  const s2 = T.scoreOf(Q, answers, {open: 3, tf: 1});
  assert.equal(s2.got, 2 + 2 + 1 + 3);
  assert.equal(s2.pending, 0);
  assert.equal(T.cellMark(byId('multi'), [0], 2), '½');
  assert.equal(T.cellMark(byId('open'), 'x', null), '?');
  assert.equal(T.cellMark(byId('mc'), undefined, 0), '');
  const parts = T.cleanQuestions([{type: 'tf', prompt: 'a', answer: true, section: 'Rashi'}, {type: 'tf', prompt: 'b', answer: true, section: 'Translation & dikduk'}]);
  assert.deepEqual(T.gradeGroups(parts).map(g => g.name), ['Translation', 'Rashi']);
});

test('a whole perek test from the Chumash drills, ready to give', () => {
  const qs = T.fromDrills(D.setsFor(DATA, 'shemos', 3), 'שמות ג');
  assert.ok(qs.length > 30);
  assert.deepEqual([...new Set(qs.map(q => q.type))].sort(), ['match', 'mc', 'open', 'order']);
  assert.deepEqual(qs.map(T.problems).filter(Boolean), [], 'every question is ready');
  for (const q of qs.filter(x => x.type === 'mc')) assert.ok(q.options[q.answer], 'the right answer is among the choices');
  assert.deepEqual(T.gradeGroups(qs).map(g => g.name), ['Translation', 'Comprehension', 'Rashi']);
  const some = T.fromDrills(D.setsFor(DATA, 'shemos', 3), 'שמות ג', ['who']);
  assert.ok(some.every(q => /Who said it/.test(q.prompt)));
});

test('the spreadsheet: a row per student, the right answers, and nothing a spreadsheet would run', () => {
  const csv = T.resultsCsv({questions: Q}, [
    {name: '=HYPERLINK("x")', answers: {mc: 1}, marks: {}, handedIn: true},
    {name: 'Demo Student 2', answers: {mc: 0, open: 'a, "b"'}, marks: {open: 1}, handedIn: false},
  ]);
  const lines = csv.split('\r\n');
  assert.match(lines[0], /^Student,Handed in,Score,Out of,%/);
  assert.match(lines[1], /^"'=HYPERLINK\(""x""\)",yes,2,/, 'a formula is written as text');
  assert.match(csv, /Right answers,.*Aharon/);
  assert.match(csv, /"a, ""b"""/);
});
