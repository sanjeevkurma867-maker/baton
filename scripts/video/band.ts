// A small orchestra. The piano, the guitar, the strings and the drums are recordings that come with GarageBand on
// a Mac, and every note is played from here. Bass, bells and noises are made from nothing but numbers.
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { chance, clamp, mix } from "./film/time.ts";

export const RATE = 48_000;
const BOXES = ["/Library/Application Support/Logic", "/Library/Application Support/GarageBand/Instrument Library/Sampler"];

/** What two ears hear. */
export class Ears {
  readonly l: Float32Array;
  readonly r: Float32Array;
  constructor(seconds: number) {
    this.l = new Float32Array(Math.ceil(seconds * RATE));
    this.r = new Float32Array(Math.ceil(seconds * RATE));
  }
  /** Adds another sound, from a moment on. */
  add(other: Ears, gain = 1, at = 0) {
    const from = Math.round(at * RATE), n = Math.min(other.l.length, this.l.length - from);
    for (let i = Math.max(0, -from); i < n; i++) {
      this.l[from + i] += other.l[i] * gain;
      this.r[from + i] += other.r[i] * gain;
    }
    return this;
  }
  each(change: (one: Float32Array) => void) {
    change(this.l);
    change(this.r);
    return this;
  }
}

// ── Filters ──
type Kind = "low" | "high" | "bell" | "shelf";
/** Takes away what is above or below a pitch, or makes the sounds around it louder or softer. */
export function filter(x: Float32Array, kind: Kind, hz: number, q = 0.707, db = 0) {
  const w = (2 * Math.PI * Math.min(hz, RATE * 0.49)) / RATE, c = Math.cos(w), s = Math.sin(w) / (2 * q), A = 10 ** (db / 40), root = 2 * Math.sqrt(A) * s;
  const [b0, b1, b2, a0, a1, a2] = kind === "low" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + s, -2 * c, 1 - s] : kind === "high" ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + s, -2 * c, 1 - s]
    : kind === "bell" ? [1 + s * A, -2 * c, 1 - s * A, 1 + s / A, -2 * c, 1 - s / A]
    : [A * (A + 1 + (A - 1) * c + root), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - root), A + 1 - (A - 1) * c + root, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - root];
  return run(x, [b0 / a0, b1 / a0, b2 / a0], [a1 / a0, a2 / a0]);
}
function run(x: Float32Array, [b0, b1, b2]: number[], [a1, a2]: number[]) {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const now = x[i], y = b0 * now + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = now; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

/** How loud something is to people, in LUFS: for the whole of it, or for each tenth of a second. */
export function loudness({ l, r }: { l: Float32Array; r: Float32Array }) {
  const step = RATE / 10, n = Math.floor(l.length / step), sums = new Float64Array(n);
  for (const one of [l, r]) {
    const x = Float32Array.from(one);
    run(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]);
    run(x, [1, -2, 1], [-1.99004745483398, 0.99007225036621]);
    for (let k = 0; k < n; k++) for (let i = k * step; i < (k + 1) * step; i++) sums[k] += (x[i] * x[i]) / step;
  }
  const lufs = (e: number) => -0.691 + 10 * Math.log10(e + 1e-12), blocks: number[] = [];
  for (let k = 0; k + 4 <= n; k++) blocks.push((sums[k] + sums[k + 1] + sums[k + 2] + sums[k + 3]) / 4);
  const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
  const heard = blocks.filter((e) => lufs(e) > -70), gate = lufs(mean(heard)) - 10;
  return { all: lufs(mean(heard.filter((e) => lufs(e) > gate))), each: blocks.map(lufs), most: lufs(Math.max(...blocks, 0)), between: (from: number, to: number) => lufs(mean(Array.from(sums.slice(Math.floor(from * 10), Math.max(Math.floor(from * 10) + 1, Math.ceil(to * 10)))))) };
}

