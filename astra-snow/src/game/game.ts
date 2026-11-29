// The game layer: XP, levels, combos and achievements for a night's work.
//
// It is a pure function of the shift state (which is itself a pure fold of
// the event log), so it can never disagree with the real progress, survives
// reloads and crashes for free, and an UNDO takes the points back with it.
// It rewards only what the operator already does — DONE taps, street
// observations, clearing the return list — and never changes what is done,
// in what order, or when.

import type { ShiftState } from '../data/events.ts';

/** Two DONEs at most this far apart keep a combo alive. */
export const COMBO_WINDOW_MS = 6 * 60_000;
export const BASE_XP = 100;

export interface Achievement {
  id: string;
  title: string;
  detail: string;
  icon: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', title: 'First Flake', detail: 'First driveway of the night', icon: '❄' },
  { id: 'combo5', title: 'Hot Streak', detail: '5-driveway combo', icon: '🔥' },
  { id: 'combo10', title: 'Unstoppable', detail: '10-driveway combo', icon: '⚡' },
  { id: 'combo25', title: 'Snow Machine', detail: '25-driveway combo', icon: '🚜' },
  { id: 'blitz', title: 'Blitz', detail: '3 driveways inside 5 minutes', icon: '💨' },
  { id: 'quarter', title: 'Quarter Pipe', detail: '25 % of the route', icon: '◔' },
  { id: 'half', title: 'Halfway Hero', detail: '50 % of the route', icon: '◑' },
  { id: 'three', title: 'Home Stretch', detail: '75 % of the route', icon: '◕' },
  { id: 'complete', title: 'Route Boss', detail: 'Every driveway done', icon: '🏆' },
  { id: 'clean', title: 'Clean Sweep', detail: 'Route done with nothing left on the return list', icon: '✨' },
  { id: 'comeback', title: 'Comeback', detail: 'Cleared a driveway from the return list', icon: '↩' },
  { id: 'spotter', title: 'Plow Spotter', detail: 'Reported whether a street was plowed', icon: '👀' },
  { id: 'owl', title: 'Night Owl', detail: 'A driveway done between 3 and 5 a.m.', icon: '🦉' },
  { id: 'storm', title: 'Storm Chaser', detail: 'Working while radar shows snow falling', icon: '🌨' },
];
const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export function achievement(id: string): Achievement {
  return BY_ID.get(id)!;
}

/** Cumulative XP needed to reach `level` (level 1 needs 0). */
export function xpForLevel(level: number): number {
  return level <= 1 ? 0 : Math.round(250 * (level - 1) ** 1.55);
}

export function levelFor(xp: number): { level: number; into: number; span: number } {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const lo = xpForLevel(level);
  return { level, into: xp - lo, span: xpForLevel(level + 1) - lo };
}

/** Combo multiplier: ×1, then +0.5 every 5 in a row, up to ×3. */
export function multiplier(combo: number): number {
  return Math.min(3, 1 + Math.floor(Math.max(0, combo - 1) / 5) * 0.5);
}

export interface Gain {
  seq: number;
  at: number;
  xp: number;
  combo: number;
  mult: number;
  bonuses: string[];
}

export interface GameState {
  xp: number;
  level: number;
  /** XP into the current level, and the level's size */
  into: number;
  span: number;
  /** current combo (0 when broken) and its multiplier */
  combo: number;
  mult: number;
  /** when the current combo runs out, ms epoch (null without a combo) */
  comboEndsAt: number | null;
  bestCombo: number;
  /** achievement id -> unlock time */
  unlocked: Map<string, number>;
  gains: Gain[];
  last: Gain | null;
}

export interface GameInputs {
  /** radar samples taken during the shift (cm/h of snow) */
  radar?: { t: number; cm: number }[];
  /** IANA zone used for the night-owl hours */
  timeZone?: string;
}

