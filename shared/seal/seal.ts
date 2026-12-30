// A seal made of mustard seeds. Someone scatters a pinch of them inside a printed black square, right
// where the box opens, and puts clear tape over them. Nobody can scatter them the same way twice, and
// opening the box moves them for good.
//
// The phone turns the pattern into a key, so the seal can sign as a chip would. A camera never sees
// quite the same picture twice, so the packer's phone also writes a "mark". The mark says which spots
// to compare and helps to repair wrong answers. It does not say which spot of a pair is the darker
// one, so it takes a look at the seal to make the key. This is called a fuzzy extractor.
//
// Anybody who has seen a seal can make its key again, so the key alone does not prove that a seal is
// whole. The phone of the person who takes the box proves that to its owner: seeds stand up from the
// paper, so they shift when the phone tilts. A photo of the seal lies flat and does not.
import { concatHex, hexToBytes, keccak256, stringToHex, toHex, type Hex } from "viem";
import { at, clamp, findFrame, LABEL, POINTS, project, sumUp, viewOf, type Corners, type Frame, type Gray, type Pt } from "./find.ts";
import { agreement, BITS, repair, SUMS, sumsOf } from "./repair.ts";

const GRID = 32; // spots along each side of the window
const CELLS = GRID * GRID;
const INSET = 0.12; // where the window starts, inside the printed line
const SCALE = 6; // samples along each side of a spot
const EDGE = 9; // samples around the window, to look a little to each side
const SIDE = GRID * SCALE + 2 * EDGE;
const SAMPLE = (1 - 2 * INSET) / (GRID * SCALE);
const MM = 1 / LABEL.side;

// ───────────────────────────── Looking at the window ─────────────────────────────

/** The window with the seeds in it, as if the camera had looked straight down at that height. */
type Flat = { light: Float64Array; glare: Float64Array; paper: Float32Array; lean: Pt };

/** A phone may see the label any way up. Everything is turned back to the way the packer saw it. */
const LAST = GRID - 1;
const spotAt = (turn: number, cell: number): [number, number] => {
  const [i, j] = [cell % GRID, (cell / GRID) | 0];
  return turn === 0 ? [i, j] : turn === 1 ? [LAST - j, i] : turn === 2 ? [LAST - i, LAST - j] : [j, LAST - i];
};
const SPOTS = [0, 1, 2, 3].map((turn) => Int32Array.from({ length: CELLS }, (_, cell) => {
  const [x, y] = spotAt(turn, cell);
  return (EDGE + y * SCALE) * (SIDE + 1) + EDGE + x * SCALE;
}));
const turnBack = ({ x, y }: Pt, turn: number): Pt => (turn === 0 ? { x, y } : turn === 1 ? { x: y, y: -x } : turn === 2 ? { x: -x, y: -y } : { x: -y, y: x });

function flatten(img: Gray, frame: Frame, tall: number): Flat {
  const { corners, bend } = frame;
  const map = project(corners);
  const view = viewOf(frame, img);
  const mid = map(0.5, 0.5);
  const inwards = corners.map((p, i) => {
    const q = corners[(i + 1) % 4];
    const n = { x: -(q.y - p.y), y: q.x - p.x };
    const long = Math.hypot(n.x, n.y) * ((mid.x - p.x) * n.x + (mid.y - p.y) * n.y > 0 ? 1 : -1);
    return { x: n.x / long, y: n.y / long };
  });
  // Something `tall` above the paper hides a point a little further from the camera.
  const push = tall / (view.far - tall);
  const light = new Float32Array(SIDE * SIDE);
  const glare = new Uint8Array(SIDE * SIDE);
  let white = 0;
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    let [u, v] = [INSET + (i - EDGE + 0.5) * SAMPLE, INSET + (j - EDGE + 0.5) * SAMPLE];
    u += (u - view.x) * push;
    v += (v - view.y) * push;
    const p = map(u, v);
    const [bu, bv] = [4 * u * (1 - u) - 2 / 3, 4 * v * (1 - v) - 2 / 3];
    const by = [bend[0] * bu * (1 - v), bend[1] * bv * u, bend[2] * bu * v, bend[3] * bv * (1 - u)];
    for (let k = 0; k < 4; k++) { p.x += inwards[k].x * by[k]; p.y += inwards[k].y * by[k]; }
    const value = at(img, p.x, p.y);
    light[j * SIDE + i] = value;
    if (value > WHITE) { glare[j * SIDE + i] = 1; white++; }
  }
  // A camera aimed at a dark box makes a white label glow. That is not a reflection, and hides nothing.
  if (white > SIDE * SIDE * 0.3) glare.fill(0);
  return {
    light: sumUp(light, SIDE, SIDE), glare: sumUp(glare, SIDE, SIDE), paper: paperIn(light),
    lean: { x: (0.5 - view.x) / view.far, y: (0.5 - view.y) / view.far },
  };
}

