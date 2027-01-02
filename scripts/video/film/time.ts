// Every picture of the film is made from nothing but its moment, so it can be drawn in any order.
// These are the ways in which things can change.
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** From 0 to 1 between two moments, soft at both ends. */
export const soft = (t: number, from: number, to: number) => { const k = clamp((t - from) / (to - from)); return k * k * k * (k * (6 * k - 15) + 10); };
/** From 0 to 1, quick at first, and then it settles. */
export const land = (t: number, from: number, seconds = 0.5) => 1 - (1 - clamp((t - from) / seconds)) ** 4;
/** Like `land`, but it goes a little too far at first. */
export const pop = (t: number, from: number, seconds = 0.42) => { const k = clamp((t - from) / seconds) - 1; return t < from ? 0 : 1 + 2.7 * k ** 3 + 1.7 * k ** 2; };
/** 1 between two moments and 0 outside, soft at both ends. */
export const there = (t: number, from: number, to: number, edge = 0.25) => soft(t, from, from + edge) * (1 - soft(t, to - edge, to));
/** The same number for the same question, and a different one for the next. */
export const chance = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** How long the name of a part stands there before anybody speaks, and how long its last picture stays. */
export const LEAD = 1.05, TAIL = 0.4;
/** How many pictures a second of the film has. */
export const RATE = 60;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export type Goal = { at: number; to: number[] };
const STEPS = 240;
/**
 * A way through some goals, each from its own moment on. It is smooth, it never goes too far, and it sets off
 * a little early, because a film knows what comes next.
 */
export function glide(goals: Goal[], seconds: number, lag = 0.105, early = 0.36): (t: number) => number[] {
  const wide = goals[0].to.length, count = Math.ceil(seconds * STEPS) + 2, all = new Float64Array(count * wide), k = 1 - Math.exp(-1 / STEPS / lag);
  // Four times in a row, each one runs after the one before it.
  const run = [0, 1, 2, 3].map(() => [...goals[0].to]);
  for (let i = 0, g = 0; i < count; i++) {
    while (g + 1 < goals.length && goals[g + 1].at - early <= i / STEPS) g++;
    for (let n = 0; n < wide; n++) {
      let ahead = goals[g].to[n];
      for (const r of run) ahead = r[n] += (ahead - r[n]) * k;
      all[i * wide + n] = ahead;
    }
  }
  return (t) => {
    const s = clamp(t * STEPS, 0, count - 1.001), i = Math.floor(s);
    return Array.from({ length: wide }, (_, n) => mix(all[i * wide + n], all[(i + 1) * wide + n], s - i));
  };
}