/** A room: every sound comes back many times, softer and darker each time. */
export function room(dry: Ears, seconds: number, { bright = 5000, size = 1, wait = 0.018 } = {}): Ears {
  const wet = new Ears(dry.l.length / RATE), n = dry.l.length, late = Math.round(wait * RATE);
  const sizes = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((s) => Math.round(s * size)), lines = sizes.map((s) => new Float32Array(s)), at = new Int32Array(8), dark = new Float32Array(8), out = new Float32Array(8);
  const back = sizes.map((s) => 10 ** ((-3 * s) / RATE / seconds)), k = 1 - Math.exp((-2 * Math.PI * bright) / RATE);
  // First it is spread out, so that no single echo can be heard.
  const spread = (x: Float32Array, shift: number) => {
    for (const long of [225, 341, 441, 556]) {
      const line = new Float32Array(long + shift);
      for (let i = 0, p = 0; i < x.length; i++, p = p + 1 === line.length ? 0 : p + 1) {
        const old = line[p], now = x[i] + old * 0.62;
        line[p] = now;
        x[i] = old - now * 0.62;
      }
    }
    return x;
  };
  const [a, b] = [spread(Float32Array.from(dry.l), 0), spread(Float32Array.from(dry.r), 23)];
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < 8; j++) { dark[j] += (lines[j][at[j]] - dark[j]) * k; out[j] = dark[j]; sum += out[j]; }
    sum *= 0.25;
    const [x, y] = i < late ? [0, 0] : [a[i - late], b[i - late]];
    for (let j = 0; j < 8; j++) {
      lines[j][at[j]] = (out[j] - sum) * back[j] + (j & 1 ? y : x) * 0.35;
      at[j] = at[j] + 1 === sizes[j] ? 0 : at[j] + 1;
    }
    wet.l[i] = out[0] - out[2] + out[4] - out[6];
    wet.r[i] = out[1] - out[3] + out[5] - out[7];
  }
  return wet;
}

/** Makes sure that nothing is louder than the loudest that can be played. It looks a little ahead, so that nobody hears it work. */
export function limit(x: Ears, top: number) {
  const n = x.l.length, wide = Math.round(0.004 * RATE), need = new Float32Array(n).fill(1), low = new Float32Array(n), line = new Int32Array(n);
  for (let i = 0; i < n; i++) need[i] = Math.min(1, top / Math.max(top, Math.abs(x.l[i]), Math.abs(x.r[i])));
  let [head, tail] = [0, 0];
  for (let i = 0; i < n + wide; i++) {
    if (i < n) { while (tail > head && need[line[tail - 1]] >= need[i]) tail--; line[tail++] = i; }
    while (head < tail && line[head] < i - 2 * wide) head++;
    if (i >= wide) low[i - wide] = need[line[head]];
  }
  // Twice the same average: soft corners.
  for (let round = 0; round < 2; round++) {
    let sum = low[0] * wide;
    const old = Float32Array.from(low), half = wide >> 1;
    for (let i = 0; i < n; i++) { sum += old[Math.min(n - 1, i + half)] - old[Math.max(0, i + half - wide)]; low[i] = sum / wide; }
  }
  let most = 1;
  for (let i = 0; i < n; i++) { const g = Math.min(low[i], 1); most = Math.min(most, g); x.l[i] = clamp(x.l[i] * g, -top, top); x.r[i] = clamp(x.r[i] * g, -top, top); }
  return 20 * Math.log10(most);
}

