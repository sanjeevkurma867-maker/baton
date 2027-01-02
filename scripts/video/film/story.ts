// What the camera wrote down about one part of the film, and what follows from it: where the pointer is, what
// lights up, how close we are, and which word is being spoken.
import type { Act, Box, Reel, Said } from "../camera.ts";
import type { Line } from "../lines.ts";
import { BAR, WIDE, type Pane, type Ring } from "./paint.ts";
import { clamp, glide, land, mix, soft, type Goal } from "./time.ts";

export type { Reel, Said };
/** The names of the parts. */
export const TITLES: Record<number, string> = { 1: "Who swapped the phone?", 2: "The seal", 3: "One rule", 4: "At the door", 5: "Catch the thief", 6: "A return gets lost", 7: "On the belt", 8: "The architecture", 9: "The limits" };
/** What the drawings need to know about the project. It all comes from the real code and from real measurements. */
export type Facts = {
  key: string; lines: [number: number, text: string][]; gas: [string, number][]; links: string[]; marks: Record<string, [number, number][][]>; frames: Record<string, number>; live: boolean;
};

/** The part of the picture that is free of words, and how big a page is when all of it can be seen. */
const FREE = { left: 70, right: WIDE - 70, top: 78, bottom: 918 };
const [MIDX, MIDY] = [(FREE.left + FREE.right) / 2, (FREE.top + FREE.bottom) / 2];

/** Words that hold on to the next one, and words that like to begin a line. */
const HOLDS = /^(a|an|the|of|for|to|in|into|on|at|by|with|from|this|that|its|one|smart|million|each|does|has|is|not|no|and|or|so)$/i, BEGINS = /^(and|or|so|into|against|that|who|while|until|for|does)$/i;
/** Cuts a sentence into lines that are read at one glance. A comma or a stop is the best place for a cut. */
export function rows({ words }: Said) {
  const n = words.length, cost = [0], from = [0];
  for (let b = 1; b <= n; b++) {
    cost[b] = Infinity;
    for (let a = 0; a < b; a++) {
      const long = words.slice(a, b).reduce((sum, w) => sum + w.text.length + 1, -1), stop = /[.?!]$/.test(words[b - 1].text) ? 2.6 : /[,:]$/.test(words[b - 1].text) ? 1.6 : 0;
      const inside = words.slice(a, b - 1).filter((w) => /[.?!]$/.test(w.text)).length, good = HOLDS.test(words[b - 1].text) ? -2 : BEGINS.test(words[b]?.text ?? "") ? 0.9 : 0;
      const price = cost[a] + 1 + ((long - 36) / 15) ** 2 - stop - good + (long > 16 ? inside : 0) + (long > 52 ? 99 : 0);
      if (price < cost[b]) [cost[b], from[b]] = [price, a];
    }
  }
  const out: [number, number][] = [];
  for (let b = n; b > 0; b = from[b]) out.unshift([from[b], b]);
  return out;
}

type Timed = Act & { at: number };
type Of<K extends Act["do"]> = Extract<Act, { do: K }> & { at: number };
/** What the film lights up although the camera did not look there while the site was filmed. */
const MORE: Record<number, (film: Story) => Timed[]> = {
  // It stays close to the seeds that rolled, and lights them up.
  2: (film) => {
    const box = { x: 40, y: 95, width: 562, height: 505 };
    return [{ at: film.word("2.4", "The", 2) - 0.3, do: "look", box, zoom: 1.24 }, { at: film.word("2.4", "shows") - 0.15, do: "ring", box }];
  },
  // The coins are heard when the money has come to its new row.
  4: (film) => flights(film).map(({ go }) => ({ at: go + FLIGHT - 0.1, do: "sound", what: "money" })),
  // The two rows with the money that the warehouse and the courier lock. Then it goes close to what the thief tries.
  5: (film) => [
    { at: film.word("5.2", "warehouse") + 0.15, do: "ring", box: { x: 571, y: 432, width: 299, height: 97 } },
    { at: film.word("5.6", "courier"), do: "look", box: { x: 24, y: 80, width: 520, height: 300 }, zoom: 1.8 },
    { at: film.word("5.6", "refused", 0) + 0.32, do: "look", box: { x: 24, y: 130, width: 520, height: 364 }, zoom: 1.8 },
  ],
  // What the camera over the belt sees, then the numbers for the handovers, then the box that was opened, and back.
  7: (film) => {
    const eye = { x: 688, y: 100, width: 571, height: 300 }, numbers = { x: 592, y: 594, width: 334, height: 120 }, opened = film.word("7.3", "Box") - 0.1;
    return [
      { at: film.word("7.2", "signs") + 0.3, do: "look", box: eye, zoom: 2.14 }, { at: film.word("7.2", "These") - 0.1, do: "look", box: numbers, zoom: 1.7 },
      { at: film.word("7.2", "These") + 0.3, do: "ring", box: numbers }, { at: opened, do: "ring", box: null }, { at: opened, do: "look", box: eye, zoom: 2.14 },
      { at: film.word("7.3", "so") - 0.1, do: "look", box: { x: 0, y: 69, width: 1280, height: 580 }, zoom: 1.25 },
    ];
  },
};

