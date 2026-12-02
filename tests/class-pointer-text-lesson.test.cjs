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

test('the view: fonts, sizes, background and width are checked, and the same page goes to everyone', () => {
  assert.deepEqual(T.cleanLook({heFont: 'comic', heSize: 500, enSize: 2, background: 'stripes', color: 'red', width: 50}),
    {...T.LOOK_DEFAULT, heSize: 64, enSize: 12, width: 520});
  const lesson = {title: 't', heTitle: 'h', kind: 'chumash', translation: 'shown', segments: [{n: 1, he: PASUK, en: 'x'}], fontBase: 'https://example.org/class-pointer-prototype/fonts/',
    look: {heFont: 'stam', enFont: 'calibri', heSize: 40, background: 'color', color: '#E0F2FE', width: 760, plain: true}};
  const html = T.lessonHtml(lesson);
  assert.match(html, /@font-face\{font-family:'Stam Ashkenaz CLM';src:url\('https:\/\/example\.org\/class-pointer-prototype\/fonts\/StamAshkenazCLM\.ttf'\)\}/);
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Carlito/);
  assert.match(html, /background:#e0f2fe/);
  assert.match(html, /\.page\{max-width:672px/);
  assert.match(html, /\.he\{width:60%;font-size:40px/);
  assert.doesNotMatch(html, /[\u05B0-\u05BC\u0591-\u05AF]/, 'without nekudos and trope');
  assert.match(html.replace(/<[^>]+>/g, ''), /כי־דבר/, 'the maqaf stays, with no space after it');
  assert.match(html, /<span class="w" data-w="0:10">כי־<\/span><span class="w" data-w="0:11">דבר<\/span>/, 'words joined by a maqaf are two words');
  assert.equal(T.plainText('בְּרֵאשִׁ֖ית'), 'בראשית');
});

test('By line: each line has its own translation — a guess cut at natural pauses, or a teichen table from the teacher\'s PDF', () => {
  const g = T.guessLineTranslations('Adonoy said to Moshe, "Reach out your hand and grasp its tail." He reached out his hand and took hold of it, and it became a rod in his hand.', [3, 2, 3, 4]);
  assert.equal(g.length, 4, 'one piece per line');
  assert.equal(g.join(' '), 'Adonoy said to Moshe, "Reach out your hand and grasp its tail." He reached out his hand and took hold of it, and it became a rod in his hand.', 'nothing lost, nothing added');
  assert.ok(g.every(Boolean), 'no empty line');
  assert.match(g[2], /,$/, 'a cut at a comma when one is close');
  assert.deepEqual(T.guessLineTranslations('One line.', [5]), ['One line.']);
  const lesson = {kind: 'chumash', splits: {}, segments: [{n: 1, he: PASUK, en: 'And Hashem became angry with Moshe, and He said, "Is there not Aharon your brother, the Levi?"'}]};
  const fills = T.guessFills(lesson);
  assert.equal(Object.keys(fills).length, T.textRows(PASUK, 'chumash').length, 'every line of the table gets a piece');
  const got = T.teichenToLesson([{words: ['0:0', '0:1'], given: 'angry'}, {words: ['0:2'], given: 'Hashem'}, {words: ['1:0'], given: 'x'}, {words: ['1:1', '1:2'], given: ''}], 2);
  assert.deepEqual(got.splits, {0: [2], 1: [1]});
  assert.deepEqual(got.fills, {'0.0': 'angry', '0.1': 'Hashem', '1.0': 'x'});
  const html = T.lessonHtml({title: 't', heTitle: 'h', kind: 'chumash', translation: 'lines', segments: [{n: 1, he: PASUK, en: 'x'}], fills: {'0.0': 'Hashem was angry'}});
  assert.match(html, /<td class="en fill line" data-fill="0\.0">Hashem was angry<\/td>/);
});
