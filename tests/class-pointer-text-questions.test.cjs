'use strict';
// Questions on the text that the teacher makes during class (text-questions-core.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../class-pointer-prototype/text-questions-core.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const order = ['0:0', '0:1', '0:2', '0:3', '1:0', '1:1', '1:2'];

test('the four kinds, and the Gemara Brura parts from the Classroom app', () => {
  assert.deepEqual(Object.keys(Q.KINDS), ['select', 'who', 'typed', 'flow', 'quote', 'mark', 'order', 'sort', 'teichen', 'amdat', 'match', 'wordbox', 'trope', 'timeline', 'family_tree', 'rashi']);
  assert.deepEqual(Q.SUGYA_PARTS.map(p => p.he), ['פתיחה', 'השלמה', 'שאלת בירור', 'קושיה', 'סתירה', 'תשובה מבארת', 'אוקימתא', 'סיוע', 'מסקנה']);
  assert.deepEqual(Object.keys(Q.LAYOUTS), ['side', 'below']);
});

test('words are chosen by the first and the last word, in either order; the same words again take them off', () => {
  assert.deepEqual(Q.rangeIds(order, '1:1', '0:2'), ['0:2', '0:3', '1:0', '1:1']);
  let ids = Q.toggleRange([], order, '0:1', '0:2');
  ids = Q.toggleRange(ids, order, '1:0', '1:0');
  assert.deepEqual(ids, ['0:1', '0:2', '1:0']);
  assert.deepEqual(Q.toggleRange(ids, order, '0:2', '0:1'), ['1:0']);
});

test('making a question: each kind needs what it needs', () => {
  assert.equal(Q.makeQuestion('select', {prompt: ' '}), null, 'a question needs words');
  const s = Q.makeQuestion('select', {prompt: 'Which words show he was afraid?'}, {n: 1});
  assert.equal(s.color, Q.COLORS[1]);
  assert.deepEqual(s.key, []);
  assert.equal(Q.makeQuestion('flow', {}, {textKind: 'chumash'}), null, 'shakla v\'tarya is for Gemara');
  assert.match(Q.makeQuestion('flow', {}, {textKind: 'gemara'}).prompt, /sugya/);
  assert.equal(Q.makeQuestion('who', {quote: ['0:1'], who: 'משה', toWhom: 'משה'}, {order}), null, 'two different people');
  assert.equal(Q.makeQuestion('who', {quote: ['9:9'], who: 'משה', toWhom: 'ה׳'}, {order}), null, 'the quote must be in this text');
  const w = Q.makeQuestion('who', {quote: ['0:1', '0:2'], who: 'מֹשֶׁה', toWhom: 'ה׳'}, {order, rnd: () => 0.5});
  assert.equal(w.key, 'מֹשֶׁה to ה׳');
  assert.equal(w.choices.length, 4);
  assert.ok(w.choices.includes('ה׳ to מֹשֶׁה'), 'the other way round is always a choice');
  assert.equal(new Set(w.choices).size, 4);
});

test('wrong choices come from earlier questions first', () => {
  const c = Q.whoChoices('פַּרְעֹה', 'מֹשֶׁה', {past: [{who: 'יִתְרוֹ', toWhom: 'מֹשֶׁה'}], rnd: () => 0});
  assert.ok(c.choices.includes('יִתְרוֹ to מֹשֶׁה'));
  assert.ok(c.choices.includes('מֹשֶׁה to פַּרְעֹה'));
});

test('students do not get the answer until the teacher shows it', () => {
  const w = Q.makeQuestion('who', {quote: ['0:1'], who: 'א', toWhom: 'ב'}, {order});
  assert.equal('key' in Q.forStudents(w), false);
  assert.equal(Q.forStudents({...w, shown: true}).key, w.key);
  const t = Q.makeQuestion('typed', {prompt: 'Why?', model: 'Because'});
  assert.equal('key' in Q.forStudents(t), false);
});