const WHITE = 250;
const BLOCK = 6;
const BLOCKS = SIDE / BLOCK;
const REACH = 4;

/** How bright the bare paper is everywhere. Spreading the bright parts and then shrinking them again
 *  covers the seeds, and keeps the edge of a shadow where it is. */
function paperIn(light: Float32Array): Float32Array {
  let map = new Float32Array(BLOCKS * BLOCKS);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) map[((y / BLOCK) | 0) * BLOCKS + ((x / BLOCK) | 0)] += light[y * SIDE + x] / (BLOCK * BLOCK);
  // Finding the lowest is finding the highest of the negative, so one loop does both.
  for (const sign of [1, -1]) {
    for (const step of [1, BLOCKS]) {
      const out = new Float32Array(map.length);
      for (let y = 0; y < BLOCKS; y++) for (let x = 0; x < BLOCKS; x++) {
        const [here, along] = [y * BLOCKS + x, step === 1 ? x : y];
        let v = -Infinity;
        for (let k = Math.max(-REACH, -along); k <= Math.min(REACH, BLOCKS - 1 - along); k++) v = Math.max(v, sign * map[here + k * step]);
        out[here] = sign * v;
      }
      map = out;
    }
  }
  return map;
}

/** How dark a spot is next to the paper: 0 for bare paper, towards 1 for black. NaN under a reflection. */
function darkAt({ light, glare, paper }: Flat, a: number): number {
  const w = SIDE + 1;
  const [b, c, d] = [a + SCALE, a + SCALE * w, a + SCALE * w + SCALE];
  if (glare[d] - glare[b] - glare[c] + glare[a] > SCALE * SCALE * 0.3) return NaN;
  const mean = (light[d] - light[b] - light[c] + light[a]) / (SCALE * SCALE);
  const [x, y] = [(a % w) + SCALE / 2, ((a / w) | 0) + SCALE / 2];
  return clamp(1 - mean / Math.max(8, paper[((y / BLOCK) | 0) * BLOCKS + ((x / BLOCK) | 0)]), 0, 1);
}

type Reading = Float32Array;
function readAll(flat: Flat, turn = 0, dx = 0, dy = 0): Reading {
  const [spots, shift] = [SPOTS[turn], dy * (SIDE + 1) + dx];
  const out = new Float32Array(CELLS);
  for (let k = 0; k < CELLS; k++) out[k] = darkAt(flat, spots[k] + shift);
  return out;
}

/** How alike two readings are, from -1 to 1. */
function alike(a: Reading, b: Reading): number {
  let [n, sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < CELLS; k++) {
    const [p, q] = [a[k], b[k]];
    if (p !== p || q !== q) continue;
    n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
  }
  return (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb) || 1);
}

/** What several pictures say together, and how much they disagree. */
function average(seen: Reading[]): { mean: Reading; doubt: Reading } {
  const mean = new Float32Array(CELLS).fill(NaN);
  const doubt = new Float32Array(CELLS);
  for (let k = 0; k < CELLS; k++) {
    const values = seen.map((s) => s[k]).filter((v) => v === v);
    if (values.length < seen.length / 2) continue;
    mean[k] = values.reduce((a, b) => a + b, 0) / values.length;
    doubt[k] = Math.sqrt(values.reduce((a, b) => a + (b - mean[k]) ** 2, 0) / values.length);
  }
  return { mean, doubt };
}