// ── Recordings ──
type Tape = { file: string; begin: number; frames: number; wide: number; rate: number; kind: "big" | "small" | "float" };
type Clip = { l: Float32Array; r: Float32Array; rate: number };
const tapes = new Map<string, Tape>();
/** Finds out where the numbers begin in a sound file. */
function tape(file: string): Tape {
  const known = tapes.get(file);
  if (known) return known;
  const head = Buffer.alloc(1 << 16), f = openSync(file, "r"), size = statSync(file).size;
  readSync(f, head, 0, head.length, 0);
  closeSync(f);
  const word = (p: number) => head.toString("latin1", p, p + 4);
  let t: Tape | undefined;
  if (word(0) === "caff") {
    let [rate, wide, little] = [0, 0, false];
    for (let p = 8; p < head.length && !t; p += 12 + Number(head.readBigInt64BE(p + 4))) {
      if (word(p) === "desc") [rate, wide, little] = [head.readDoubleBE(p + 12), head.readUInt32BE(p + 36), (head.readUInt32BE(p + 24) & 2) > 0];
      if (word(p) === "data") t = { file, begin: p + 16, frames: Math.floor((size - p - 16) / 2 / wide), wide, rate, kind: little ? "small" : "big" };
    }
  } else if (word(0) === "RIFF") {
    let [rate, wide, float] = [0, 0, false];
    for (let p = 12; p < head.length && !t; p += 8 + head.readUInt32LE(p + 4) + (head.readUInt32LE(p + 4) & 1)) {
      if (word(p) === "fmt ") [rate, wide, float] = [head.readUInt32LE(p + 12), head.readUInt16LE(p + 10), head.readUInt16LE(p + 22) === 32];
      if (word(p) === "data") t = { file, begin: p + 8, frames: Math.floor(Math.min(size - p - 8, head.readUInt32LE(p + 4)) / (float ? 4 : 2) / wide), wide, rate, kind: float ? "float" : "small" };
    }
  }
  if (!t) throw new Error(`${file} cannot be read.`);
  tapes.set(file, t);
  return t;
}
function cut(t: Tape, from = 0, to = t.frames): Clip {
  const size = t.kind === "float" ? 4 : 2, n = Math.max(0, Math.min(to, t.frames) - from), bytes = Buffer.alloc(n * t.wide * size), f = openSync(t.file, "r");
  readSync(f, bytes, 0, bytes.length, t.begin + from * t.wide * size);
  closeSync(f);
  const read = (i: number) => (t.kind === "float" ? bytes.readFloatLE(i * 4) : (t.kind === "big" ? bytes.readInt16BE(i * 2) : bytes.readInt16LE(i * 2)) / 32768);
  const l = Float32Array.from({ length: n }, (_, i) => read(i * t.wide));
  return { l, r: t.wide > 1 ? Float32Array.from({ length: n }, (_, i) => read(i * t.wide + 1)) : l, rate: t.rate };
}
/** Any sound file, in the form that is used here. */
export function load(file: string, cache: string): Clip {
  const to = join(cache, `${basename(file).replace(/\W+/g, "-")}.wav`);
  if (!existsSync(to) || statSync(to).mtimeMs < statSync(file).mtimeMs) execFileSync("afconvert", ["-f", "WAVE", "-d", `LEF32@${RATE}`, file, to]);
  return cut(tape(to));
}

/** One recorded note: for which keys it is, how hard it was played, and where it is on the tape. */
type Zone = { tape: Tape; root: number; low: number; high: number; soft: number; hard: number; from: number; to: number; group: string; clip?: Clip; level?: number };
/** Reads the list of notes of an instrument. */
function notesOf(name: string, groups: RegExp): Zone[] {
  const file = BOXES.map((b) => join(b, "Sampler Instruments", name)).find(existsSync);
  if (!file) throw new Error(`There is no ${name} on this Mac. It comes with GarageBand: open GarageBand once, and it gets its instruments.`);
  const d = readFileSync(file), little = d.toString("latin1", 16, 20) === "TBOS", int = (p: number) => (little ? d.readInt32LE(p) : d.readInt32BE(p));
  const zones: number[] = [], sets: { name: string; soft: number; hard: number }[] = [], files: string[] = [];
  for (let p = 0; p + 84 <= d.length; p += 84 + int(p + 4)) {
    const kind = (int(p) >>> 24) & 15, title = d.toString("latin1", p + 20, p + 84).split("\0")[0], body = p + 84;
    if (kind === 1) zones.push(body);
    if (kind === 2) sets.push({ name: title, soft: d[body + 5], hard: d[body + 6] });
    if (kind === 3) {
      const [folder, last] = d.toString("latin1", body, body + int(p + 4)).replace(/^[^]*?(?=\/Library\/)/, "").split("\0").filter(Boolean);
      files.push(join(folder, last));
    }
  }
  const starts = zones.map((z) => int(z + 12)).sort((a, b) => a - b);
  return zones.flatMap((z) => {
    const set = sets[int(z + 88)], from = int(z + 12), t = tape(files[int(z + 92)]);
    if (!set || !groups.test(set.name)) return [];
    // A note rings on until the next one begins on the tape.
    const to = files.length > 1 ? int(z + 16) : Math.max(int(z + 16), starts.find((s) => s > from) ?? t.frames);
    return [{ tape: t, root: d[z + 1], low: d[z + 6], high: d[z + 7], soft: Math.max(d[z + 9], set.soft), hard: Math.min(d[z + 10], set.hard), from, to, group: set.name }];
  });
}
/** The strings have one file for each note, and the note is in the name of the file. */
function strings(): Zone[] {
  const folder = BOXES.map((b) => join(b, "Sampler Files/String Ensemble")).find(existsSync);
  if (!folder) throw new Error("There are no strings on this Mac. They come with GarageBand.");
  const roots = readdirSync(folder).flatMap((f) => {
    const m = /^\d\d([a-z])\d([a-z])([A-G]#?)(\d)/.exec(f);
    return m && m[1] !== "m" ? [{ f, root: 12 + 12 * Number(m[4]) + ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].indexOf(m[3]), soft: m[1] === "n" }] : [];
  });
  return roots.map(({ f, root, soft }) => { const t = tape(join(folder, f)); return { tape: t, root, low: 0, high: 127, soft: soft ? 0 : 64, hard: soft ? 63 : 127, from: 0, to: t.frames, group: "strings" }; });
}