test('a student\'s answer is checked on the teacher\'s screen', () => {
  const known = new Set(order);
  const s = {...Q.makeQuestion('select', {prompt: 'q'}), key: ['0:1', '0:2']};
  assert.deepEqual(Q.cleanAnswer(s, ['0:2', '0:1', '0:1', '7:7', 'x'], known), ['0:2', '0:1']);
  assert.equal(Q.check(s, ['0:2', '0:1']), true);
  assert.equal(Q.check(s, ['0:1']), false);
  assert.equal(Q.cleanAnswer({...s, open: false}, ['0:1'], known), undefined, 'a closed question takes no answers');
  const w = Q.makeQuestion('who', {quote: ['0:1'], who: 'א', toWhom: 'ב'}, {order});
  assert.equal(Q.cleanAnswer(w, 'not a choice'), undefined);
  assert.equal(Q.check(w, Q.cleanAnswer(w, w.key)), true);
  const t = Q.makeQuestion('typed', {prompt: 'Why?'});
  assert.equal(Q.cleanAnswer(t, '  a  long\n answer '), 'a long answer');
  assert.equal(Q.cleanAnswer(t, 'x'.repeat(900)).length, Q.LIMITS.typed);
});

test('shakla v\'tarya: a word belongs to one part; the same part again erases it; it is checked word by word', () => {
  let spans = Q.markSpan([], order, '0:0', '0:1', 'opening');
  spans = Q.markSpan(spans, order, '0:1', '0:3', 'clarify');
  assert.deepEqual(spans, [{cat: 'opening', ids: ['0:0']}, {cat: 'clarify', ids: ['0:1', '0:2', '0:3']}]);
  assert.deepEqual(Q.markSpan(spans, order, '0:1', '0:3', 'clarify'), [{cat: 'opening', ids: ['0:0']}]);
  assert.deepEqual(Q.cleanSpans([{cat: 'nope', ids: ['0:0']}, {cat: 'support', ids: ['0:0', '0:1']}, {cat: 'opening', ids: ['0:1']}], new Set(order)),
    [{cat: 'support', ids: ['0:0']}, {cat: 'opening', ids: ['0:1']}], 'a later mark takes the word over');
  const q = {kind: 'flow', key: [{cat: 'opening', ids: ['0:0']}, {cat: 'clarify', ids: ['0:1', '0:2', '0:3']}]};
  assert.equal(Q.check(q, spans), true);
  assert.equal(Q.check(q, [{cat: 'opening', ids: ['0:0', '0:1', '0:2', '0:3']}]), false);
});

test('a student\'s screen only takes a clean state from the teacher', () => {
  const st = Q.cleanStudentState({type: 'text-q-state', lessonId: 'abc', layout: 'sideways', follow: false,
    questions: [{id: 'q1', kind: 'select', prompt: 'x'.repeat(500), color: 'red', open: true}, {id: 'q2', kind: 'evil'}, {id: 'q3', kind: 'who', quote: ['0:1', '<b>'], choices: ['a', 'b', 'c', 'd', 'e'], open: true, shown: true, key: 'a'}],
    mine: {q1: ['0:1', 'nope'], q3: 'zzz'}, board: [{name: 'Avi', color: 'javascript:', ids: ['0:2']}]});
  assert.equal(st.layout, 'side');
  assert.equal(st.follow, false);
  assert.deepEqual(st.questions.map(q => q.id), ['q1', 'q3']);
  assert.equal(st.questions[0].prompt.length, Q.LIMITS.prompt);
  assert.equal(st.questions[0].color, Q.COLORS[0]);
  assert.deepEqual(st.questions[1].quote, ['0:1']);
  assert.equal(st.questions[1].choices.length, 4);
  assert.deepEqual(st.mine, {q1: ['0:1']}, 'an answer that is not one of the choices is dropped');
  assert.equal(st.board[0].color, '#2563eb');
});