/** How far the seeds moved over the paper since another picture, in sides of the square. */
function drift(flat: Flat, turn: number, before: Reading): { move: Pt; fit: number } {
  const seen = new Map<number, number>();
  const fit = (x: number, y: number) => {
    const id = (y + 20) * 41 + x + 20;
    let s = seen.get(id);
    if (s === undefined) seen.set(id, (s = Math.abs(x) > EDGE || Math.abs(y) > EDGE ? -1 : alike(readAll(flat, turn, x, y), before)));
    return s;
  };
  let [x, y] = [0, 0];
  for (const step of [3, 1]) for (let moved = true; moved; ) {
    moved = false;
    for (const [i, j] of [[step, 0], [-step, 0], [0, step], [0, -step]]) if (fit(x + i, y + j) > fit(x, y)) { [x, y, moved] = [x + i, y + j, true]; break; }
  }
  const top = (l: number, m: number, r: number) => (l + r < 2 * m ? clamp((l - r) / (2 * (l + r - 2 * m)), -0.5, 0.5) : 0);
  const m = fit(x, y);
  const move = { x: (x + top(fit(x - 1, y), m, fit(x + 1, y))) * SAMPLE, y: (y + top(fit(x, y - 1), m, fit(x, y + 1))) * SAMPLE };
  return { move: turnBack(move, turn), fit: m };
}

// ───────────────────────────── How high the seeds stand ─────────────────────────────

export type Height = { mm: number; off: number };

/** Seeds move against the paper as the camera leans over, by their height times the lean. */
class Heights {
  private seen: { lean: Pt; move: Pt }[] = [];
  add(lean: Pt, move: Pt) { this.seen.push({ lean, move }); }
  get count() { return this.seen.length; }

  /** The height in millimetres and how far off it may be. Null until the phone has moved enough. */
  get value(): Height | null {
    const n = this.seen.length;
    if (n < 5) return null;
    const mean = (of: (s: { lean: Pt; move: Pt }) => number) => this.seen.reduce((a, s) => a + of(s), 0) / n;
    const [lx, ly, mx, my] = [mean((s) => s.lean.x), mean((s) => s.lean.y), mean((s) => s.move.x), mean((s) => s.move.y)];
    let [up, down] = [0, 0];
    for (const { lean, move } of this.seen) {
      up += (lean.x - lx) * (move.x - mx) + (lean.y - ly) * (move.y - my);
      down += (lean.x - lx) ** 2 + (lean.y - ly) ** 2;
    }
    if (down < 0.02) return null;
    const tall = up / down;
    let rest = 0;
    for (const { lean, move } of this.seen) rest += (move.x - mx - tall * (lean.x - lx)) ** 2 + (move.y - my - tall * (lean.y - ly)) ** 2;
    // Even a perfect fit is never trusted beyond a twentieth of a millimetre a picture.
    const spread = Math.max(Math.sqrt(rest / (2 * n - 3)), 0.05 * MM);
    return { mm: tall / MM, off: spread / Math.sqrt(down) / MM };
  }
}

// ───────────────────────────── A cut through the label ─────────────────────────────

/** The printed lines, averaged over all the pictures. A knife that follows the opening crosses two of
 *  them, and nobody puts the halves back together perfectly. */
class Lines {
  private sum = [0, 1, 2, 3].map(() => new Float64Array(POINTS));
  private n = [0, 1, 2, 3].map(() => new Float64Array(POINTS));
  add(edges: Frame["edges"], turn: number) {
    for (let side = 0; side < 4; side++) edges[(side + turn) % 4].forEach((v, k) => {
      if (v === v) { this.sum[side][k] += v; this.n[side][k]++; }
    });
  }

  /** The biggest jump that two opposite lines share, in millimetres. */
  get jump(): number {
    const jumps = this.sum.map((_, side) => this.jumpIn(side));
    const pair = (a: number, b: number) => {
      const [p, q] = [jumps[a], jumps[b]];
      return Math.abs(p.at - (1 - q.at)) < 0.2 && p.size * q.size > 0 ? Math.min(Math.abs(p.size), Math.abs(q.size)) / MM : 0;
    };
    return Math.max(pair(0, 2), pair(1, 3));
  }

