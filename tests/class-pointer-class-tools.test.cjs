'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../class-pointer-prototype/class-tools-core.js');

test('timer: the time left goes to students (not a clock time), and a paused timer keeps its time', () => {
  const now = 1_000_000;
  const running = {running: true, endsAt: now + 90_000, left: 90_000, total: 120_000, label: 'Read the pasuk'};
  assert.deepEqual(C.timerWire(running, now), {type: 'tools-timer', on: true, running: true, left: 90_000, total: 120_000, label: 'Read the pasuk'});
  assert.equal(C.timerLeft(running, now + 100_000), 0, 'never below zero');
  assert.equal(C.timerLeft({...running, running: false, left: 30_000}, now + 999_999), 30_000);
  assert.equal(C.mmss(61_000), '1:01');
  assert.equal(C.mmss(500), '0:01', 'the last part of a second still shows');
  assert.deepEqual(C.cleanTimer({type: 'tools-timer', on: false}), {on: false});
  assert.equal(C.cleanTimer({type: 'tools-timer', on: true, left: -1, total: 5}), null);
  assert.equal(C.cleanTimer({type: 'tools-timer', on: true, left: 5, total: 1e12}), null, 'not more than 99 minutes');
  assert.equal(C.cleanTimer({type: 'tools-timer', on: true, running: true, left: 5000, total: 6000, label: 'a\u0000b'}).label, 'a b');
});

test('wheel: the wheel stops with the chosen name under the pointer, on every screen', () => {
  for (const count of [1, 2, 7, 30]) for (let winner = 0; winner < count; winner++) {
    const angle = C.wheelAngle(winner, count, 6, 0), slice = 360 / count;
    // The pointer is at the top: the wheel turned `angle`, so the slice that started at `start` is now at start+angle.
    const atPointer = ((360 - (angle % 360)) % 360) / slice;
    assert.equal(Math.floor(atPointer), winner, `count ${count} winner ${winner}`);
    assert.ok(angle >= 6 * 360);
  }
  // A little jitter never leaves the slice.
  assert.equal(Math.floor(((360 - (C.wheelAngle(3, 8, 5, 0.35) % 360)) % 360) / 45), 3);
  assert.equal(Math.floor(((360 - (C.wheelAngle(3, 8, 5, -0.35) % 360)) % 360) / 45), 3);
});

test('wheel: names are cleaned; a student page refuses a spin that does not fit the names', () => {
  assert.deepEqual(C.cleanNames(['  Moshe ', 'moshe', '', 'Aharon', 7, 'x'.repeat(50)]), ['Moshe', 'Aharon', 'x'.repeat(32)]);
  assert.equal(C.cleanNames(Array.from({length: 60}, (_, i) => 'N' + i)).length, C.WHEEL_MAX);
  const ok = C.cleanSpin({type: 'tools-wheel', on: true, names: ['A', 'B', 'C'], spin: {id: 's1', winner: 2, turns: 99, jitter: 4, ms: 1}});
  assert.deepEqual(ok.spin, {id: 's1', winner: 2, turns: 12, jitter: 0.35, ms: 1000, done: false});
  assert.equal(C.cleanSpin({type: 'tools-wheel', on: true, names: ['A', 'B'], spin: {id: 's', winner: 2}}), null, 'no such name');
  assert.equal(C.cleanSpin({type: 'tools-wheel', on: true, names: ['A', 'A']}), null, 'the list must arrive as the teacher drew it');
  assert.deepEqual(C.cleanSpin({type: 'tools-wheel', on: false}), {on: false});
});

test('quiz board: tiles, points and surprises; undo puts it back', () => {
  const b = C.newBoard({tiles: 16, teams: 3, names: ['Lions', '', 'Eagles'], seed: 42});
  assert.equal(b.tiles.length, 16);
  assert.deepEqual(b.teams.map(t => t.name), ['Lions', 'Team 2', 'Eagles']);
  assert.ok(b.tiles.filter(t => t.kind !== 'points').length >= 2, 'some surprises');
  assert.ok(b.tiles.every(t => C.KINDS[t.kind] && !t.open));
  assert.deepEqual(C.newBoard({seed: 42, tiles: 16, teams: 3}).tiles.map(t => t.kind + t.value), b.tiles.map(t => t.kind + t.value), 'the same seed makes the same board');
  // Rig a board to test each prize.
  const board = C.newBoard({tiles: 6, teams: 2, seed: 1});
  board.tiles = [{kind: 'points', value: 30}, {kind: 'double', value: 0}, {kind: 'steal', value: 20}, {kind: 'swap', value: 0}, {kind: 'oops', value: 10}, {kind: 'bonus', value: 50}].map(t => ({...t, open: false, by: null}));
  assert.ok(C.award(board, 0, 0)); assert.deepEqual(board.teams.map(t => t.score), [30, 0]);
  assert.ok(C.award(board, 1, 0)); assert.deepEqual(board.teams.map(t => t.score), [60, 0]);
  assert.equal(C.award(board, 2, 1), false, 'steal needs a team to steal from');
  assert.equal(C.award(board, 2, 1, 1), false, 'not from itself');
  assert.ok(C.award(board, 2, 1, 0)); assert.deepEqual(board.teams.map(t => t.score), [40, 20]);
  assert.ok(C.award(board, 3, 1, 0)); assert.deepEqual(board.teams.map(t => t.score), [20, 40]);
  assert.ok(C.award(board, 4, 0)); assert.deepEqual(board.teams.map(t => t.score), [10, 40]);
  assert.equal(C.award(board, 4, 1), false, 'a tile opens once');
  assert.ok(C.undo(board)); assert.deepEqual(board.teams.map(t => t.score), [20, 40]); assert.equal(board.tiles[4].open, false);
  assert.ok(C.award(board, 5, null), 'nobody got it'); assert.deepEqual(board.teams.map(t => t.score), [20, 40]);
});

test('quiz board: students see only the opened tiles; what arrives is checked', () => {
  const b = C.newBoard({tiles: 12, teams: 2, seed: 7});
  b.openTile = 4;
  const wire = C.quizWire(b);
  assert.deepEqual(wire.tiles.filter(t => t.kind).length, 1, 'closed tiles stay secret');
  assert.equal(wire.tiles[4].kind, b.tiles[4].kind);
  const seen = C.cleanQuiz(wire);
  assert.equal(seen.openTile, 4);
  assert.equal(C.cleanQuiz({...wire, teams: [{name: 'x'}]}), null, 'at least two teams');
  assert.equal(C.cleanQuiz({...wire, tiles: wire.tiles.slice(0, 3)}), null);
  const odd = C.cleanQuiz({...wire, teams: [{name: '<b>A</b>', score: -5}, {name: '', score: 1e9}], openTile: 99});
  assert.deepEqual(odd.teams.map(t => [t.name, t.score]), [['<b>A</b>', 0], ['Team 2', 1e6]], 'names stay text; scores stay in range');
  assert.equal(odd.openTile, null);
  assert.deepEqual(C.quizWire(null), {type: 'tools-quiz', on: false});
});