test('the screens: one card in the side dock; students see the questions beside or below the text, scrolling on their own', () => {
  const html = read('class-pointer-prototype/classroom.html');
  assert.match(html, /text-lesson\.js\?v=[\w-]+"><\/script><script defer src="text-questions-core\.js\?v=[\w-]+"><\/script><script defer src="text-questions\.js\?v=/);
  assert.match(html, /text-questions\.css\?v=/);
  const js = read('class-pointer-prototype/text-questions.js');
  assert.match(js, /\(\$\('cpDock'\)\|\|document\.body\)\.appendChild\(card\)/);
  assert.match(js, /window\.ClassPointerPdf\?\.setOwnScroll\?\.\(!S\.follow\)/, 'follow off: each boy scrolls the text himself');
  const css = read('class-pointer-prototype/text-questions.css');
  assert.match(css, /\.cp-q-scroll\{[^}]*overflow:auto;overscroll-behavior:contain/);
  assert.match(css, /\.cp-q-list\{[^}]*overflow:auto/, 'the teacher\'s list scrolls on its own too');
  const pdf = read('class-pointer-prototype/pdf-mode.js');
  assert.match(pdf, /if\(lay&&docId===message\.id&&!ownScroll\)applyView\(view\);/);
  const lessonJs = read('class-pointer-prototype/text-lesson.js');
  assert.match(lessonJs, /if\(typeof message\?\.type==='string'&&message\.type\.startsWith\('text-q-'\)\)\{if\(!isTeacher\)/, 'students take question state only from the teacher');
});

test('the teacher marks an open (typed) answer; the student only gets a known mark', () => {
  assert.deepEqual(Object.keys(Q.MARKS), ['right', 'half', 'wrong']);
  const st = Q.cleanStudentState({type: 'text-q-state', questions: [{id: 'q1', kind: 'typed', prompt: 'Why?', open: true}], marked: {q1: 'half', q2: 'right', x: 'evil'}});
  assert.deepEqual(st.marked, {q1: 'half'}, 'only marks of questions he has, and only right / half / wrong');
  const js = read('class-pointer-prototype/text-questions.js');
  assert.match(js, /if\(what==='tmark'\)\{/);
  assert.match(js, /Keep typing undisturbed: only the teacher's mark under the box changes\./);
});

test('Quote and narration, and Mark words: parts of the text, as in the Classroom app', () => {
  assert.deepEqual(Q.SPAN_KINDS, ['flow', 'quote', 'mark']);
  assert.deepEqual(Q.partsFor('quote').map(p => p.id), ['quote', 'narration']);
  assert.deepEqual(Q.partsFor('mark').map(p => p.id), ['mark']);
  const quote = Q.makeQuestion('quote', {prompt: ''}, {order});
  assert.equal(quote.prompt, 'Mark what is said (the quote) and the narration.');
  assert.equal(Q.makeQuestion('quote', {}, {order, textKind: 'chumash'}).kind, 'quote', 'not only for Gemara');
  assert.equal(Q.makeQuestion('mark', {prompt: ''}, {order}), null, 'Mark words needs its question');
  const mark = Q.makeQuestion('mark', {prompt: 'Mark the words Hashem says'}, {order});
  const known = new Set(order);
  // Only the kind's own parts are kept.
  assert.deepEqual(Q.cleanAnswer(quote, [{cat: 'quote', ids: ['0:1']}, {cat: 'opening', ids: ['0:2']}, {cat: 'narration', ids: ['0:0']}], known), [{cat: 'quote', ids: ['0:1']}, {cat: 'narration', ids: ['0:0']}]);
  assert.deepEqual(Q.cleanAnswer(mark, [{cat: 'quote', ids: ['0:1']}, {cat: 'mark', ids: ['0:2', '0:3']}], known), [{cat: 'mark', ids: ['0:2', '0:3']}]);
  // Right when every marked word has the teacher's part and nothing is missing.
  quote.key = [{cat: 'narration', ids: ['0:0']}, {cat: 'quote', ids: ['0:1', '0:2']}];
  assert.equal(Q.check(quote, [{cat: 'narration', ids: ['0:0']}, {cat: 'quote', ids: ['0:1', '0:2']}]), true);
  assert.equal(Q.check(quote, [{cat: 'quote', ids: ['0:0', '0:1', '0:2']}]), false);
  // Saved and opened again, and what a student's screen accepts.
  const back = Q.cleanSaved([Q.forFile(quote), Q.forFile(mark)], {known, textKind: 'chumash'});
  assert.deepEqual(back.map(q => q.kind), ['quote', 'mark']);
  assert.deepEqual(back[0].key, quote.key);
  const st = Q.cleanStudentState({type: 'text-q-state', questions: [{...Q.forStudents({...quote, shown: true}), key: [{cat: 'opening', ids: ['0:0']}, ...quote.key]}]});
  assert.deepEqual(st.questions[0].key, quote.key);
});

test('Put in order, and Sort into columns: no text needed; the answer stays with the teacher', () => {
  const order = Q.makeQuestion('order', {prompt: '', events: ['Moshe at the bush', ' ', 'The staff becomes a snake', 'The hand becomes white', 'Moshe at the bush']}, {});
  assert.equal(order.prompt, 'Put these in order.');
  assert.equal(order.items.length, 3);
  assert.notDeepEqual(order.items.map(e => e.id), order.key, 'never handed out in the right order');
  assert.equal(Q.makeQuestion('order', {events: ['only one']}, {}), null);
  const st = Q.forStudents(order);
  assert.ok(!('key' in st) && st.items.length === 3);
  assert.equal(Q.cleanAnswer(order, order.key.slice().reverse()).length, 3);
  assert.equal(Q.cleanAnswer(order, order.key.slice(1)), undefined, 'every item, once');
  assert.equal(Q.check(order, order.key), true);
  assert.equal(Q.check(order, order.key.slice().reverse()), false);

  const sort = Q.makeQuestion('sort', {columns: [{label: 'Days 1–3', items: ['light', 'sky']}, {label: 'Days 4–6', items: ['sun', 'fish']}, {label: '', items: ['x']}]}, {});
  assert.deepEqual(sort.columns, [{id: 'c1', label: 'Days 1–3'}, {id: 'c2', label: 'Days 4–6'}]);
  assert.equal(sort.items.length, 4);
  const right = Object.fromEntries(sort.items.map(it => [it.id, sort.key[it.id]]));
  assert.equal(Q.check(sort, right), true);
  assert.equal(Q.check(sort, {...right, [sort.items[0].id]: right[sort.items[0].id] === 'c1' ? 'c2' : 'c1'}), false);
  assert.deepEqual(Q.cleanAnswer(sort, {[sort.items[0].id]: 'c9', nope: 'c1'}), {});
  assert.equal(Q.makeQuestion('sort', {columns: [{label: 'A', items: ['a', 'b']}]}, {}), null, 'two columns at least');

  // Saved and opened again; and what a student's screen accepts.
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([order, sort].map(Q.forFile))), {});
  assert.deepEqual(back.map(q => q.kind), ['order', 'sort']);
  assert.deepEqual(back[0].key, order.key);
  assert.deepEqual(back[1].key, sort.key);
  const shown = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents({...order, shown: true}), Q.forStudents(sort)], mine: {[sort.id]: right}});
  assert.deepEqual(shown.questions[0].key, order.key);
  assert.equal(shown.questions[1].columns.length, 2);
  assert.deepEqual(shown.mine[sort.id], right);
});