  /** The best fit of a smooth curve with one jump in it. */
  private jumpIn(side: number): { at: number; size: number } {
    const spots: [number, number][] = [];
    for (let k = 0; k < POINTS; k++) if (this.n[side][k]) spots.push([k / (POINTS - 1), this.sum[side][k] / this.n[side][k]]);
    let best = { at: 0.5, size: 0, rest: Infinity };
    for (let cut = 0.18; cut <= 0.82; cut += 0.02) {
      const m = Array.from({ length: 4 }, () => new Float64Array(5));
      let total = 0;
      for (const [t, v] of spots) {
        const row = [1, t, t * t, t > cut ? 1 : 0, v];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) m[i][j] += row[i] * row[j];
        total += v * v;
      }
      const right = m.map((row) => row[4]);
      for (let i = 0; i < 4; i++) {
        const top = m.slice(i).reduce((a, _, k) => (Math.abs(m[i + k][i]) > Math.abs(m[a][i]) ? i + k : a), i);
        [m[i], m[top]] = [m[top], m[i]];
        for (let k = 0; k < 4; k++) if (k !== i) {
          const f = m[k][i] / m[i][i];
          for (let j = i; j < 5; j++) m[k][j] -= f * m[i][j];
        }
      }
      const answer = m.map((row, i) => row[4] / row[i]);
      const rest = total - answer.reduce((n, a, i) => n + a * right[i], 0);
      if (rest < best.rest) best = { at: cut, size: answer[3], rest };
    }
    return best;
  }
}

// ───────────────────────────── The mark and the key ─────────────────────────────

type Mark = { pairs: Uint16Array; sums: Uint8Array; mm: number };
const SIZE = 1 + (BITS * 20 + SUMS) / 8;

function write({ pairs, sums, mm }: Mark): Hex {
  const out = new Uint8Array(SIZE);
  out[0] = Math.round(mm * 100);
  let n = 8;
  const put = (value: number, size: number) => {
    for (let k = size - 1; k >= 0; k--, n++) if ((value >> k) & 1) out[n >> 3] |= 128 >> (n & 7);
  };
  for (const cell of pairs) put(cell, 10);
  for (const bit of sums) put(bit, 1);
  return toHex(out);
}

function read(mark: Hex): Mark | null {
  const raw = /^0x([0-9a-f]{2})*$/.test(mark) ? hexToBytes(mark) : [];
  if (raw.length !== SIZE) return null;
  let n = 8;
  const take = (size: number) => {
    let v = 0;
    for (let k = 0; k < size; k++, n++) v = (v << 1) | ((raw[n >> 3] >> (7 - (n & 7))) & 1);
    return v;
  };
  return { mm: raw[0] / 100, pairs: Uint16Array.from({ length: BITS * 2 }, () => take(10)), sums: Uint8Array.from({ length: SUMS }, () => take(1)) };
}

/** The mark is part of the key, so a changed mark gives a different key. */
function keyFrom(bits: Uint8Array, mark: Hex): Hex {
  const out = new Uint8Array(BITS / 8);
  bits.forEach((b, i) => { if (b) out[i >> 3] |= 128 >> (i & 7); });
  return keccak256(concatHex([stringToHex("Baton seal"), toHex(out), keccak256(mark)]));
}

// ───────────────────────────── Making a seal ─────────────────────────────

export type Sealed = { mark: Hex; key: Hex };
export type Making =
  | { step: "look" } // the square is not all in the picture
  | { step: "tilt"; done: number } // how far along, from 0 to 1
  | { step: "stop"; why: "moved" | "few" | "flat" }
  | { step: "done"; sealed: Sealed; mm: number };

const PICTURES = 8;
const MOST = 14; // pictures kept, because each one takes memory
/** Lower than this, a seal cannot be told from a photo of it. */
export const LOWEST = 0.35;

/** Learns a new seal while the packer moves the phone slowly over it. */
export class Maker {
  private pictures: { img: Gray; frame: Frame; turn: number }[] = [];
  private first: Reading | null = null;
  private heights = new Heights();
  private strange = 0;
  private poor = 0;
  private random: () => number;
  constructor(random: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) { this.random = random; }

  add(img: Gray, found = findFrame(img)): Making {
    if (!found) return { step: "look" };
    if (!this.first) {
      this.first = readAll(flatten(img, found, 0));
      this.pictures.push({ img, frame: found, turn: 0 });
      return { step: "tilt", done: 0 };
    }
    const flat = flatten(img, found, 0);
    const fits = [0, 1, 2, 3].map((turn) => alike(readAll(flat, turn), this.first!));
    const turn = fits.indexOf(Math.max(...fits));
    const { move, fit } = drift(flat, turn, this.first);
    if (fit < 0.6) return ++this.strange > 12 ? { step: "stop", why: "moved" } : { step: "tilt", done: this.done };
    this.heights.add(turnBack(flat.lean, turn), move);
    this.pictures.push({ img, frame: found, turn });
    if (this.pictures.length > MOST) this.pictures.shift();
    const height = this.heights.value;
    if (!height || height.off > 0.1 || this.pictures.length < PICTURES) return { step: "tilt", done: this.done };
    if (height.mm < LOWEST) return { step: "stop", why: "flat" };
    return this.finish(height.mm);
  }