const KIT = "03 Drums & Percussion/04 Drum Kit Designer", players = {
  piano: () => notesOf("01 Acoustic Pianos/Steinway Piano 2.exs", /^\d\.\d/), guitar: () => notesOf("08 Guitars/Acoustic Guitar.exs", /^GB_Main/), damped: () => notesOf("08 Guitars/Acoustic Guitar.exs", /^Mute_GB/), strings,
  kick: () => notesOf(`${KIT}/Drum Kit Designer/Stereo/SoCal Kit.exs`, /Bd1/), hat: () => notesOf(`${KIT}/Drum Kit Designer/Stereo/SoCal Kit.exs`, /HH:o1/), crash: () => notesOf(`${KIT}/Drum Kit Designer/Stereo/SoCal Kit.exs`, /CrL:all/),
  clap: () => notesOf(`${KIT}/Drum Kit Designer Claps/Stereo/AP v1 Claps.exs`, /tight/), shaker: () => notesOf(`${KIT}/Drum Kit Designer Shaker/Stereo/AP v1 Shaker.exs`, /:(forward|backward) tempo100/),
};
export type Player = keyof typeof players;
const DRUMS: Player[] = ["kick", "hat", "crash", "clap", "shaker"];
/** They were not recorded on the same day. This much brings them together, in half tones. */
const TUNE: Partial<Record<Player, number>> = { piano: -0.1, strings: 0.045, damped: 0.06, guitar: 0.02 };
const known = new Map<Player, Zone[]>();

/** How one note is played. `loud` is from 0 to 1, `side` from -1 (left) to 1, `long` is in seconds. */
export type Note = { at: number; key: number; long: number; loud: number; side?: number; attack?: number; release?: number };

