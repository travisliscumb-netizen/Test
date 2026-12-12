// Field-hardening checks (Dec 2026): storage reconnects, clock steps, backup
// restore onto a phone that lost its data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reduce, nextStop, nextEventTime, isShiftEvent, openShift, type ShiftEvent } from '../../src/data/events.ts';
import { isConnectionLost, withReconnect, MemoryStore } from '../../src/data/db.ts';

const ORDER = [1, 2, 3, 4, 5];
const done = (stop: number, t: number, id = `d${stop}-${t}`, shift = 'S'): ShiftEvent => ({ type: 'done', stop, street: null, roadId: null, pos: null, acc: null, id, t, shift });
const named = (name: string, message = '') => Object.assign(new Error(message), { name });

test('storage: Safari lost-connection errors are recognised, ordinary errors are not', () => {
  assert.equal(isConnectionLost(named('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again')), true);
  assert.equal(isConnectionLost(named('InvalidStateError', "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.")), true);
  assert.equal(isConnectionLost(named('TransactionInactiveError')), true);
  assert.equal(isConnectionLost(new Error('Connection to Indexed Database server lost')), true);
  assert.equal(isConnectionLost(named('QuotaExceededError', 'disk full')), false);
  assert.equal(isConnectionLost(named('DataError', 'bad key')), false);
  assert.equal(isConnectionLost(null), false);
});

test('storage: a lost connection is reopened and the write repeated once', async () => {
  let calls = 0;
  let reconnects = 0;
  const saved: string[] = [];
  const out = await withReconnect(
    async () => {
      calls++;
      if (calls === 1) throw named('UnknownError', 'Connection to Indexed Database server lost.');
      saved.push('done #12');
      return 'ok';
    },
    async () => {
      reconnects++;
    },
  );
  assert.equal(out, 'ok');
  assert.equal(calls, 2);
  assert.equal(reconnects, 1);
  assert.deepEqual(saved, ['done #12']);
});

test('storage: a synchronous throw from a dead connection is also retried', async () => {
  let dead = true;
  const out = await withReconnect(
    () => {
      if (dead) throw named('InvalidStateError', 'The database connection is closing.');
      return Promise.resolve(7);
    },
    async () => {
      dead = false;
    },
  );
  assert.equal(out, 7);
});

test('storage: other failures are not retried and still surface (NOT SAVED banner)', async () => {
  let calls = 0;
  await assert.rejects(
    withReconnect(
      async () => {
        calls++;
        throw named('QuotaExceededError', 'disk full');
      },
      async () => assert.fail('must not reconnect'),
    ),
    /disk full/,
  );
  assert.equal(calls, 1);
});

test('storage: a second failure after reconnecting surfaces instead of looping', async () => {
  let calls = 0;
  await assert.rejects(
    withReconnect(
      async () => {
        calls++;
        throw named('UnknownError', 'Connection to Indexed Database server lost.');
      },
      async () => undefined,
    ),
    /server lost/,
  );
  assert.equal(calls, 2);
});

test('clock: a new event is never stamped at or before the newest one', () => {
  const evs = [done(1, 10_000), done(2, 20_000)];
  assert.equal(nextEventTime(30_000, evs), 30_000);
  // Phone clock stepped back 5 minutes (network time correction).
  assert.equal(nextEventTime(20_000 - 300_000, evs), 20_001);
  assert.equal(nextEventTime(5, []), 5);
});

test('clock: UNDO still works after the phone clock steps backwards', () => {
  const d = done(3, 50_000, 'd3');
  // Without the guard, an undo stamped 40_000 (< 50_000) is ignored by reduce.
  const raw = reduce(ORDER, [d, { type: 'undo', target: 'd3', id: 'u-raw', t: 40_000, shift: 'S' }]);
  assert.equal(raw.doneCount, 1, 'documents the failure the guard prevents');
  const t = nextEventTime(40_000, [d]);
  const fixed = reduce(ORDER, [d, { type: 'undo', target: 'd3', id: 'u-fixed', t, shift: 'S' }]);
  assert.equal(fixed.doneCount, 0);
});

test('clock: taps keep their real order through a backwards step', () => {
  const evs: ShiftEvent[] = [done(1, 100_000)];
  // Tap 2 lands after a 10-minute backwards jump; tap 3 a second later.
  evs.push(done(2, nextEventTime(100_000 - 600_000, evs)));
  evs.push(done(3, nextEventTime(100_000 - 599_000, evs)));
  const s = reduce(ORDER, evs);
  const order = [...s.stops.entries()].filter(([, v]) => v.status === 'done').sort((a, b) => a[1].at! - b[1].at!).map(([k]) => k);
  assert.deepEqual(order, [1, 2, 3]);
  assert.equal(nextStop(s), 4);
});

test('backup: only well-formed events are accepted from a file', () => {
  assert.equal(isShiftEvent(done(1, 5)), true);
  assert.equal(isShiftEvent({ id: 'x', t: 1, shift: 'S', type: 'explode' }), false);
  assert.equal(isShiftEvent({ id: '', t: 1, shift: 'S', type: 'done' }), false);
  assert.equal(isShiftEvent({ id: 'x', t: Number.NaN, shift: 'S', type: 'done' }), false);
  assert.equal(isShiftEvent({ id: 'x', t: 1, type: 'done' }), false);
  assert.equal(isShiftEvent(null), false);
});

test('backup: restoring onto an empty phone finds the unfinished shift', async () => {
  const start = (shift: string, t: number): ShiftEvent => ({ type: 'shift-start', route: 'R', routeSha: 'x', id: `s-${shift}`, t, shift });
  const end = (shift: string, t: number): ShiftEvent => ({ type: 'shift-end', id: `e-${shift}`, t, shift });
  const evs = [start('NOV30', 1), done(1, 2, 'a', 'NOV30'), end('NOV30', 3), start('DEC14', 10), done(1, 11, 'b', 'DEC14'), done(2, 12, 'c', 'DEC14')];
  assert.equal(openShift(evs, null), 'DEC14');
  assert.equal(openShift(evs, 'DEC14'), 'DEC14');
  assert.equal(openShift(evs, 'NOV30'), 'DEC14', 'an ended shift is never reopened');
  assert.equal(openShift([start('A', 1), end('A', 2)], 'A'), null);

  // Round trip through a store: the phone that lost its data gets the night back.
  const phone = new MemoryStore();
  for (const e of evs) await phone.addEvent(e);
  const open = openShift(await phone.events(), 'DEC14')!;
  const s = reduce(ORDER, await phone.events(open));
  assert.equal(s.doneCount, 2);
  assert.equal(nextStop(s), 3);
});
