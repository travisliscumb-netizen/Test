import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reduce, type ShiftEvent, type EventInput } from '../../src/data/events.ts';
import { computeGame, levelFor, xpForLevel, multiplier, paceBuckets, COMBO_WINDOW_MS, BASE_XP, ACHIEVEMENTS } from '../../src/game/game.ts';
import { GpsFilter, MAX_GAP_S } from '../../src/core/kalman.ts';
import { toLngLat } from '../../src/core/geo.ts';

const ORDER = Array.from({ length: 20 }, (_, i) => i + 1);
// 2026-11-29 01:00 America/Toronto (06:00 UTC): outside the night-owl window.
const T0 = Date.UTC(2026, 10, 29, 6, 0, 0);
let n = 0;
const ev = (t: number, input: EventInput, id?: string): ShiftEvent => ({ ...input, id: id ?? `g${n++}`, t, shift: 'S' }) as ShiftEvent;
const start = ev(T0, { type: 'shift-start', route: 'r', routeSha: 'x' });
const done = (t: number, stop: number, id?: string) => ev(t, { type: 'done', stop, street: null, roadId: null, pos: null, acc: null }, id);
const MIN = 60_000;

test('game: levels are monotonic and levelFor inverts xpForLevel', () => {
  for (let l = 1; l < 40; l++) {
    assert.ok(xpForLevel(l + 1) > xpForLevel(l), `level ${l}`);
    assert.equal(levelFor(xpForLevel(l)).level, l);
    assert.equal(levelFor(xpForLevel(l + 1) - 1).level, l);
  }
  assert.equal(levelFor(0).level, 1);
});

test('game: multiplier steps every 5 in a row and caps at x3', () => {
  assert.equal(multiplier(1), 1);
  assert.equal(multiplier(5), 1);
  assert.equal(multiplier(6), 1.5);
  assert.equal(multiplier(11), 2);
  assert.equal(multiplier(100), 3);
});

test('game: combos chain inside the window and break outside it', () => {
  const evs = [start, done(T0 + 1 * MIN, 1), done(T0 + 4 * MIN, 2), done(T0 + 8 * MIN, 3), done(T0 + 8 * MIN + COMBO_WINDOW_MS + 1, 4)];
  const g = computeGame(reduce(ORDER, evs), T0 + 9 * MIN + COMBO_WINDOW_MS);
  assert.deepEqual(g.gains.map((x) => x.combo), [1, 2, 3, 1]);
  assert.equal(g.bestCombo, 3);
  assert.equal(g.combo, 1, 'the newest DONE starts a new combo');
  // After the window, the live combo is gone but the best stays.
  const later = computeGame(reduce(ORDER, evs), T0 + 60 * MIN);
  assert.equal(later.combo, 0);
  assert.equal(later.comboEndsAt, null);
  assert.equal(later.bestCombo, 3);
});

test('game: XP follows the events; UNDO takes the points back', () => {
  const evs = [start, done(T0 + MIN, 1, 'd1')];
  const g1 = computeGame(reduce(ORDER, evs), T0 + 2 * MIN);
  assert.equal(g1.gains[0].xp, BASE_XP);
  assert.ok(g1.unlocked.has('first'));
  const g0 = computeGame(reduce(ORDER, [...evs, ev(T0 + 2 * MIN, { type: 'undo', target: 'd1' })]), T0 + 3 * MIN);
  assert.equal(g0.xp, 0);
  assert.equal(g0.unlocked.size, 0);
});

test('game: is identical whatever order or duplication the log arrives in', () => {
  const evs = [start, ...ORDER.slice(0, 12).map((s, i) => done(T0 + (i + 1) * 2 * MIN, s))];
  const a = computeGame(reduce(ORDER, evs), T0 + 30 * MIN);
  const shuffled = [...evs, ...evs.slice(3, 7)].sort(() => Math.random() - 0.5);
  const b = computeGame(reduce(ORDER, shuffled), T0 + 30 * MIN);
  assert.equal(a.xp, b.xp);
  assert.deepEqual([...a.unlocked.keys()].sort(), [...b.unlocked.keys()].sort());
  assert.ok(a.unlocked.has('combo10') && a.unlocked.has('blitz') && a.unlocked.has('half'));
});