const hourFmt = new Map<string, Intl.DateTimeFormat>();
function localHour(t: number, timeZone: string): number {
  let f = hourFmt.get(timeZone);
  if (!f) hourFmt.set(timeZone, (f = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', hour12: false, timeZone })));
  return Number(f.format(t)) % 24;
}

export function computeGame(state: ShiftState, now: number, inp: GameInputs = {}): GameState {
  const tz = inp.timeZone ?? 'America/Toronto';
  const total = state.stops.size;
  const done = [...state.stops.entries()]
    .filter(([, v]) => v.status === 'done' && v.at !== null)
    .map(([seq, v]) => ({ seq, at: v.at!, street: v.street }))
    .sort((a, b) => a.at - b.at || a.seq - b.seq);
  // Stops that were deferred/blocked before they were finally done.
  const returned = new Set<number>(state.returned);

  const unlocked = new Map<string, number>();
  const unlock = (id: string, t: number) => {
    if (!unlocked.has(id)) unlocked.set(id, t);
  };
  const gains: Gain[] = [];
  let xp = 0;
  let combo = 0;
  let best = 0;
  let prevAt: number | null = null;
  done.forEach((d, i) => {
    combo = prevAt !== null && d.at - prevAt <= COMBO_WINDOW_MS ? combo + 1 : 1;
    prevAt = d.at;
    best = Math.max(best, combo);
    const mult = multiplier(combo);
    const bonuses: string[] = [];
    let bonus = 0;
    if (returned.has(d.seq)) {
      bonus += 50;
      bonuses.push('COMEBACK +50');
      unlock('comeback', d.at);
    }
    if (d.street) {
      bonus += 15;
      bonuses.push('INTEL +15');
    }
    const gain = Math.round(BASE_XP * mult) + bonus;
    xp += gain;
    gains.push({ seq: d.seq, at: d.at, xp: gain, combo, mult, bonuses });

    const n = i + 1;
    if (n === 1) unlock('first', d.at);
    if (combo >= 5) unlock('combo5', d.at);
    if (combo >= 10) unlock('combo10', d.at);
    if (combo >= 25) unlock('combo25', d.at);
    if (i >= 2 && d.at - done[i - 2].at <= 5 * 60_000) unlock('blitz', d.at);
    if (total) {
      if (n >= total * 0.25) unlock('quarter', d.at);
      if (n >= total * 0.5) unlock('half', d.at);
      if (n >= total * 0.75) unlock('three', d.at);
      if (n === total) unlock('complete', d.at);
    }
    const hr = localHour(d.at, tz);
    if (hr >= 3 && hr < 5) unlock('owl', d.at);
  });
  if (total && done.length === total && returned.size === 0) unlock('clean', done[done.length - 1].at);
  for (const o of state.streetObs.values()) unlock('spotter', o.t);
  // Achievement bonuses count toward XP too.
  xp += unlocked.size * 50;
  if (state.startedAt) {
    const snowy = (inp.radar ?? []).find((r) => r.t >= state.startedAt! && (state.endedAt === null || r.t <= state.endedAt) && r.cm > 0);
    if (snowy) {
      unlock('storm', snowy.t);
      xp += 50;
    }
  }

  const live = prevAt !== null && now - prevAt <= COMBO_WINDOW_MS && !state.endedAt;
  const lv = levelFor(xp);
  return {
    xp,
    level: lv.level,
    into: lv.into,
    span: lv.span,
    combo: live ? combo : 0,
    mult: live ? multiplier(combo) : 1,
    comboEndsAt: live && prevAt !== null ? prevAt + COMBO_WINDOW_MS : null,
    bestCombo: best,
    unlocked,
    gains,
    last: gains[gains.length - 1] ?? null,
  };
}

/** Driveways done per bucket (e.g. 30 min) since the shift started. */
export function paceBuckets(state: ShiftState, now: number, bucketMs = 30 * 60_000): number[] {
  if (!state.startedAt) return [];
  const end = state.endedAt ?? now;
  const n = Math.max(1, Math.ceil((end - state.startedAt) / bucketMs));
  const out = new Array<number>(n).fill(0);
  for (const v of state.stops.values()) {
    if (v.status !== 'done' || v.at === null) continue;
    const i = Math.min(n - 1, Math.max(0, Math.floor((v.at - state.startedAt) / bucketMs)));
    out[i]++;
  }
  return out;
}