test('Teichen: a box for each line of the text, marked by the teacher', () => {
  const t = Q.makeQuestion('teichen', {prompt: '', lines: [['0:0', '0:1'], ['0:2', '0:3', '9:9'], []]}, {order});
  assert.equal(t.prompt, 'Write the teichen of each line.');
  assert.deepEqual(t.lines, [['0:0', '0:1'], ['0:2', '0:3']]);
  assert.equal(Q.makeQuestion('teichen', {lines: []}, {order}), null);
  assert.ok(Q.MARKED_KINDS.includes('teichen'));
  assert.deepEqual(Q.forStudents(t).lines, t.lines);
  assert.deepEqual(Q.cleanAnswer(t, {0: ' and he answered ', 1: '', 5: 'x', a: 'y'}), {0: 'and he answered'});
  assert.equal(Q.check(t, {0: 'x'}), null, 'the teacher marks it');
  const back = Q.cleanSaved([Q.forFile(t)], {known: new Set(order)});
  assert.deepEqual(back[0].lines, t.lines);
  const st = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents(t)], mine: {[t.id]: {1: 'they will not'}}});
  assert.deepEqual(st.questions[0].lines, t.lines);
  assert.deepEqual(st.mine[t.id], {1: 'they will not'});
});

test('Amdat (Mishnayos only): the rows are who says it; each boy writes מקרה, דין, טעם; the teacher marks it', () => {
  assert.equal(Q.makeQuestion('amdat', {rows: ['בית שמאי']}, {textKind: 'chumash'}), null);
  const a = Q.makeQuestion('amdat', {prompt: '', rows: [' בית שמאי ', '', 'בית הלל']}, {textKind: 'mishna'});
  assert.deepEqual(a.rows, ['בית שמאי', 'בית הלל']);
  assert.ok(Q.MARKED_KINDS.includes('amdat'));
  assert.deepEqual(Q.AMDAT_COLS.map(c => c.he), ['אומר', 'מקרה', 'דין', 'טעם']);
  assert.deepEqual(Q.cleanAnswer(a, {'0.1': ' soaking ink ', '1.3': 'x', '2.1': 'no such row', '0.0': 'the name is given', '0.2': ''}), {'0.1': 'soaking ink', '1.3': 'x'});
  assert.equal(Q.check(a, {'0.1': 'x'}), null);
  assert.deepEqual(Q.cleanSaved([Q.forFile(a)], {textKind: 'mishna'})[0].rows, a.rows);
  assert.equal(Q.cleanSaved([Q.forFile(a)], {textKind: 'chumash'}).length, 0);
  assert.deepEqual(Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents(a)]}).questions[0].rows, a.rows);
});

