'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../class-pointer-prototype/chumash-drills.js');
const DATA = require('../class-pointer-prototype/chumash-drills-data.js');
const P = require('../class-pointer-prototype/poll-core.js');
const C = require('../class-pointer-prototype/class-tools-core.js');

// Shemos 11:2 as Sefaria gives it: nekudos, trope, and a paseq (׀) standing as a word of its own.
const PASUK_11_2 = 'דַּבֶּר־נָ֖א בְּאׇזְנֵ֣י הָעָ֑ם וְיִשְׁאֲל֞וּ אִ֣ישׁ ׀ מֵאֵ֣ת רֵעֵ֗הוּ וְאִשָּׁה֙ מֵאֵ֣ת רְעוּתָ֔הּ כְּלֵי־כֶ֖סֶף וּכְלֵ֥י זָהָֽב׃';

test('the data is only data: Shemos 1–13, every item tagged with a pasuk', () => {
  const src = require('node:fs').readFileSync(require.resolve('../class-pointer-prototype/chumash-drills-data.js'), 'utf8');
  const code = src.replace(/"([^"\\]|\\.)*"/g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  assert.deepEqual((code.match(/function|=>|fetch|import|document|`/g) || []).filter(x => x !== 'function'), [], 'no code in the data');
  assert.equal((code.match(/function/g) || []).length, 1, 'only the wrapper');
  for (let c = 1; c <= 13; c++) {
    const s = D.setsFor(DATA, 'shemos', c);
    assert.ok(s && s.who.length && s.words.length && s.taitch.length && s.questions.length, 'perek ' + c);
    for (const list of Object.values(s)) for (const item of list) assert.ok(D.pasukRange(item.p), `perek ${c}: ${item.p}`);
  }
  assert.equal(D.setsFor(DATA, 'shemos', 14), null);
  assert.equal(D.setsFor(DATA, 'bereishis', 1), null);
});

test('Hebrew pasuk numbers and ranges; only the drills for the pesukim on the screen', () => {
  assert.equal(D.heVal('טו'), 15);
  assert.equal(D.heVal('כב'), 22);
  assert.deepEqual(D.pasukRange('א–ד'), [1, 4]);
  assert.deepEqual(D.pasukRange('יד'), [14, 14]);
  assert.equal(D.pasukRange('x'), null);
  const all = D.setsFor(DATA, 'shemos', 1), some = D.forPesukim(all, 15, 19);
  assert.ok(D.count(some) > 0 && D.count(some) < D.count(all));
  assert.ok(some.who.every(i => { const [a, b] = D.pasukRange(i.p); return a <= 19 && b >= 15; }));
});

test('every Who said it and Word builder item makes a poll the poll accepts, with the right answer among the choices', () => {
  let n = 0;
  for (let c = 1; c <= 13; c++) {
    const s = D.setsFor(DATA, 'shemos', c);
    for (const [list, make] of [[s.who, D.whoPoll], [s.words, D.wordPoll]]) for (const item of list) {
      const poll = make(item, 'שמות');
      assert.doesNotThrow(() => P.create('custom', poll.question, poll.answers, 'x', 60), poll.question);
      assert.ok(poll.answers.includes(poll.right));
      n++;
    }
  }
  assert.ok(n > 150);
});

test('taitch pieces become the lines of the table: the paseq is skipped, the word numbers stay', () => {
  const item = D.setsFor(DATA, 'shemos', 11).taitch.find(t => t.p === 'ב');
  const plan = D.taitchPlan(PASUK_11_2, item.pairs);
  assert.ok(plan);
  // Words (a maqaf makes two): 0 דבר־ 1 נא 2 באזני 3 העם 4 וישאלו 5 איש 6 ׀ 7 מאת 8 רעהו 9 ואשה 10 מאת 11 רעותה 12 כלי־ 13 כסף 14 וכלי 15 זהב
  assert.deepEqual(plan.splits, [2, 4, 5, 9, 12, 14]);
  assert.deepEqual(plan.rows.map(r => r.row), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(plan.rows[0].meaning, item.pairs[0][1]);
  assert.equal(D.taitchPlan(PASUK_11_2, [['בראשית', 'in the beginning']]), null, 'a piece that is not there');
  // ה׳ and אֱלֹקִים on the sheets match the Name and אֱלֹהִים in the text.
  assert.equal(D.norm('יְהוָ֖ה'), D.norm('ה׳'));
  assert.equal(D.norm('לַיהוָה'), D.norm('לַה׳'));
  assert.equal(D.norm('אֱלֹהִ֑ים'), D.norm('אֱלֹקִים'));
});

test('cards: the answer goes to students only when the teacher shows it', () => {
  const card = D.orderCard({p: 'א–ה', items: ['one', 'two', 'three']}, 'שמות א');
  assert.deepEqual([...card.items].sort(), ['one', 'three', 'two']);
  const hidden = C.cardWire({...card, id: 'c1', shown: false});
  assert.equal('answerItems' in hidden, false);
  assert.deepEqual(C.cleanCard(hidden).answerItems, []);
  const shown = C.cleanCard(C.cardWire({...card, id: 'c1', shown: true}));
  assert.deepEqual(shown.answerItems, ['one', 'two', 'three']);
  assert.equal(C.cleanCard({type: 'tools-card', on: true, id: 'x', kind: 'script'}), null);
  const q = C.cleanCard(C.cardWire({...D.questionCard({p: 'ה', r: 1, q: 'Why?', a: 'Because.'}, 'שמות א'), id: 'q', shown: false}));
  assert.equal(q.title, 'Rashi question (שמות א ה)');
  assert.equal(q.answer, '');
});

test('quiz board with questions: students see the question of the opened tile, never its answer', () => {
  const qs = D.setsFor(DATA, 'shemos', 3).questions;
  const b = C.newBoard({tiles: 12, teams: 2, seed: 5, questions: qs});
  assert.equal(b.tiles.filter(t => t.q).length, 12);
  b.openTile = 2;
  const wire = C.quizWire(b);
  assert.equal(wire.tiles[2].q, b.tiles[2].q);
  assert.equal(JSON.stringify(wire).includes(b.tiles[2].a), false, 'no answer guide goes out');
  assert.equal(wire.tiles.filter(t => t.q).length, 1, 'only the opened tile’s question');
  assert.equal(C.cleanQuiz(wire).tiles[2].q, b.tiles[2].q);
});