  private get done() {
    const off = this.heights.value?.off ?? 1;
    return Math.min(0.95, Math.min(this.pictures.length / PICTURES, 0.1 / off));
  }

  private finish(mm: number): Making {
    const seen = this.pictures.map(({ img, frame, turn }) => readAll(flatten(img, frame, mm * MM), turn));
    // Leave out the pictures that agree least with the others. They are blurred, or a reflection hid something.
    const { mean: rough } = average(seen);
    const fit = new Map(seen.map((s) => [s, alike(s, rough)]));
    const { mean, doubt } = average(seen.sort((a, b) => fit.get(b)! - fit.get(a)!).slice(0, PICTURES));
    // Compare each seed with bare paper close by, so uneven light changes both spots alike.
    const near: { a: number; b: number; clear: number }[] = [];
    for (let a = 0; a < CELLS; a++) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const [x, y] = [(a % GRID) + dx, ((a / GRID) | 0) + dy];
      const b = y * GRID + x;
      if (x < 0 || y < 0 || x >= GRID || y >= GRID || !(mean[a] > mean[b])) continue;
      near.push({ a, b, clear: mean[a] - mean[b] - doubt[a] - doubt[b] });
    }
    near.sort((p, q) => q.clear - p.clear);
    const used = new Uint8Array(CELLS);
    const chosen: typeof near = [];
    for (const p of near) if (!used[p.a] && !used[p.b]) {
      used[p.a] = used[p.b] = 1;
      if (chosen.push(p) === BITS) break;
    }
    // A few bad pictures can hide good seeds, so look some more before blaming the seeds.
    if (chosen.length < BITS || chosen[BITS - 1].clear < 0.12) return ++this.poor > 12 ? { step: "stop", why: "few" } : { step: "tilt", done: 0.95 };
    for (let i = BITS - 1; i > 0; i--) {
      const j = (this.random() * (i + 1)) | 0;
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    // A coin decides which of the two is written first, so the list does not tell which is darker.
    const bits = Uint8Array.from(chosen, () => (this.random() < 0.5 ? 1 : 0));
    const pairs = Uint16Array.from(chosen.flatMap(({ a, b }, k) => (bits[k] ? [b, a] : [a, b])));
    const mark = write({ pairs, sums: sumsOf(bits), mm: Math.min(2.5, mm) });
    return { step: "done", sealed: { mark, key: keyFrom(bits, mark) }, mm };
  }
}

// ───────────────────────────── Checking a seal ─────────────────────────────

/** Where one seed should be in the picture, and whether it is there. */
export type Dot = Pt & { ok: boolean };
export type Checked = {
  seen: boolean; // the square is in the picture
  corners: Corners | null; // where it is, starting with the corner the packer's phone started with
  key: Hex | null; // the pattern is the right one
  changed: number; // spots that do not look the way they did, in parts of a hundred
  jump: number; // how far the printed lines jump where a cut would be, in millimetres
  height: Height | null;
  verdict: "whole" | "flat" | "moved" | "cut" | "other" | null; // null while the phone is still looking
};

const CLIP = 0.35;
const FAINT = 0.3;
const CHANGED = 3;
const SURE = 9;
const GIVE_UP = 16;
const JUMP = 0.15;

/** Checks a seal while its new holder moves the phone slowly over it. `right` knows the seal's address. */
export class Checker {
  private mark: Mark | null;
  private text: Hex;
  private right: (key: Hex) => boolean;
  private bits: Uint8Array | null = null;
  private key: Hex | null = null;
  private sum = new Float32Array(BITS); // what all the pictures say together
  private times = new Float32Array(BITS); // how often each pair was free of reflections
  private pictures = 0; // pictures that fit
  private looks = 0; // pictures with the square in them
  private first: Reading | null = null;
  private heights = new Heights();
  private lines = new Lines();
  constructor(mark: Hex, right: (key: Hex) => boolean) { this.text = mark; this.mark = read(mark); this.right = right; }

