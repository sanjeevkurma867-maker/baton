// Every sound that belongs to something you can see. The moments come from what was filmed, from the words, and from
// the 3D pictures: a seed is heard when it lands on the paper. Most sounds are made in `band.ts`, and a few are
// recordings that come with iMovie.
import { mkdirSync } from "node:fs";
import { beep, bell, boom, click, Ears, filter, load, mallet, pop, put, rollers, room, rustle, seed, thud, tick, whoosh } from "./band.ts";
import { WIDTH } from "./camera.ts";
import type { Facts, Story } from "./film/story.ts";
import { chance, clamp, LEAD, soft, TAIL } from "./film/time.ts";
import { CACHE } from "./voice.ts";

const IMOVIE = "/Applications/iMovie.app/Contents/Resources", KEEP = `${CACHE}/sounds`;
const clip = (name: string) => { mkdirSync(KEEP, { recursive: true }); return load(`${IMOVIE}/${name}`, KEEP); };
const boxes = () => clip("iLife Sound Effects/Foley/Packing Boxes.caf"), doorbell = () => clip("iMovie Sound Effects/Doorbell.mp3"), coins = () => clip("iLife Sound Effects/Foley/Coin Drop on Wood.caf"), shutter = () => clip("iLife Sound Effects/Foley/Camera Shutter.caf");

/** Something is right. */
const yes = (fx: Ears, at: number, loud = 0.5, side = 0) => [88, 93].forEach((key, k) => bell(fx, { at: at + k * 0.075, key, long: 0.9, loud: loud * (k ? 1 : 0.7), side }));
/** Something is wrong. */
const no = (fx: Ears, at: number, loud = 0.5) => [0, 0.15].forEach((late, k) => { beep(fx, at + late, loud, k ? 208 : 247, 0.12); mallet(fx, { at: at + late, key: k ? 56 : 59, long: 0, loud: loud * 0.9 }); });
const money = (fx: Ears, at: number, loud = 0.4) => { put(fx, coins(), { at, loud: loud * 0.5, from: 0, long: 0.5, side: 0.25, fade: 0.2 }); yes(fx, at + 0.05, loud * 0.7, 0.25); };
/** When something that goes from 0 to 1 softly has come this far. */
const reach = (k: number, from: number, to: number) => { let [a, b] = [from, to]; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (soft(m, from, to) < k) a = m; else b = m; } return a; };
/** When each seed has stopped falling: after its last long way from one picture to the next. */
function landings(marks: [number, number][][]) {
  return marks[0].map((_, n) => {
    let last = 0;
    for (let i = 1; i < marks.length; i++) if (Math.hypot(marks[i][n][0] - marks[i - 1][n][0], marks[i][n][1] - marks[i - 1][n][1]) > 11) last = i;
    return last / 60;
  });
}

