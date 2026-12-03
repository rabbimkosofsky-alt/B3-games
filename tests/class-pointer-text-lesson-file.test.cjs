'use strict';
// A text lesson kept in My files: the text with its lines, pages, look and prepared questions
// (text-lesson-core.js, text-questions-core.js, saved-work-core.js, teacher-files-core.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../class-pointer-prototype/text-lesson-core.js');
const Q = require('../class-pointer-prototype/text-questions-core.js');
const SWC = require('../class-pointer-prototype/saved-work-core.js');
const TF = require('../class-pointer-prototype/teacher-files-core.js');
const order = ['0:0', '0:1', '0:2', '0:3', '1:0', '1:1', '1:2'];

const lesson = {
  choice: {book: 'shemos', chapter: '4', from: '1', to: '5', daf: ''}, translation: 'fill', layout: 'text',
  splits: {0: [3, 1, 3], 1: [], x: [2]}, fills: {'0.1': 'and Moshe answered', bad: 'x'},
  look: {heSize: 40}, pages: [{id: 'p1', name: 'Part 1 · ג', part: {a: '2:0', b: '2:9'}}],
  segments: [{he: 'א ב'}], fileId: 'abc', key: 'k'
};

test('a saved lesson keeps the text, lines, filled-in lines, look and pages, and nothing about students', () => {
  const file = T.lessonFile(lesson, [{id: 'q1'}]);
  assert.equal(file.kind, 'cp-text-lesson');
  assert.equal(file.version, 1);
  assert.deepEqual(file.choice, {book: 'shemos', chapter: '4', from: '1', to: '5', daf: ''});
  assert.equal(file.translation, 'fill');
  assert.deepEqual(file.splits, {0: [1, 3]});
  assert.deepEqual(file.fills, {'0.1': 'and Moshe answered'});
  assert.equal(file.look.heSize, 40);
  assert.deepEqual(file.pages, [{id: 'p1', name: 'Part 1 · ג', part: {a: '2:0', b: '2:9'}}]);
  assert.deepEqual(Object.keys(file).sort(), ['choice', 'fills', 'kind', 'layout', 'look', 'pages', 'questions', 'splits', 'translation', 'version']);
});

test('a saved file is checked before it opens', () => {
  const good = JSON.parse(JSON.stringify(T.lessonFile(lesson, [])));
  assert.ok(T.cleanLessonFile(good));
  assert.equal(T.cleanLessonFile(null), null);
  assert.equal(T.cleanLessonFile({...good, kind: 'whiteboard'}), null);
  assert.equal(T.cleanLessonFile({...good, version: 2}), null);
  assert.equal(T.cleanLessonFile({...good, choice: {book: 'nothing', chapter: '1'}}), null);
  assert.equal(T.cleanLessonFile({...good, choice: {book: 'shemos', chapter: '99'}}), null);
  const odd = T.cleanLessonFile({...good, translation: 'loud', layout: 'sideways', pages: [{id: '<x>', name: 'a', part: {a: '0:0', b: '0:1'}}, {id: 'ok', name: '<b>Part</b>', part: {a: '1:2', b: '0:0'}}]});
  assert.equal(odd.translation, 'shown');
  assert.equal(odd.layout, 'text');
  assert.deepEqual(odd.pages, [{id: 'ok', name: 'bPart/b', part: {a: '0:0', b: '1:2'}}]);
  const gemara = T.cleanLessonFile({...good, choice: {book: 'bava-metzia', daf: '21A'}});
  assert.equal(gemara?.choice.daf, '21a');
});

test('questions are saved without answers or marks, and come back ready to ask', () => {
  const sel = Q.makeQuestion('select', {prompt: 'Which words?'}, {order});
  sel.key = ['0:1', '0:2'];
  const who = Q.makeQuestion('who', {quote: ['1:0', '1:1'], who: 'משה', toWhom: 'ה׳'}, {order});
  const saved = [sel, who].map(Q.forFile);
  assert.ok(!('open' in saved[0]) && !('shown' in saved[0]));
  const back = Q.cleanSaved(JSON.parse(JSON.stringify(saved)), {known: new Set(order), textKind: 'chumash'});
  assert.equal(back.length, 2);
  assert.ok(back.every(q => q.ready === true && q.open === false && q.shown === false));
  assert.deepEqual(back[0].key, ['0:1', '0:2']);
  assert.equal(back[1].key, who.key);
  assert.deepEqual(back[1].quote, ['1:0', '1:1']);
});

test('saved questions are checked against the text they open on', () => {
  const known = new Set(order);
  const list = [
    {id: 'a1', kind: 'select', prompt: 'Q', key: ['0:1', '9:9']},
    {id: 'a1', kind: 'typed', prompt: 'Why?', key: 'Because'},
    {id: 'f1', kind: 'flow', prompt: '', key: []},
    {id: 'w1', kind: 'who', quote: ['9:9'], choices: ['a to b', 'b to a'], key: 'a to b'},
    {id: 'w2', kind: 'who', quote: ['0:0'], choices: ['a to b', 'b to a'], key: 'c to d'},
    {id: 'z', kind: 'poll', prompt: 'x'},
    {id: 's2', kind: 'select', prompt: ''}
  ];
  const back = Q.cleanSaved(list, {known, textKind: 'chumash'});
  assert.deepEqual(back.map(q => q.kind), ['select', 'typed']);
  assert.deepEqual(back[0].key, ['0:1']);
  assert.notEqual(back[1].id, 'a1', 'a repeated id gets a new one');
  assert.equal(Q.cleanSaved(list, {known, textKind: 'gemara'}).filter(q => q.kind === 'flow').length, 1);
  assert.equal(Q.cleanSaved(Array.from({length: 50}, (_, i) => ({kind: 'typed', prompt: 'Q' + i})), {known}).length, Q.LIMITS.questions);
});

test('My files: a text lesson is its own kind of file', () => {
  const meta = SWC.fileMetadata({name: 'Shemos 4:1–5', kind: 'text', savedAt: 5});
  assert.equal(meta.kind, 'text');
  const row = SWC.fileFromMetadata({name: 'abc.json', customMetadata: meta, size: 10});
  assert.equal(row.kind, 'text');
  assert.equal(row.name, 'Shemos 4:1–5');
  assert.equal(SWC.fileFromMetadata({name: 'abc.json', customMetadata: {kind: 'whiteboard'}}).kind, 'whiteboard');
  assert.equal(SWC.fileFromMetadata({name: 'abc.pdf', customMetadata: {kind: 'text'}}).kind, 'pdf');
  const items = TF.buildItems({texts: [row], boards: []}, TF.emptyPrefs());
  assert.equal(items[0].source, 'text');
  assert.equal(items[0].key, 'x-abc');
  assert.equal(TF.filterItems(items, {type: 'text'}).length, 1);
  assert.equal(TF.filterItems(items, {type: 'whiteboard'}).length, 0);
  assert.equal(TF.counts(items, TF.emptyPrefs()).text, 1);
  assert.equal(TF.typeLabel('text'), 'Text lesson');
  assert.equal(TF.search(items, 'text lesson', TF.emptyPrefs()).length, 1);
});