test('game: a driveway cleared from the return list earns the comeback bonus', () => {
  const evs = [start, ev(T0 + MIN, { type: 'defer', stop: 1 }), done(T0 + 2 * MIN, 2), done(T0 + 3 * MIN, 1)];
  const g = computeGame(reduce(ORDER, evs), T0 + 4 * MIN);
  const back = g.gains.find((x) => x.seq === 1)!;
  assert.ok(back.bonuses.some((b) => b.startsWith('COMEBACK')));
  assert.equal(back.xp, BASE_XP + 50);
  assert.ok(g.unlocked.has('comeback'));
});

test('game: completing everything with an empty return list is a clean sweep', () => {
  const evs = [start, ...ORDER.map((s, i) => done(T0 + (i + 1) * MIN, s))];
  const g = computeGame(reduce(ORDER, evs), T0 + 30 * MIN);
  for (const id of ['quarter', 'half', 'three', 'complete', 'clean', 'combo5', 'combo10']) assert.ok(g.unlocked.has(id), id);
  assert.ok(!g.unlocked.has('owl'), '01:00 local is not night-owl hours');
  assert.equal(g.unlocked.size <= ACHIEVEMENTS.length, true);
});

test('game: night owl uses Toronto time, storm chaser needs radar snow during the shift', () => {
  const owlT = Date.UTC(2026, 10, 29, 8, 30); // 03:30 EST
  const g = computeGame(reduce(ORDER, [ev(owlT - MIN, { type: 'shift-start', route: 'r', routeSha: 'x' }), done(owlT, 1)]), owlT + MIN, { radar: [{ t: owlT - 2 * 3600_000, cm: 2 }] });
  assert.ok(g.unlocked.has('owl'));
  assert.ok(!g.unlocked.has('storm'), 'snow before the shift does not count');
  const g2 = computeGame(reduce(ORDER, [ev(owlT - MIN, { type: 'shift-start', route: 'r', routeSha: 'x' }), done(owlT, 1)]), owlT + MIN, { radar: [{ t: owlT, cm: 0.4 }] });
  assert.ok(g2.unlocked.has('storm'));
});

test('game: pace buckets count driveways per 30 min since the start', () => {
  const evs = [start, done(T0 + 5 * MIN, 1), done(T0 + 10 * MIN, 2), done(T0 + 40 * MIN, 3)];
  assert.deepEqual(paceBuckets(reduce(ORDER, evs), T0 + 61 * MIN), [2, 1, 0]);
});

test('kalman: after a long gap the track restarts at the new fix instead of rejecting it', () => {
  const f = new GpsFilter();
  const a = toLngLat([0, 0]);
  let t = 1_000_000;
  for (let i = 0; i < 5; i++) f.update({ lng: a[0], lat: a[1], accuracy: 5, t: (t += 1000) });
  // Screen locked for 15 minutes, tractor moved 2 km meanwhile.
  const b = toLngLat([2000, 0]);
  const tr = f.update({ lng: b[0], lat: b[1], accuracy: 5, t: t + 15 * 60_000 });
  assert.equal(tr.accepted, true);
  assert.ok(Math.abs(tr.position[0] - b[0]) < 1e-6, 'track jumps to the new position');
  assert.ok(MAX_GAP_S >= 10 && MAX_GAP_S <= 60);
});

test('kalman: within the gap limit a physically impossible jump is still rejected', () => {
  const f = new GpsFilter();
  const a = toLngLat([0, 0]);
  let t = 2_000_000;
  for (let i = 0; i < 5; i++) f.update({ lng: a[0], lat: a[1], accuracy: 4, t: (t += 1000) });
  const far = toLngLat([900, 0]);
  const tr = f.update({ lng: far[0], lat: far[1], accuracy: 4, t: t + 2000 });
  assert.equal(tr.accepted, false);
});

test('game: ranks climb with level, never skip backwards, and a perfect night reaches General', async () => {
  const { rankFor, RANKS } = await import('../../src/game/game.ts');
  assert.equal(rankFor(1).name, 'Cadet');
  let prev = -1;
  for (let l = 1; l <= 60; l++) {
    const r = rankFor(l);
    assert.ok(r.index >= prev && r.index - prev <= 1, `level ${l}`);
    prev = r.index;
  }
  assert.equal(rankFor(30).name, RANKS[RANKS.length - 1].name);
  assert.equal(rankFor(999).name, 'General');
});
