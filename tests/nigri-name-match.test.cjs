const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const NM = require('../sync-to-nigri/nigri-name-match.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const students = [
  { id: 's1', name: 'Ari Greenberg' }, { id: 's2', name: 'Zev Rosenfeld' }, { id: 's3', name: 'Leib Wolf' },
  { id: 's4', name: 'Yisroel Simmonds' }, { id: 's5', name: 'Moshe Wolf' }
];

test('same name in any word order is an exact match', () => {
  assert.equal(NM.nameKey('Greenberg Ari'), NM.nameKey('Ari Greenberg'));
  const rows = NM.resolve(['Greenberg Ari', 'Rosenfeld Zev'], students, {});
  assert.deepEqual(rows.map(r => [r.studentId, r.how]), [['s1', 'exact'], ['s2', 'exact']]);
});

test('"Wolf Yisroel Arye Leib" is guessed as "Leib Wolf", not "Moshe Wolf"', () => {
  const rows = NM.resolve(['Wolf Yisroel Arye Leib'], students, {});
  assert.equal(rows[0].studentId, '');
  assert.equal(rows[0].guess.id, 's3');
});

test('spelling variants still get guessed and unrelated names get no guess', () => {
  assert.equal(NM.guess('Simmonds Yisroel Aryeh', students).id, 's4');
  assert.equal(NM.guess('Totally Different', students), null);
});

test('a saved match is used first, and a stale one is ignored', () => {
  const saved = { [NM.storeKey('Wolf Yisroel Arye Leib')]: { studentId: 's5' } };
  assert.equal(NM.resolve(['Wolf Yisroel Arye Leib'], students, saved)[0].studentId, 's5');
  const stale = { [NM.storeKey('Wolf Yisroel Arye Leib')]: { studentId: 'gone' } };
  const row = NM.resolve(['Wolf Yisroel Arye Leib'], students, stale)[0];
  assert.equal(row.studentId, ''); assert.equal(row.guess.id, 's3');
});

test('one student is never matched to two Nigri names', () => {
  const rows = NM.resolve(['Greenberg Ari', 'Ari Greenberg'], students, {});
  assert.equal(rows.filter(r => r.studentId === 's1').length, 1);
});

test('store keys are safe Firebase keys', () => {
  assert.match(NM.storeKey('O\'Brien-Smith, J.R.'), /^[^.$#\[\]\/]+$/);
});

test('local store keeps answers per class', async () => {
  const mem = {}; const storage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const st = NM.localStore(storage, 'u1');
  await st.save('c1', 'a_b', 's1', 'B A');
  assert.equal((await st.load('c1')).a_b.studentId, 's1');
  assert.deepEqual(await st.load('c2'), {});
  await st.remove('c1', 'a_b');
  assert.deepEqual(await st.load('c1'), {});
});

test('a name that only shares common words is not guessed', () => {
  const list = [{ id: 'b', name: 'Browser Test Student' }, { id: 'a', name: 'Test Student A1' }];
  assert.equal(NM.guess('Test Student A4 Yossi', list), null);
  assert.equal(NM.guess('Test Student A1 Yisroel', list).id, 'a');
});