test('Match translations: words on the text, each matched to its translation (mixed up for the boys)', () => {
  const m = Q.makeQuestion('match', {prompt: '', pairs: [{ids: ['0:1'], text: 'answered'}, {ids: ['0:2', '0:3'], text: 'and said'}, {ids: ['9:9'], text: 'nothing'}, {ids: ['1:0'], text: 'answered'}]}, {order});
  assert.equal(m.prompt, 'Match each word to its translation.');
  assert.deepEqual(m.words, [{id: 'w1', ids: ['0:1']}, {id: 'w2', ids: ['0:2', '0:3']}], 'words not in the text and repeated translations are left out');
  assert.equal(m.options.length, 2);
  assert.equal(Q.makeQuestion('match', {pairs: [{ids: ['0:1'], text: 'a'}]}, {order}), null, 'two at least');
  const st = Q.forStudents(m);
  assert.ok(!('key' in st) && st.options.length === 2 && st.words.length === 2);
  const right = {w1: m.key.w1, w2: m.key.w2};
  assert.equal(Q.check(m, right), true);
  assert.equal(Q.check(m, {w1: m.key.w2, w2: m.key.w1}), false);
  assert.deepEqual(Q.cleanAnswer(m, {w1: m.key.w1, w9: m.key.w2, w2: 'o-nope'}), {w1: m.key.w1});
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([Q.forFile(m)])), {known: new Set(order)});
  assert.deepEqual(back[0].key, m.key);
  const s = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents({...m, shown: true})], mine: {[m.id]: right}});
  assert.deepEqual(s.questions[0].key, m.key);
  assert.deepEqual(s.mine[m.id], right);
});

test('Wordboxes: words on the text split into parts; each boy builds them from letter tiles and writes the meanings', () => {
  // The first guess at the parts, as the Classroom's (prefixes and suffixes only).
  assert.deepEqual(Q.suggestWordbox('וַיֹּ֥אמֶר'), {parts: ['ו', 'יאמר'], meanings: ['and', ''], whole: ''});
  assert.deepEqual(Q.suggestWordbox('בְּנֵיהֶם').parts, ['ב', 'ני', 'הם']);
  assert.equal(Q.wordOnly('וַיֹּ֥אמֶר׃'), 'וַיֹּאמֶר', 'no trope or sof pasuk; the nekudos stay');
  assert.ok(Q.sameLetters('לכם', 'לָכֶ֖ם') && Q.sameLetters('כמ', 'כם'), 'final letters and nekudos do not matter');
  const box = {word: '0:1', text: 'וַיֹּ֥אמֶר', parts: ['ו', 'יאמר'], meanings: ['and', 'said'], whole: 'and he said'};
  assert.equal(Q.makeQuestion('wordbox', {boxes: [{...box, parts: ['ו', 'אמר']}]}, {order}), null, 'the parts must be the word\'s letters');
  assert.equal(Q.makeQuestion('wordbox', {boxes: [{...box, word: '9:9'}]}, {order}), null, 'a word that is not on the text');
  const q = Q.makeQuestion('wordbox', {boxes: [box, {...box}]}, {order});
  assert.equal(q.boxes.length, 1, 'the same word once');
  assert.equal(q.prompt, 'Break each word into its parts and write what each part means.');
  const b = q.boxes[0];
  assert.equal(b.count, 2);
  assert.equal(b.tiles.length, 8, 'its five letters and three others');
  assert.ok(Q.MARKED_KINDS.includes('wordbox'), 'the teacher marks the meanings');
  const st = Q.forStudents(q);
  assert.ok(!('key' in st) && st.boxes[0].tiles.length === 8);
  const id = t => b.tiles.find(x => x.t === t && x.id[0] === 't').id;
  const right = {b1: {parts: [[id('ו')], ['י', 'א', 'מ', 'ר'].map(id)], meanings: ['and', 'said'], whole: 'and he said'}};
  assert.deepEqual(Q.cleanAnswer(q, right), right);
  assert.deepEqual(Q.wordboxParts(q, right), {right: 2, total: 2});
  assert.deepEqual(Q.wordboxParts(q, {b1: {parts: [['י', 'ו'].map(id), []]}}), {right: 0, total: 2});
  // A tile in two parts, a tile that is not his, a box that is not there: left out.
  const odd = Q.cleanAnswer(q, {b1: {parts: [[id('ו'), 'x9'], [id('ו'), id('י')]], meanings: ['and'], whole: ''}, b7: {whole: 'x'}});
  assert.deepEqual(odd, {b1: {parts: [[id('ו')], [id('י')]], meanings: ['and', ''], whole: ''}});
  assert.deepEqual(Q.cleanAnswer(q, {b1: {parts: [[], []]}}), {}, 'nothing done is no answer');
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([Q.forFile(q)])), {known: new Set(order)});
  assert.deepEqual([back[0].boxes, back[0].key], [q.boxes, q.key]);
  const s = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents({...q, shown: true})], mine: {[q.id]: right}});
  assert.deepEqual(s.questions[0].boxes, q.boxes);
  assert.deepEqual(s.questions[0].key, q.key);
  assert.deepEqual(s.mine[q.id], right);
  // In a daily set it is kept by kind and wording only, and listed to finish (its words are the day's).
  assert.deepEqual(Q.dailySetFrom([q]), [{kind: 'wordbox', prompt: q.prompt}]);
  assert.match(read('class-pointer-prototype/worksheet-questions.js'), /match_translations:'match',wordbox:'wordbox'/);
});