/** The money that moves when the courier signs at the door: from which row of the table to which one, and when. */
export const FLIGHT = 0.95;
export const flights = (film: Story) => {
  const w = (text: string) => film.word("4.4", text);
  return [
    { from: 5, to: 2, sum: "₹20,000", words: "waits in the contract", at: w("₹20,000"), go: w("leaves") + 0.1, end: w("funder") },
    { from: 7, to: 3, sum: "₹19,600", words: "paid early, for 2%", at: w("funder"), go: w("pays"), end: film.reel.seconds + 1 },
  ];
};

export class Story {
  readonly reel: Reel;
  readonly facts: Facts;
  readonly base: number;
  private readonly camera: (t: number) => number[];
  private readonly whole: [number, number];

  constructor(reel: Reel, facts: Facts) {
    this.reel = { ...reel };
    this.facts = facts;
    this.reel.acts = [...reel.acts, ...(MORE[reel.part]?.(this) ?? [])].sort((a, b) => a.at - b.at);
    const { width, height } = reel.tracks[0];
    this.whole = [width, height + BAR];
    this.base = Math.min((FREE.bottom - FREE.top) / this.whole[1], (FREE.right - FREE.left) / this.whole[0]);
    // Two moves right after each other would only make people dizzy, so the first one is left out.
    const looks = this.acts("look").filter((l, k, all) => l.k === undefined && !(all[k + 1] && all[k + 1].at - l.at < 0.45));
    this.camera = glide([{ at: 0, to: this.aim(null) }, ...looks.map((l): Goal => ({ at: l.at, to: this.aim(l.box, l.zoom) }))], reel.seconds + 1);
  }

  acts = <K extends Act["do"]>(what: K) => this.reel.acts.filter((a) => a.do === what) as Of<K>[];
  said = (line: Line) => this.reel.says.find((s) => s.line === line)!;
  /** When a word is spoken. If it comes more than once, `nth` says which one is meant. */
  word = (line: Line, text: string, nth?: number) => {
    const { at, words } = this.said(line), bare = (w: string) => w.toLowerCase().replace(/[.,:?!]+$/, "");
    const all = words.filter((w) => bare(w.text) === bare(text)), found = all[nth ?? 0];
    if (!found) throw new Error(`Nobody says "${text}" in ${line}.`);
    if (nth === undefined && all.length > 1) throw new Error(`"${text}" comes ${all.length} times in ${line}. Which one is it?`);
    return at + found.from;
  };
  /** When a sentence is over. */
  end = (line: Line) => this.said(line).at + this.said(line).seconds;

  /** The place and the size that show a box well: middle of the page, and how much bigger than usual. What is read comes to
   *  the middle. For something that is only pressed, the page moves no further than it must, so that no words are cut off. */
  private aim(box: Box | null, most?: number) {
    const [w, h] = this.whole, pressed = most !== undefined;
    most ??= 1.62;
    if (!box) return [w / 2, h / 2, 0];
    const zoom = clamp(Math.min(((FREE.right - FREE.left) * 0.84) / (box.width * this.base), ((FREE.bottom - FREE.top) * 0.86) / (box.height * this.base)), 1, most), s = this.base * zoom;
    // The edge of the page may come into the picture, but not far.
    const hold = (begin: number, long: number, size: number, room: number) => {
      const middle = begin + long / 2, play = Math.max(0, (room / s - long) / 2 - 50), edge = room / 2 / s - 26;
      return size * s <= room + 1 ? size / 2 : clamp(pressed ? clamp(size / 2, middle - play, middle + play) : middle, edge, size - edge);
    };
    return [hold(box.x, box.width, w, FREE.right - FREE.left), hold(box.y + BAR, box.height, h, FREE.bottom - FREE.top), Math.log(zoom)];
  }