  add(img: Gray, found = findFrame(img)): Checked {
    if (!this.mark || !found) return this.state(null);
    const tall = this.mark.mm * MM;
    const flat = flatten(img, found, tall);
    const best = this.lineUp(flat);
    this.looks++;
    if (!best) return this.state(found);
    for (let k = 0; k < BITS; k++) if (best.soft[k]) { this.sum[k] += best.soft[k]; this.times[k]++; }
    this.pictures++;
    if (!this.key && !this.open(best.soft) && !this.open(this.sum)) return this.state(found);

    this.lines.add(found.edges, best.turn);
    this.first ??= readAll(flat, best.turn);
    const { move, fit } = drift(flat, best.turn, this.first);
    if (fit > 0.55) this.heights.add(turnBack(flat.lean, best.turn), move);
    return this.state(found, best.turn);
  }

  /** Every seed that counts, for drawing over the picture. */
  dots(img: Gray, corners: Corners): Dot[] {
    const { bits, mark } = this;
    if (!bits || !mark) return [];
    const map = project(corners);
    const view = viewOf({ corners }, img);
    const push = (mark.mm * MM) / (view.far - mark.mm * MM);
    const along = (n: number) => INSET + (n + 0.5) * SCALE * SAMPLE;
    const gone = this.gone;
    return Array.from(bits, (b, k) => {
      const cell = mark.pairs[2 * k + b];
      const [u, v] = [along(cell % GRID), along((cell / GRID) | 0)];
      return { ...map(u + (u - view.x) * push, v + (v - view.y) * push), ok: !gone[k] };
    });
  }
  /** The packer's phone chose only pairs with a clear difference, so a faint one has changed. */
  private get gone(): boolean[] {
    const clear = Array.from(this.sum, (s, k) => ((this.bits![k] ? -1 : 1) * s) / this.times[k]);
    const known = clear.filter((c) => c === c).sort((a, b) => a - b);
    const least = known[known.length >> 1] * FAINT;
    return clear.map((c) => c < least);
  }

  private state(found: Frame | null, turn = 0): Checked {
    let height = this.heights.value;
    let changed = 0;
    let jump = 0;
    let verdict: Checked["verdict"] = null;
    if (height && this.mark) {
      height = { mm: height.mm + this.mark.mm, off: height.off };
      const least = this.mark.mm * 0.5;
      if (height.mm - 3 * height.off > least) verdict = "whole";
      else if (height.mm + 3 * height.off < least) verdict = "flat";
    }
    if (this.bits) {
      changed = (100 * this.gone.filter(Boolean).length) / BITS;
      jump = this.lines.jump;
      if (verdict === "whole" && jump > JUMP) verdict = "cut";
      else if (verdict === "whole" && changed > CHANGED) verdict = "moved";
    }
    // One bad picture can make a good seal look wrong, so bad news takes longer.
    if (verdict && verdict !== "whole" && this.pictures < SURE) verdict = null;
    if (!this.key && this.looks >= GIVE_UP) verdict = "other";
    const corners = found && ([0, 1, 2, 3].map((k) => found.corners[(k + turn) % 4]) as Corners);
    return { seen: !!found, corners, key: this.key, changed, jump, height, verdict };
  }

  private open(soft: Float32Array): boolean {
    const bits = repair(soft, this.mark!.sums);
    if (!bits) return false;
    const key = keyFrom(bits, this.text);
    if (!this.right(key)) return false;
    [this.bits, this.key] = [bits, key];
    return true;
  }

  /** The sums in the mark show how well a picture lines up, without knowing the answers. */
  private lineUp(flat: Flat): { turn: number; soft: Float32Array } | null {
    const { pairs, sums } = this.mark!;
    const look = (turn: number, dx: number, dy: number) => {
      const soft = new Float32Array(BITS);
      const [spots, shift] = [SPOTS[turn], dy * (SIDE + 1) + dx];
      for (let k = 0; k < BITS; k++) {
        const d = darkAt(flat, spots[pairs[2 * k]] + shift) - darkAt(flat, spots[pairs[2 * k + 1]] + shift);
        soft[k] = d === d ? clamp(d, -CLIP, CLIP) : 0;
      }
      return { turn, dx, dy, soft, score: agreement(soft, sums) };
    };
    let best = look(0, 0, 0);
    for (let turn = 0; turn < 4; turn++) for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) {
      const next = look(turn, dx, dy);
      if (next.score > best.score) best = next;
    }
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = look(best.turn, clamp(best.dx + i, -EDGE, EDGE), clamp(best.dy + j, -EDGE, EDGE));
      if (next.score > best.score) best = next;
    }
    return best.score > 0.6 ? best : null;
  }
}
