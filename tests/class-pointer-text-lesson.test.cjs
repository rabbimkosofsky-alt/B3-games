'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../class-pointer-prototype/text-lesson-core.js');

const PASUK = 'וַיִּחַר־אַף יְהוָה בְּמֹשֶׁה וַיֹּאמֶר הֲלֹא אַהֲרֹן אָחִיךָ הַלֵּוִי יָדַעְתִּי כִּי־דַבֵּר יְדַבֵּר הוּא';

test('choices become Sefaria references with Hebrew titles', () => {
  const r = T.refFor({book: 'shemos', chapter: 4, from: 14, to: 17});
  assert.equal(r.ref, 'Exodus 4:14-17');
  assert.equal(r.heTitle, 'שמות ד');
  assert.equal(r.first, 14);
  assert.equal(T.refFor({book: 'bava-metzia', daf: '21a'}).ref, 'Bava Metzia 21a');
  assert.equal(T.refFor({book: 'bava-metzia', daf: '200a'}), null, 'no such daf');
  assert.equal(T.refFor({book: 'shemos', chapter: 41}), null, 'no such perek');
  assert.equal(T.hebNum(15), 'טו');
  assert.equal(T.hebNum(16), 'טז');
});

test('rows: the teacher splits and joins lines; typed translations stay on their line', () => {
  const n = T.words(PASUK).length;
  assert.deepEqual(T.textRows(PASUK, 'chumash', [2, 4]), [[0, 1], [2, 3], [4, n - 1]]);
  assert.deepEqual(T.toggleSplit(PASUK, 'chumash', [2, 4], 6), [2, 4, 6]);
  assert.deepEqual(T.toggleSplit(PASUK, 'chumash', [2, 4], 4), [2], 'first word of a line joins it to the line above');
  const before = T.textRows(PASUK, 'chumash', [2, 4]), after = T.textRows(PASUK, 'chumash', [4]);
  assert.deepEqual(T.remapFills({'0.0': 'angry', '0.2': 'and he said'}, 0, before, after), {'0.0': 'angry', '0.1': 'and he said'});
});

test('the lesson page: a table with blank lines, Hebrew pasuk numbers, and nothing that runs', () => {
  const lesson = {title: 'Shemos 4:14', heTitle: 'שמות ד', kind: 'chumash', translation: 'fill', segments: [{n: 14, he: PASUK, en: 'Hashem became angry'}],
    credits: [{title: 'Miqra <script>', license: 'CC0'}], splits: {0: [4]}, fills: {'0.1': 'Aharon your brother'}};
  const html = T.lessonHtml(lesson);
  assert.match(html, /<b class="n">יד<\/b>/);
  assert.equal((html.match(/data-fill=/g) || []).length, 2);
  assert.match(html, /data-fill="0.1">Aharon your brother</);
  assert.doesNotMatch(html, /<script/, 'text from outside is escaped');
  assert.match(T.lessonHtml({...lesson, translation: 'shown'}), /rowspan="2">Hashem became angry</);
  assert.match(T.lessonHtml({...lesson, translation: 'hidden'}), /class="flow"/);
});

test('Select words: its own permission; a turn lets one student; only words of the lesson', () => {
  const perm = {policy: 'selected', selected: ['s1'], turn: null};
  assert.equal(T.mayChooseWords(perm, 's1'), true);
  assert.equal(T.mayChooseWords(perm, 's2'), false);
  assert.equal(T.mayChooseWords({...perm, turn: 's2'}, 's2'), true);
  assert.equal(T.mayChooseWords({policy: 'everyone'}, 's3'), true);
  assert.equal(T.mayChooseWords({policy: 'nobody', turn: null}, 's1'), false);
  const lesson = {segments: [{he: PASUK}]};
  assert.deepEqual(T.cleanWords(['0:1', '0:1', '0:99', '5:0', 'x', '0:2'], lesson), ['0:1', '0:2']);
  assert.deepEqual(T.cleanFills({'0.0': '  angry  ', 'x': 'no', '0.1': ''}), {'0.0': 'angry'});
});
