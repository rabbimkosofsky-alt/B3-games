'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../class-pointer-prototype/text-lesson-core.js');

const PASUK = 'וַיִּחַר־אַף יְהוָה בְּמֹשֶׁה וַיֹּאמֶר הֲלֹא אַהֲרֹן אָחִיךָ הַלֵּוִי יָדַעְתִּי כִּי־דַבֵּר יְדַבֵּר הוּא';

test('choices become Sefaria references with Hebrew titles', () => {
  const r = T.refFor({book: 'shemos', chapter: 4, from: 14, to: 17});
  assert.equal(r.ref, 'Exodus 4:14-17');
  assert.equal(r.heTitle, 'שמות ד, יד–יז');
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

test('the text is a card the teacher moves around the canvas: kept inside the canvas, the same page for everyone', () => {
  assert.equal(T.LOOK_DEFAULT.pos, null, 'Left / Middle / Right until the teacher moves it');
  assert.deepEqual(T.cleanLook({pos: {x: 900, y: -40}, width: 620}).pos, {x: 468, y: 0}, 'kept inside the canvas');
  assert.equal(T.cleanLook({pos: {x: 'a', y: 3}}).pos, null);
  const css = T.lookCss({pos: {x: 30, y: 200}, width: 620});
  assert.match(css, new RegExp('body\{min-height:' + T.CANVAS_H + 'px;position:relative\}\.page\{position:absolute;left:30px;top:200px;width:532px\}'), 'a canvas of a fixed height: drawings stay in place');
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'class-pointer-prototype', 'text-lesson.js'), 'utf8');
  assert.match(js, /if\(key==='align'\)next\.pos=null;/, 'Left / Middle / Right puts it back');
  assert.match(js, /setLook\('pos',\{x:Math\.round\(d\.box\.left\),y:Math\.round\(d\.box\.top\)\},\{keepMarks:true\}\);/, 'moving keeps the drawings');
  assert.match(js, /if\(marks\?\.length\)B\.restoreMarks\?\.\(marks\);/);
});

test('the tzuras hadaf: zoom buttons in the Text panel use the lesson\'s own zoom, so the class follows', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'class-pointer-prototype', 'text-lesson.js'), 'utf8');
  assert.match(js, /data-a="daf-zoom-in"/);
  assert.match(js, /if\(a==='daf-zoom-in'\|\|a==='daf-zoom-out'\|\|a==='daf-whole'\)\{const title=a==='daf-zoom-in'\?'Zoom in':a==='daf-zoom-out'\?'Zoom out':'Fit the page';/);
});

test('a page from part of the text: just its lines, the same word ids, its name under the title', () => {
  assert.deepEqual(T.cleanPart({a: '2:3', b: '0:1'}), {a: '0:1', b: '2:3'}, 'either order');
  assert.equal(T.cleanPart({a: 'x', b: '0:1'}), null);
  assert.deepEqual(T.partOf({a: '1:2', b: '2:1'}, 0, 0, 5), [1, 0], 'before the part: none');
  assert.deepEqual(T.partOf({a: '1:2', b: '2:1'}, 1, 0, 5), [2, 5]);
  assert.deepEqual(T.partOf({a: '1:2', b: '2:1'}, 2, 0, 5), [0, 1]);
  const L = {title: 'Shemos 4:1–3', heTitle: 'h', kind: 'chumash', translation: 'shown', segments: [{n: 1, he: 'א ב ג', en: 'one'}, {n: 2, he: 'ד ה ו', en: 'two'}, {n: 3, he: 'ז ח', en: 'three'}], part: {a: '1:0', b: '1:2'}, partLabel: 'Part 1 · ב'};
  const html = T.lessonHtml(L).replace(/<style[\s\S]*?<\/style>/, '');
  assert.deepEqual(html.match(/data-w="[^"]+"/g), ['data-w="1:0"', 'data-w="1:1"', 'data-w="1:2"']);
  assert.match(html, /<p class="sub">Shemos 4:1–3 · Part 1 · ב<\/p>/);
  assert.ok(!/one|three/.test(html) && /two/.test(html), 'only its own translation');
});