const TARGET = -22;
/** Plays a note of a recorded instrument. All of them are equally loud when `loud` is the same. */
export function play(to: Ears, who: Player, { at, key, long, loud, side = 0, attack = 0.002, release = 0.22 }: Note) {
  if (!known.has(who)) known.set(who, players[who]());
  const hard = clamp(Math.round(loud * 127), 1, 127), drum = DRUMS.includes(who);
  const fits = known.get(who)!.filter((z) => hard >= z.soft && hard <= z.hard && (!drum || z.low === key));
  const z = fits.reduce((a, b) => (Math.abs(b.root - key) + (b.low <= key && key <= b.high ? 0 : 20) < Math.abs(a.root - key) + (a.low <= key && key <= a.high ? 0 : 20) ? b : a));
  const clip = (z.clip ??= cut(z.tape, z.from, Math.min(z.to, z.from + z.tape.rate * 9)));
  if (z.level === undefined) {
    // Drums are short, so their highest point counts. For everything else it is how loud it sounds.
    const part = { l: clip.l.slice(0, clip.rate * 1.2), r: clip.r.slice(0, clip.rate * 1.2) };
    z.level = drum ? 0.5 / part.l.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(part.r[i])), 1e-6) : 10 ** ((TARGET - loudness(part).most) / 20);
  }
  const step = (2 ** ((drum ? 0 : key - z.root + (TUNE[who] ?? 0)) / 12) * clip.rate) / RATE, turn = ((clamp(side, -1, 1) + 1) * Math.PI) / 4, gain = z.level * loud ** 1.4 * 1.414, [gl, gr] = [Math.cos(turn) * gain, Math.sin(turn) * gain];
  const from = Math.round(at * RATE), count = Math.round((long + release) * RATE), a = Math.max(1, attack * RATE), off = long * RATE, rel = Math.max(1, release * RATE), last = clip.l.length - 3;
  for (let i = Math.max(0, -from); i < count && from + i < to.l.length; i++) {
    const p = i * step, k = Math.floor(p) + 1, f = p - Math.floor(p);
    if (k + 2 > last) break;
    const env = Math.min(1, i / a) * (i > off ? Math.max(0, 1 - (i - off) / rel) ** 2 : 1) * Math.min(1, (last - k) / 2400);
    for (const [x, out, g] of [[clip.l, to.l, gl], [clip.r, to.r, gr]] as const) {
      const [y0, y1, y2, y3] = [x[k - 1], x[k], x[k + 1], x[k + 2]], c = (y2 - y0) / 2, b = y0 - 2.5 * y1 + 2 * y2 - y3 / 2, d = (y3 - y0) / 2 + 1.5 * (y1 - y2);
      out[from + i] += (((d * f + b) * f + c) * f + y1) * env * g;
    }
  }
}
/** Puts a whole recording somewhere, or a piece of it. */
export function put(to: Ears, clip: Clip, { at, loud, side = 0, from = 0, long = Infinity, pitch = 1, fade = 0.04 }: { at: number; loud: number; side?: number; from?: number; long?: number; pitch?: number; fade?: number }) {
  const n = Math.floor(Math.min(long * RATE, (clip.l.length - from * RATE - 2) / pitch)), start = Math.round(at * RATE), [gl, gr] = [loud * Math.min(1, 1 - side), loud * Math.min(1, 1 + side)];
  for (let i = Math.max(0, -start); i < n && start + i < to.l.length; i++) {
    const p = from * RATE + i * pitch, k = Math.floor(p), f = p - k, env = Math.min(1, i / 96, (n - i) / (fade * RATE));
    to.l[start + i] += mix(clip.l[k], clip.l[k + 1], f) * env * gl;
    to.r[start + i] += mix(clip.r[k], clip.r[k + 1], f) * env * gr;
  }
}

// ── Made from numbers ──
const hertz = (key: number) => 440 * 2 ** ((key - 69) / 12);
/** Writes a sound that is worked out moment by moment. `s` is the time since it began. */
function make(to: Ears, at: number, seconds: number, side: number, wave: (s: number, i: number) => number) {
  const from = Math.round(at * RATE), n = Math.round(seconds * RATE), turn = ((clamp(side, -1, 1) + 1) * Math.PI) / 4, [gl, gr] = [Math.cos(turn) * 1.414, Math.sin(turn) * 1.414];
  for (let i = 0; i < n; i++) {
    const v = wave(i / RATE, i), p = from + i;
    if (p >= 0 && p < to.l.length) { to.l[p] += v * gl; to.r[p] += v * gr; }
  }
}
const { sin, exp, PI } = Math, round = (hz: number, s: number) => sin(2 * PI * hz * s);