test('Trope (Chumash): the answer from the trope marks; each boy connects the words and marks the stops', () => {
  const TC = require('../class-pointer-prototype/text-lesson-core.js');
  // Shemos 4:1–2 (from the Classroom's copy of the text).
  const he = JSON.parse(read('classroom/texts/shemos-4.json')).segments.slice(0, 2).map(s => s.he);
  const words = he.flatMap((s, i) => TC.words(s).map((w, k) => ({id: TC.wordId(i, k), seg: i, text: w})));
  const ord = words.map(w => w.id);
  const q1 = Q.makeQuestion('trope', {level: 1, words}, {order: ord, textKind: 'chumash'});
  assert.deepEqual(q1.key.stops, ['0:9', '0:15', '1:6', '1:8'], 'etnachta and sof pasuk in each pasuk');
  assert.deepEqual(q1.key.groups[0], ord.slice(0, 10), 'the words up to the etnachta are one group');
  const q = Q.makeQuestion('trope', {words}, {order: ord, textKind: 'chumash'});
  assert.equal(q.level, 2);
  assert.ok(q.key.stops.length > q1.key.stops.length);
  assert.equal(Q.makeQuestion('trope', {words}, {order: ord, textKind: 'mishna'}), null, 'Chumash only');
  assert.equal(Q.makeQuestion('trope', {words: []}, {order: ord, textKind: 'chumash'}), null);
  assert.ok(!('key' in Q.forStudents(q)) && Q.forStudents(q).level === 2);
  // Connecting overlapping words moves them to the new group; the same words again take it off. A stop toggles.
  let a = Q.tropeGroup({}, ord, '0:0', '0:2');
  a = Q.tropeGroup(a, ord, '0:3', '0:1');
  assert.deepEqual(a.groups, [['0:0'], ['0:1', '0:2', '0:3']]);
  assert.deepEqual(Q.tropeGroup(a, ord, '0:1', '0:3').groups, [['0:0']]);
  a = Q.tropeStop(a, ord, '0:3');
  assert.deepEqual(a.stops, ['0:3']);
  assert.deepEqual(Q.tropeStop(a, ord, '0:3').stops, []);
  // Right when every stop and group is the answer; scored as the Classroom marks it.
  assert.equal(Q.check(q, q.key), true);
  assert.equal(Q.check(q, {groups: [], stops: []}), null, 'nothing done yet');
  const part = {groups: [q.key.groups[0]], stops: [...q.key.stops.slice(1), '0:0']};
  assert.equal(Q.check(q, part), false);
  assert.deepEqual(Q.tropeScore(q, part), {stops: q.key.stops.length - 1, extra: 1, of: q.key.stops.length, groups: 1, groupsOf: q.key.groups.length});
  assert.deepEqual(Q.cleanAnswer(q, {groups: [['0:0', '0:1'], ['0:1', '9:9']], stops: ['0:1', 'x']}, new Set(ord)), {groups: [['0:0', '0:1']], stops: ['0:1']});
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([Q.forFile(q)])), {known: new Set(ord), textKind: 'chumash'});
  assert.deepEqual([back[0].key, back[0].level], [q.key, 2]);
  const s = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents({...q, shown: true})], mine: {[q.id]: part}});
  assert.deepEqual(s.questions[0].key, q.key);
  assert.deepEqual(s.mine[q.id].stops, part.stops);
  assert.match(read('class-pointer-prototype/worksheet-questions.js'), /READY_KINDS=\[[^\]]*'trope'/, 'ready from a worksheet or a daily set');
});