const scenes: Record<number, (film: Story, fx: Ears, facts: Facts) => void> = {
  1: (film, fx) => {
    const named = ["seller", "warehouse", "courier", "buyer"].map((n) => film.word("1.2", n)), w = film.word;
    const [brick, count, full, market, baton] = [w("1.1", "brick") - 0.1, w("1.3", "In", 0) - 0.3, w("1.3", "425") + 0.12, w("1.4", "Today") - 0.25, w("1.6", "Baton") - 0.45];
    put(fx, boxes(), { at: 0.42, from: 0, long: 0.62, loud: 1.7, fade: 0.2 });
    put(fx, boxes(), { at: 1.02, from: 1, long: 0.3, loud: 1.6, side: -0.3, fade: 0.1 });
    put(fx, boxes(), { at: 1.36, from: 1.44, long: 0.36, loud: 1.5, side: 0.3, fade: 0.1 });
    rustle(fx, 1, 0.85, 0.5, { low: 420, high: 800, rough: 26 });
    thud(fx, brick, 0.8, { hz: 78, hard: 0.9 });
    whoosh(fx, w("1.2", "Who") - 0.25, 0.5, 0.2);
    named.forEach((at, k) => { pop(fx, at - 0.16, 0.62, 69 + [0, 2, 5, 7][k], -0.6 + k * 0.4); mallet(fx, { at: at + 0.4, key: 86 - (k % 2) * 3, long: 0, loud: 0.34, side: -0.5 + k * 0.4 }); });
    whoosh(fx, count - 0.1, 0.6, 0.24);
    for (let n = 9; n <= 425; n += 8) tick(fx, reach(n / 425, count + 0.5, full), 0.22 + 0.16 * (n / 425), (1500 + n * 1.6) * (0.94 + 0.12 * chance(n)), -0.5 + chance(n) * 1.1);
    bell(fx, { at: full, key: 86, long: 1.6, loud: 0.5, side: -0.4 });
    thud(fx, full, 0.5, { hz: 90, side: -0.3 });
    whoosh(fx, w("1.3", "every") - 0.05, 0.75, 0.16, { low: 700, high: 3200 });
    whoosh(fx, market - 0.15, 0.5, 0.26);
    thud(fx, market + 0.2, 0.45);
    (["runs", "holds", "keeps"] as const).forEach((n, k) => pop(fx, w("1.4", n) + 0.02, 0.6, 69 + k * 3, -0.5 + k * 0.5));
    whoosh(fx, w("1.5", "loses") - 0.05, 0.95, 0.4, { low: 170, high: 1500, peak: 0.12, from: 0, until: 0.5 });
    thud(fx, w("1.5", "parcel"), 0.75, { hz: 88, side: 0.3, hard: 0.8 });
    whoosh(fx, w("1.5", "judges") - 0.2, 0.5, 0.26, { from: 0, until: 0 });
    thud(fx, w("1.5", "judges") + 0.2, 0.55, { hz: 104, side: -0.4, hard: 0.7 });
    thud(fx, w("1.5", "itself") + 0.05, 0.8, { hz: 84, side: 0.4, hard: 0.9 });
    whoosh(fx, baton - 0.05, 0.62, 0.5, { from: -0.9, until: 0.1, peak: 0.75 });
    mallet(fx, { at: baton + 0.52, key: 62, long: 0, loud: 0.5 });
  },
  2: (film, fx, facts) => {
    const begin = film.said("2.1").at - 0.35, nobody = film.word("2.1", "Nobody"), turns = film.word("2.2", "turns"), come = film.word("2.2", "There") - 0.42, [again, photo, peel] = film.acts("press").map((p) => p.at);
    landings(facts.marks.seeds).forEach((s, n) => seed(fx, begin + s, 0.3 + 0.32 * chance(n + 40), (facts.marks.seeds[facts.marks.seeds.length - 1][n][0] - 760) / 900, n));
    put(fx, boxes(), { at: begin + 4.78, from: 2.94, long: 1.05, loud: 0.19, pitch: 0.88, side: 0.1, fade: 0.12 });
    thud(fx, begin + 5.84, 0.35, { hz: 150, hard: 0.9 });
    for (let k = 0; k < 34; k++) bell(fx, { at: nobody + 0.15 + chance(k) * 1.35, key: [86, 88, 90, 93, 95, 98][Math.floor(chance(k + 7) * 6)], long: 0.7, loud: 0.1 + 0.07 * chance(k + 20), side: chance(k + 60) * 1.4 - 0.9 });
    pop(fx, turns - 0.1, 0.55, 71, 0.4);
    for (let n = 0; n < 42; n += 2) tick(fx, turns + 0.6 + n * 0.012, 0.4, 2700 + 40 * n, 0.1 + n / 60);
    yes(fx, turns + 1.25, 0.45, 0.4);
    whoosh(fx, come - 0.05, 0.75, 0.36);
    for (let n = 0; n < 46; n++) seed(fx, again + 0.14 + 0.5 * chance(n + 0.5) ** 1.3, 0.34, chance(n + 90) - 0.8, n + 300);
    put(fx, shutter(), { at: photo + 0.06, loud: 0.24 });
    rustle(fx, peel + 0.08, 0.5, 0.5, { low: 1500, high: 3800, rough: 110, side: -0.3 });
    for (let n = 0; n < 12; n++) seed(fx, peel + 0.5 + 0.5 * chance(n + 0.2), 0.4, chance(n + 30) - 0.8, n + 700);
  },
  3: (film, fx) => {
    const w = film.word, [you, signs, next] = [w("3.1", "You"), w("3.1", "signs"), w("3.2", "At") - 0.35], steps = [signs + 0.05, signs + 0.55, signs + 1];
    PLACES.forEach((k) => pop(fx, you - 0.34 + k * 0.07, 0.34, 66 + k * 2, -0.6 + k * 0.4));
    pop(fx, you - 0.1, 0.55, 78, -0.5);
    steps.forEach((at, k) => { whoosh(fx, at - 0.16, 0.42, 0.34, { from: -0.7 + k * 0.4, until: -0.3 + k * 0.4, peak: 0.5 }); mallet(fx, { at: at + 0.22, key: [69, 74, 78][k], long: 0, loud: 0.62, side: -0.2 + k * 0.4 }); });
    whoosh(fx, next - 0.1, 0.6, 0.36);
    rustle(fx, next + 0.12, 0.42, 0.34, { low: 900, high: 2600, rough: 30, side: 0.5 });
    const rows = [["seal", 0], ["takes", 1], ["gives", 2]] as const;
    for (const [name, k] of rows) {
      const [from, done] = [w("3.2", name), w("3.2", "signs", k)];
      if (k) rustle(fx, from, done + 0.35 - from, 0.3, { low: 2100, high: 3300, rough: 21, side: 0.55, seed: k + 5 });
      else for (let n = 0; n < 34; n++) seed(fx, from + chance(n + 99) * 0.5, 0.42, 0.5, n + 40);
      bell(fx, { at: done + 0.17, key: [86, 90, 93][k], long: 1.1, loud: 0.42, side: 0.35 });
      pop(fx, done + 0.14, 0.45, 74 + k * 2, 0.35);
    }
    const all = w("3.2", "signs", 2) + 0.45;
    whoosh(fx, all, 0.6, 0.38, { from: -0.5, until: 0.1, peak: 0.6 });
    mallet(fx, { at: all + 0.5, key: 74, long: 0, loud: 0.6 });
  },
  4: (film, fx) => {
    // It rings in the key of the music.
    put(fx, doorbell(), { at: 0.3, loud: 0.2, pitch: 2 ** (-0.44 / 12), long: 2.4, fade: 1.2 });
    film.acts("look").forEach((l, k) => whoosh(fx, l.at - 0.3, 0.6, 0.2, k % 2 ? { from: 0.6, until: -0.6 } : {}));
  },
  5: (film, fx) => {
    const begin = film.said("5.4").at;
    whoosh(fx, begin + 0.24, 0.6, 0.4);
    rustle(fx, begin + 0.84, 0.34, 0.7, { low: 1300, high: 4200, rough: 130 });
    for (let n = 0; n < 16; n++) seed(fx, begin + 0.95 + 0.6 * chance(n + 0.4), 0.5, chance(n + 12) * 1.2 - 0.6, n + 900);
    whoosh(fx, begin + 1.02, 0.85, 0.34, { low: 200, high: 1100, from: -0.1, until: 0.8 });
    thud(fx, begin + 2.5, 0.85, { hz: 74, hard: 0.9 });
    whoosh(fx, film.word("5.4", "Some") + 0.2, 0.55, 0.34, { from: 0.6, until: -0.6 });
  },
  6: () => {},
  7: (film, fx) => {
    const begin = film.said("7.1").at - 0.35, come = film.end("7.1") - 0.1;
    rollers(fx, LEAD - 0.5, come + 0.5 - LEAD, 0.48);
    for (const x of [0, 27.5, 54, 82, -27, -53]) {
      const at = begin + 2.05 - x / 15 + 0.1;
      if (at > LEAD - 0.2 && at < come) { beep(fx, at, 0.6, 1568, 0.075, 0.1); pop(fx, at + 0.1, 0.42, 79, 0.2); }
    }
    whoosh(fx, come - 0.05, 0.75, 0.36);
    rollers(fx, film.said("7.2").at, film.end("7.3") - film.said("7.2").at, 0.24);
  },
  8: (film, fx) => {
    const w = film.word, [chain, code, site, sums, moves, back] = [film.said("8.2").at - 0.2, film.said("8.3").at - 0.25, film.said("8.4").at - 0.3, film.said("8.6").at - 0.3, film.said("8.7").at - 0.3, film.end("8.7") + 0.1];
    PLACES.forEach((k) => pop(fx, LEAD - 0.3 + k * 0.08, 0.34, 66 + k * 2, -0.6 + k * 0.4));
    for (let k = 0; k < 3; k++) { const at = w("8.1", "sign") + 0.15 + k * 0.42; rustle(fx, at - 0.3, 0.18, 0.3, { low: 1200, high: 2600, side: -0.4 + k * 0.4 }); for (let n = 0; n < 3; n++) tick(fx, at + n * 0.1 + 0.04, 0.5, 1900 + n * 380, -0.4 + k * 0.4); }
    pop(fx, w("8.1", "normal"), 0.55, 72);
    whoosh(fx, chain - 0.05, 0.6, 0.3, { from: 0, until: 0, low: 180, high: 900 });
    (["holds", "checks", "decides"] as const).forEach((n, k) => { mallet(fx, { at: w("8.2", n), key: [74, 78, 81][k], long: 0, loud: 0.55, side: -0.4 + k * 0.4 }); tick(fx, w("8.2", n), 0.35, 1500); });
    whoosh(fx, code - 0.05, 0.6, 0.34);
    (["seal", "giver", "receiver"] as const).forEach((n, k) => bell(fx, { at: w("8.3", n), key: [81, 86, 90][k], long: 1, loud: 0.46, side: 0.35 }));
    no(fx, w("8.3", "Without") + 0.12, 0.62);
    thud(fx, w("8.3", "worth") + 0.03, 0.7, { hz: 86, side: 0.35, hard: 0.9 });
    for (const at of [site, back]) whoosh(fx, at, 0.65, 0.32, { from: 0.6, until: -0.6 });
    whoosh(fx, sums - 0.05, 0.55, 0.3);
    (["honest", "three", "transactions"] as const).forEach((n, k) => pop(fx, w("8.6", n) - 0.08, 0.6, 69 + [0, 5, 9][k], -0.5 + k * 0.5));
    put(fx, coins(), { at: w("8.6", "30"), loud: 0.34, long: 1.4, fade: 0.5 });
    whoosh(fx, moves, 0.55, 0.3);
    const began = w("8.7", "tried") - 0.3;
    // Each of them hits the shield, and bounces off.
    for (let n = 0; n < 150; n++) { const at = began + chance(n) * 5.4 + 0.62; if (at < back) tick(fx, at, 0.16 + 0.16 * chance(n + 5), 900 + 1500 * chance(n + 200), 0.3 + 0.5 * Math.cos(chance(n + 300) * 6.283)); }
    boom(fx, began + 0.7, 0.3, { hz: 52, long: 1.6 });
    pop(fx, w("8.7", "lost"), 0.6, 74, -0.4);
    yes(fx, w("8.7", "lost") + 0.1, 0.4, -0.4);
  },
  9: (film, fx) => {
    const begin = film.said("9.2").at - 0.4, baton = film.word("9.2", "That", 1) - 0.1;
    whoosh(fx, begin - 0.05, 0.75, 0.34);
    whoosh(fx, baton - 0.28, 0.62, 0.5, { from: -0.9, until: 0, peak: 0.75 });
    [0, 1, 2].forEach((k) => pop(fx, baton + 0.8 + k * 0.16, 0.42, 74 + k * 2, -0.6));
  },
};
const PLACES = [0, 1, 2, 3];