/** Round and low, with enough above it for the small loudspeaker of a laptop. */
export function bass(to: Ears, { at, key, long, loud, release = 0.09 }: Note) {
  const hz = hertz(key);
  make(to, at, long + release, 0, (s) => {
    const env = Math.min(1, s / 0.008) * mix(0.62, 1, exp(-s * 5)) * (s > long ? Math.max(0, 1 - (s - long) / release) : 1);
    return Math.tanh((round(hz, s) + 0.42 * round(2 * hz, s) * exp(-s * 2.2) + 0.2 * round(3 * hz, s) * exp(-s * 5)) * 1.1) * env * loud * 0.3;
  });
}
/** A bell that is not too bright. */
export function bell(to: Ears, { at, key, loud, side = 0, long = 1.6 }: Note) {
  const hz = hertz(key);
  make(to, at, long + 0.1, side, (s) => Math.min(1, s / 0.002) * Math.min(1, (long + 0.1 - s) / 0.1) * loud * 0.16 * (round(hz, s) * exp((-s * 3.2) / long) + 0.34 * round(hz * 2.002, s) * exp(-s * 5.5) + 0.16 * round(hz * 3.01, s) * exp(-s * 9) + 0.1 * round(hz * 5.02, s) * exp(-s * 24)));
}
/** A wooden bar that is hit with a soft stick. */
export function mallet(to: Ears, { at, key, loud, side = 0 }: Note) {
  const hz = hertz(key), die = 2.6 + hz / 190;
  make(to, at, 1.1, side, (s) => Math.min(1, s / 0.0015) * loud * 0.24 * (round(hz, s) * exp(-s * die * 2) + 0.24 * round(hz * 3.93, s) * exp(-s * 26) + 0.07 * round(hz * 9.2, s) * exp(-s * 70)) * Math.min(1, (1.1 - s) / 0.05));
}

/** Noise that is always the same, so that the film sounds the same each time it is made. */
const noise = Float32Array.from({ length: 1 << 18 }, (_, i) => chance(i * 0.731 + 3) * 2 - 1);
/** Noise around one pitch. The pitch can move while it sounds. */
function wind(seed: number, narrow: number) {
  let [low, band] = [0, 0];
  return (i: number, hz: number) => {
    const f = 2 * sin((PI * Math.min(hz, 9000)) / RATE), high = noise[(i + seed * 7919) & 0x3ffff] - low - narrow * band;
    band += f * high;
    low += f * band;
    return band;
  };
}

