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

type Of<K extends Act["do"]> = Extract<Act, { do: K }> & { at: number };

export class Story {
  readonly reel: Reel;
  readonly facts: Facts;
  readonly base: number;
  private readonly camera: (t: number) => number[];
  private readonly whole: [number, number];

  constructor(reel: Reel, facts: Facts, more: Act[] = []) {
    this.reel = reel;
    this.facts = facts;
    if (more.length) reel.acts = [...reel.acts, ...more].sort((a, b) => a.at - b.at);
    const { width, height } = reel.tracks[0];
    this.whole = [width, height + BAR];
    this.base = Math.min((FREE.bottom - FREE.top) / this.whole[1], (FREE.right - FREE.left) / this.whole[0]);
    // Two moves right after each other would only make people dizzy, so the first one is left out.
    const looks = this.acts("look").filter((l, k, all) => l.k === undefined && !(all[k + 1] && all[k + 1].at - l.at < 0.45));
    this.camera = glide([{ at: 0, to: this.aim(null) }, ...looks.map((l): Goal => ({ at: l.at, to: this.aim(l.box, l.zoom) }))], reel.seconds + 1);
  }

  acts = <K extends Act["do"]>(what: K) => this.reel.acts.filter((a) => a.do === what) as Of<K>[];
  said = (line: Line) => this.reel.says.find((s) => s.line === line)!;
  /** When a word is spoken. `nth` is for a word that comes more than once. */
  word = (line: Line, text: string, nth = 0) => {
    const { at, words } = this.said(line), bare = (w: string) => w.toLowerCase().replace(/[.,:?!]+$/, "");
    const found = words.filter((w) => bare(w.text) === bare(text))[nth];
    if (!found) throw new Error(`Nobody says "${text}" in ${line}.`);
    return at + found.from;
  };
  /** When a sentence is over. */
  end = (line: Line) => this.said(line).at + this.said(line).seconds;

  /** The place and the size that show a box well: middle of the page, and how much bigger than usual. */
  private aim(box: Box | null, most = 1.62) {
    const [w, h] = this.whole;
    if (!box) return [w / 2, h / 2, 0];
    const zoom = clamp(Math.min(((FREE.right - FREE.left) * 0.84) / (box.width * this.base), ((FREE.bottom - FREE.top) * 0.86) / (box.height * this.base)), 1, most), s = this.base * zoom;
    // The edge of the page may come into the picture, but not far.
    const hold = (middle: number, size: number, room: number) => (size * s <= room ? size / 2 : clamp(middle, room / 2 / s - 26, size - room / 2 / s + 26));
    return [hold(box.x + box.width / 2, w, FREE.right - FREE.left), hold(box.y + BAR + box.height / 2, h, FREE.bottom - FREE.top), Math.log(zoom)];
  }

  /** The newest picture of a screen, and the one before a cut while they change places. */
  seen(k: number, t: number) {
    const { pictures } = this.reel.tracks[k];
    const at = (s: number) => {
      let [low, high] = [0, pictures.length - 1];
      while (low < high) { const m = (low + high + 1) >> 1; if (pictures[m].at <= s + 1e-4) low = m; else high = m - 1; }
      return `/reels/${this.reel.part}/${pictures[low].file}`;
    };
    const cut = this.acts("cut").findLast((c) => c.at <= t && t < c.at + 0.5);
    return cut ? { file: at(Math.max(t, cut.at + 0.06)), before: at(cut.at - 0.02), fade: 1 - soft(t, cut.at, cut.at + 0.5) } : { file: at(t) };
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