  /** The newest picture of a screen. After a cut, or when another page opens, the one before it goes over into the new one. */
  seen(k: number, t: number) {
    const { pictures } = this.reel.tracks[k];
    const at = (s: number) => {
      let [low, high] = [0, pictures.length - 1];
      while (low < high) { const m = (low + high + 1) >> 1; if (pictures[m].at <= s + 1e-4) low = m; else high = m - 1; }
      return `/reels/${this.reel.part}/${pictures[low].file}`;
    };
    const cut = [...this.acts("cut").map(({ at }) => ({ at, to: at + 0.06 })), ...this.acts("turn")].findLast((c) => c.at <= t && t < Math.max(c.at + 0.5, c.to));
    return cut ? { file: at(Math.max(t, cut.to)), before: at(cut.at - 0.02), fade: 1 - soft(t, cut.at, cut.at + 0.5) } : { file: at(t) };
  }

  /** What is lit up on the page. Two at a time, because one goes out while the next one comes. */
  rings(t: number): Ring[] {
    const all = this.acts("ring");
    return all.flatMap((r, k) => {
      if (!r.box) return [];
      const end = all[k + 1]?.at ?? this.reel.seconds, strength = soft(t, r.at - 0.1, r.at + 0.3) * (1 - soft(t, end - 0.1, end + 0.25));
      return strength > 0 ? [{ box: r.box, strength, drawn: land(t, r.at - 0.05, 0.75) }] : [];
    }).slice(-2);
  }

  /** The page in its window. `there` is 0 while it is away, and 1 when it has come. */
  window(t: number, there = 1): Pane {
    const [x, y, zoom] = this.camera(t), scale = this.base * Math.exp(zoom), [w, h] = this.whole, away = 1 - there;
    const address = this.acts("address").findLast((a) => a.at <= t + 0.01) ?? this.acts("address")[0];
    return {
      ...this.seen(0, t), bar: address?.url ?? "", width: w, height: h - BAR, rings: this.rings(t), dim: 0.5,
      x: MIDX - (x - w / 2) * scale + away * 150, y: MIDY - (y - h / 2) * scale + away * 190, z: -900 * away, scale, turn: -24 * away, tilt: 12 * away, alpha: clamp(there * 1.6), dark: 0.3 * away,
    };
  }

  /** The pointer, in dots of the page, and how much of it there is. */
  pointer(t: number) {
    const moves = this.acts("move"), k = moves.findLastIndex((m) => m.at <= t);
    if (k < 0) return null;
    const m = moves[k], begin = m.at, from = k ? moves[k - 1] : { x: this.whole[0] * 0.66, y: this.whole[1] + 60 }, done = soft(t, begin, begin + m.ms / 1000);
    const long = Math.hypot(m.x - from.x, m.y - from.y), bow = Math.sin(done * Math.PI) * Math.min(38, long * 0.07);
    const press = this.acts("press").findLast((p) => p.at <= t && p.at > begin), last = press?.at ?? begin + m.ms / 1000, next = moves[k + 1]?.at ?? Infinity;
    const rest = Math.min(next - last < 2 ? Infinity : last + 0.9, this.acts("rest").find((r) => r.at > begin)?.at ?? Infinity);
    const was = k && begin - (this.acts("press").findLast((p) => p.at < begin)?.at ?? 0) < 2 ? 1 : soft(t, begin, begin + 0.18);
    return {
      x: mix(from.x, m.x, done) + (long ? ((m.y - from.y) / long) * bow : 0), y: mix(from.y, m.y, done) - (long ? ((m.x - from.x) / long) * bow : 0),
      show: was * (1 - soft(t, rest, rest + 0.3)), down: press ? 1 - land(t, press.at + 0.05, 0.3) : 0, since: press ? t - press.at : Infinity,
    };
  }
}