/** Something flies past. */
export function whoosh(to: Ears, at: number, seconds: number, loud: number, { low = 260, high = 1900, from = -0.7, until = 0.7, peak = 0.6, seed = 1 } = {}) {
  const [a, b] = [wind(seed, 0.9), wind(seed + 5, 0.9)], start = Math.round(at * RATE), n = Math.round(seconds * RATE);
  for (let i = 0; i < n; i++) {
    const k = i / n, up = k < peak ? k / peak : (1 - k) / (1 - peak), env = loud * 0.5 * up ** (k < peak ? 2.4 : 1.7), hz = low * (high / low) ** up, side = mix(from, until, k), p = start + i;
    const [x, y] = [a(i, hz), b(i, hz * 1.07)];
    if (p >= 0 && p < to.l.length) { to.l[p] += (x * 0.8 + y * 0.2) * env * Math.min(1, 1 - side); to.r[p] += (y * 0.8 + x * 0.2) * env * Math.min(1, 1 + side); }
  }
}
/** A low hit that fills the room. */
export function boom(to: Ears, at: number, loud: number, { hz = 58, long = 1.1 } = {}) {
  const w = wind(11, 1.1);
  make(to, at, long * 1.6, 0, (s, i) => loud * Math.min(1, s / 0.003) * Math.min(1, (long * 1.6 - s) / 0.2) * (0.62 * sin(2 * PI * (hz * s + (hz * 0.9 * (1 - exp(-s * 26))) / 26)) * exp((-s * 3.4) / long) + 0.3 * sin(2 * PI * 2.02 * hz * s) * exp(-s * 9) + 0.5 * w(i, 420) * exp(-s * 20)));
}
/** Something lands on a table. */
export function thud(to: Ears, at: number, loud: number, { hz = 120, side = 0, hard = 0.5 } = {}) {
  const w = wind(Math.round(at * 100) % 90, 1);
  make(to, at, 0.34, side, (s, i) => loud * Math.min(1, s / 0.0012) * (0.5 * sin(2 * PI * (hz * s + (hz * 0.8 * (1 - exp(-s * 60))) / 60)) * exp(-s * 20) + hard * 0.6 * w(i, 900) * exp(-s * 55)));
}
/** The button of a mouse: down, and up again. */
export function click(to: Ears, at: number, loud: number, side = 0) {
  for (const [late, k, hz] of [[0, 1, 2300], [0.075, 0.5, 3100]]) {
    const w = wind(Math.round((at + late) * 1000) % 90, 0.5);
    make(to, at + late, 0.05, side, (s, i) => loud * k * Math.min(1, s / 0.0004) * (0.55 * w(i, hz) * exp(-s * 260) + 0.24 * round(420, s) * exp(-s * 150)));
  }
}
/** A bubble. */
export function pop(to: Ears, at: number, loud: number, key = 72, side = 0) {
  const hz = hertz(key);
  make(to, at, 0.16, side, (s) => loud * 0.34 * Math.min(1, s / 0.002) * sin(2 * PI * (hz * 0.55 * s + hz * 0.5 * (s + (exp(-s * 46) - 1) / 46))) * exp(-s * 27));
}
export function tick(to: Ears, at: number, loud: number, hz = 2400, side = 0) {
  make(to, at, 0.03, side, (s) => loud * 0.2 * Math.min(1, s / 0.0004) * (round(hz, s) + 0.5 * round(hz * 1.51, s)) * exp(-s * 190));
}
export function beep(to: Ears, at: number, loud: number, hz = 1560, seconds = 0.085, side = 0) {
  make(to, at, seconds, side, (s) => loud * 0.14 * Math.min(1, s / 0.004, (seconds - s) / 0.012) * (round(hz, s) + 0.18 * round(2 * hz, s)));
}
/** A mustard seed falls on paper. */
export function seed(to: Ears, at: number, loud: number, side: number, n: number) {
  const hz = 2300 + 3600 * chance(n + 0.3), w = wind(n % 90, 0.35);
  make(to, at, 0.035, side, (s, i) => loud * 0.3 * Math.min(1, s / 0.0003) * (w(i, hz) * exp(-s * 330) + 0.34 * round(310 + 240 * chance(n + 0.7), s) * exp(-s * 190)));
}
/** Paper or tape: a noise with many small cracks in it. `tear` is rough, and a pen is soft. */
export function rustle(to: Ears, at: number, seconds: number, loud: number, { low = 1800, high = 4200, rough = 60, side = 0, seed: n = 3 } = {}) {
  const w = wind(n, 0.7);
  make(to, at, seconds, side, (s, i) => {
    const k = s / seconds, grain = chance(Math.floor(s * rough) + n * 31), next = chance(Math.floor(s * rough) + 1 + n * 31), part = (s * rough) % 1;
    return loud * 0.4 * w(i, mix(low, high, k)) * (0.25 + 0.75 * mix(grain, next, part) ** 2) * Math.min(1, s / 0.02, (seconds - s) / 0.05);
  });
}
/** A belt with rollers, while it moves. */
export function rollers(to: Ears, at: number, seconds: number, loud: number) {
  const w = wind(17, 1.2);
  make(to, at, seconds, 0, (s, i) => loud * 0.2 * Math.min(1, s / 0.5, (seconds - s) / 0.7) * (0.5 * round(49, s) + 0.3 * round(98.4, s) + 0.14 * round(147.5, s) + 1.1 * w(i, 260 + 50 * sin(s * 2.1)) * (0.75 + 0.25 * sin(2 * PI * 7.3 * s))));
}
/** Air that gets louder and louder, and stops at once. */
export function swell(to: Ears, at: number, seconds: number, loud: number) {
  const [a, b] = [wind(23, 0.9), wind(29, 0.9)], start = Math.round(at * RATE), n = Math.round(seconds * RATE);
  for (let i = 0; i < n; i++) {
    const k = i / n, env = loud * 0.32 * k ** 3.2 * Math.min(1, (n - i) / 900), hz = mix(900, 5200, k), p = start + i;
    if (p >= 0 && p < to.l.length) { to.l[p] += a(i, hz) * env; to.r[p] += b(i, hz * 1.05) * env; }
  }
}