export function effects(film: Story, facts: Facts, seconds: number): Ears {
  const fx = new Ears(seconds), { part, seconds: long } = film.reel;
  scenes[part](film, fx, facts);
  const side = (x?: number) => clamp(((x ?? WIDTH / 2) / WIDTH) * 1.4 - 0.7, -0.7, 0.7);
  for (const p of film.acts("press")) click(fx, p.at + 0.05, 0.9, side(film.acts("move").findLast((m) => m.at <= p.at)?.x));
  for (const t of film.acts("tap")) { tick(fx, t.at + 0.24, 0.5, 820); thud(fx, t.at + 0.24, 0.3, { hz: 190, hard: 0.5 }); }
  film.acts("ring").filter((r) => r.box).forEach((r, k) => { whoosh(fx, r.at - 0.12, 0.42, 0.13, { low: 900, high: 3000, from: -0.3, until: 0.3 }); bell(fx, { at: r.at + 0.06, key: [81, 86, 90][k % 3], long: 0.9, loud: 0.2 }); });
  // Time goes by.
  for (const c of film.acts("cut")) { for (let k = 0; k < 7; k++) tick(fx, c.at + 0.5 * (k / 7) ** 0.8, 0.62 - k * 0.05, k % 2 ? 1250 : 1750, k % 2 ? 0.25 : -0.25); whoosh(fx, c.at - 0.05, 0.6, 0.24, { low: 500, high: 2600 }); }
  for (const s of film.acts("stamp")) { whoosh(fx, s.at - 0.2, 0.2, 0.3, { from: 0, until: 0, peak: 0.9 }); thud(fx, s.at + 0.01, 0.85, { hz: 82, hard: 0.9 }); rustle(fx, s.at, 0.09, 0.6, { low: 500, high: 1400 }); no(fx, s.at + 0.08, 0.34); }
  for (const s of film.acts("sound")) ({ yes: () => yes(fx, s.at), no: () => no(fx, s.at, 0.5), money: () => money(fx, s.at) })[s.what]();
  // The stripes fly over the picture, at the beginning and at the end of a part.
  if (part > 1) { boom(fx, 0.02, 0.42, { hz: 62, long: 0.7 }); whoosh(fx, LEAD - 0.5, 0.66, 0.5, { from: -0.9, until: 0.9, peak: 0.45 }); }
  if (part < 9) whoosh(fx, long - TAIL - 0.04, TAIL + 0.1, 0.52, { from: -0.9, until: 0.7, peak: 0.72 });
  const far = new Ears(seconds).add(fx);
  far.each((x) => filter(x, "high", 260));
  return fx.add(room(far, 0.85, { bright: 5200, size: 0.62, wait: 0.011 }), 0.34);
}