test('Timeline and Family tree: each boy makes his own; the teacher marks it (the tree against the relationships given)', () => {
  const t = Q.makeQuestion('timeline', {prompt: ''}, {order});
  assert.match(t.prompt, /timeline/);
  assert.ok(Q.MARKED_KINDS.includes('timeline') && Q.MARKED_KINDS.includes('family_tree'));
  const evs = Q.cleanAnswer(t, [{date: '2448', text: 'Yetzias Mitzrayim', picture: '🌊'}, {date: '2368', text: 'Moshe is born'}, ...Array(20).fill({text: 'x'})]);
  assert.equal(evs.length, 12, 'twelve events at most');
  assert.deepEqual(Q.sortTimeline(evs.slice(0, 2)).map(e => e.date), ['2368', '2448'], 'shown in date order');
  const f = Q.makeQuestion('family_tree', {relations: 'Moshe → Amram\nAharon -> Amram\nnot a line\nAmram=>Kehas'}, {order});
  assert.deepEqual(f.key, [{child: 'Moshe', parent: 'Amram'}, {child: 'Aharon', parent: 'Amram'}, {child: 'Amram', parent: 'Kehas'}]);
  assert.ok(!('key' in Q.forStudents(f)), 'the relationships stay with the teacher');
  const people = Q.cleanAnswer(f, [{id: 'pa', name: 'Amram', parent: null}, {id: 'pm', name: 'moshe ', parent: 'pa'}, {id: 'ph', name: 'Aharon', parent: 'pm'}, {id: 'px', name: 'Loop', parent: 'px'}, {id: 'bad id', name: 'x'}]);
  assert.deepEqual(people.map(p => p.parent), [null, 'pa', 'pm', null], 'a person cannot be his own parent; bad ids are left out');
  assert.deepEqual(Q.familyScore(f, people), {found: 1, of: 3}, 'Moshe → Amram is there (names match without case or spaces)');
  const tree = Q.buildTree(people);
  assert.deepEqual(tree.map(n => n.name), ['Amram', 'Loop']);
  assert.equal(tree[0].children[0].children[0].name, 'Aharon');
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([Q.forFile(f), Q.forFile(t)])), {known: new Set(order)});
  assert.deepEqual(back.map(q => q.kind), ['family_tree', 'timeline']);
  assert.deepEqual(back[0].key, f.key);
});

test('Rashi (Chumash): the teacher picks a Rashi; each boy marks its question, answers and proof on it', () => {
  const he = '<b>מזה בידך.</b> לְכָךְ נִכְתַּב תֵּבָה אַחַת, לִדְרֹשׁ: מִזֶּה שֶׁבְּיָדְךָ אַתָּה חַיָּב לִלְקוֹת';
  assert.equal(Q.makeQuestion('rashi', {rashi: {seg: 1, he}}, {order, textKind: 'mishna'}), null, 'Chumash only');
  assert.equal(Q.makeQuestion('rashi', {rashi: {seg: 1, he: ''}}, {order, textKind: 'chumash'}), null, 'a Rashi is needed');
  const q = Q.makeQuestion('rashi', {rashi: {seg: 1, he}}, {order, textKind: 'chumash'});
  assert.equal(q.rashi.words[0], 'מזה', 'the bold of the dibur hamaschil is taken off');
  assert.equal(q.rashi.words.length, 12);
  assert.ok(Q.PART.proof && Q.RASHI_PARTS.length === 5);
  const ids = Q.rashiIds(q);
  let a = Q.markSpan([], ids, 'r:2', 'r:5', 'question');
  a = Q.markSpan(a, ids, 'r:6', 'r:11', 'answer1');
  assert.deepEqual(a.map(s => [s.cat, s.ids.length]), [['question', 4], ['answer1', 6]]);
  q.key = a;
  assert.equal(Q.check(q, a), true);
  assert.equal(Q.check(q, Q.markSpan(a, ids, 'r:6', 'r:6', 'proof')), false);
  assert.deepEqual(Q.cleanAnswer(q, [{cat: 'proof', ids: ['r:1', 'r:99', '0:1']}, {cat: 'opening', ids: ['r:3']}]), [{cat: 'proof', ids: ['r:1']}], 'its own words and parts only');
  const st = Q.forStudents(q);
  assert.ok(!('key' in st) && st.rashi.words.length === 12);
  const s = Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents({...q, shown: true})], mine: {[q.id]: a}});
  assert.deepEqual(s.questions[0].rashi.words, q.rashi.words);
  assert.deepEqual(s.questions[0].key, a);
  assert.deepEqual(s.mine[q.id], a);
  const back = Q.cleanSaved(JSON.parse(JSON.stringify([Q.forFile(q)])), {known: new Set(order), textKind: 'chumash'});
  assert.deepEqual([back[0].rashi.words, back[0].key], [q.rashi.words, a]);
});

