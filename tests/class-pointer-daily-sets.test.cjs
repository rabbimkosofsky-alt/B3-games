// Daily sets: what is kept of the questions (kinds and wording only) and how saved sets are checked; the sets file is not one of My files.
const test = require('node:test'), assert = require('node:assert');
const Q = require('../class-pointer-prototype/text-questions-core.js');
const Core = require('../class-pointer-prototype/saved-work-core.js');

test('a daily set keeps each question\'s kind and wording, nothing tied to the passage', () => {
  const set = Q.dailySetFrom([
    {kind: 'who', prompt: '  Who said it,   and to whom? ', quote: ['0:1', '0:2'], choices: ['a', 'b'], key: 'a'},
    {kind: 'match', prompt: 'Match', words: [{id: 'w1', ids: ['0:0']}], key: {w1: 'o1'}},
    {kind: 'typed', prompt: 'Why?', key: 'Because'},
    {kind: 'nope', prompt: 'x'}, null
  ]);
  assert.deepEqual(set, [{kind: 'who', prompt: 'Who said it, and to whom?'}, {kind: 'match', prompt: 'Match'}, {kind: 'typed', prompt: 'Why?'}]);
});

test('saved sets are checked: bad ids, empty names, empty or unknown questions and repeats are left out', () => {
  const out = Q.cleanDailySets({sets: [
    {id: 'abcd1', name: ' Chumash  daily ', questions: [{kind: 'teichen', prompt: ''}, {kind: 'bad'}], savedAt: 5},
    {id: 'abcd1', name: 'Again', questions: [{kind: 'typed', prompt: 'x'}]},
    {id: 'BAD!', name: 'x', questions: [{kind: 'typed', prompt: 'x'}]},
    {id: 'efgh2', name: '', questions: [{kind: 'typed', prompt: 'x'}]},
    {id: 'ijkl3', name: 'Empty', questions: [{kind: 'bad'}]}
  ]});
  assert.deepEqual(out, [{id: 'abcd1', name: 'Chumash daily', questions: [{kind: 'teichen', prompt: ''}], savedAt: 5}]);
  assert.deepEqual(Q.cleanDailySets(null), []);
  assert.equal(Q.cleanDailySets({sets: Array.from({length: 40}, (_, i) => ({id: 'set' + i + 'aa', name: 'S' + i, questions: [{kind: 'typed', prompt: 'q'}]}))}).length, Q.SET_LIMITS.sets);
});

test('the daily sets file is not listed among My files', () => {
  assert.equal(Core.DAILY_SETS_ID, 'cp-daily-sets');
  assert.equal(Core.fileFromMetadata({name: 'cp-daily-sets.json', customMetadata: {kind: 'sets', displayName: 'Daily sets'}}), null);
  assert.equal(Core.fileFromMetadata({name: 'abc123.json', customMetadata: {kind: 'text', displayName: 'Shemos 4'}}).kind, 'text');
});