test('Match pictures: Match translations with a picture (an emoji) for each word', () => {
  const m = Q.makeQuestion('match', {pictures: true, pairs: [{ids: ['0:1'], text: '🐍'}, {ids: ['0:2'], text: '✋'}]}, {order});
  assert.equal(m.prompt, 'Match each word to its picture.');
  assert.equal(Q.forStudents(m).pictures, true);
  assert.equal(Q.cleanSaved([Q.forFile(m)], {known: new Set(order)})[0].pictures, true);
  assert.equal(Q.cleanStudentState({type: 'text-q-state', questions: [Q.forStudents(m)]}).questions[0].pictures, true);
  assert.equal(Q.makeQuestion('match', {pairs: [{ids: ['0:1'], text: 'a'}, {ids: ['0:2'], text: 'b'}]}, {order}).pictures, false);
  assert.match(read('class-pointer-prototype/worksheet-questions.js'), /match_pictures:'match'/);
});

test('Pesukim: Select, Quote, Mark and Trope can be set for some pesukim; words in others are not part of the answer', () => {
  const sel = Q.makeQuestion('select', {prompt: 'Which words?', segs: [1, 1, 'x', -2]}, {order});
  assert.deepEqual(sel.segs, [1]);
  assert.deepEqual(Q.forStudents(sel).segs, [1]);
  assert.deepEqual(Q.cleanAnswer(sel, ['0:1', '1:0', '1:1'], new Set(order)), ['1:0', '1:1']);
  const all = Q.makeQuestion('select', {prompt: 'Which words?'}, {order});
  assert.equal(all.segs, undefined);
  assert.equal(Q.makeQuestion('typed', {prompt: 'Why?', segs: [0]}, {order}).segs, undefined);
  const mark = Q.makeQuestion('mark', {prompt: 'Mark', segs: [0]}, {order});
  assert.deepEqual(Q.cleanAnswer(mark, [{cat: 'mark', ids: ['0:2', '1:0']}], new Set(order)), [{cat: 'mark', ids: ['0:2']}]);
  // Trope: the answer comes from the words of its pesukim only.
  const words = [{id: '0:0', seg: 0, text: 'א֑'}, {id: '0:1', seg: 0, text: 'ב'}, {id: '1:0', seg: 1, text: 'ג֑'}, {id: '1:1', seg: 1, text: 'ד'}];
  const tr = Q.makeQuestion('trope', {words, level: 1, segs: [1]}, {order});
  assert.deepEqual(tr.key.stops, ['1:0', '1:1']);
  assert.ok(tr.key.groups.flat().every(id => id.startsWith('1:')));
  // Kept with the lesson, and read back; the boys' state keeps them with the label.
  const back = Q.cleanSaved([Q.forFile(sel)], {known: new Set(order)})[0];
  assert.deepEqual(back.segs, [1]);
  const st = Q.cleanStudentState({type: 'text-q-state', questions: [{...Q.forStudents(sel), where: 'pasuk ב'}], mine: {[sel.id]: ['0:0', '1:2']}});
  assert.equal(st.questions[0].where, 'pasuk ב');
  assert.deepEqual(st.mine[sel.id], ['1:2']);
});
