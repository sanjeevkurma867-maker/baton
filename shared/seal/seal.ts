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
import { clamp, findFrame, Lens, project, viewOf, type Corners, type Frame, type Gray, type Pt } from "./find.ts";
import { alike, average, CELLS, coverOf, darkAt, drift, EDGE, flatten, GRID, INSET, readAll, SAMPLE, SCALE, seedsIn, SIDE, SPOTS, turnBack, type Flat, type Reading } from "./flat.ts";
import { ENOUGH_TO_KEEP, Heights, Lines, MM, type Height } from "./measure.ts";
import { agreement, BITS, repair, SUMS, sumsOf } from "./repair.ts";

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
  | { step: "look" } // the square is not all in the picture, or not sharp
  | { step: "tilt"; done: number } // how far along, from 0 to 1
  | { step: "stop"; why: "moved" | "few" | "flat" }
  | { step: "done"; sealed: Sealed; mm: number };

/** In millimetres on the label. In a picture that is more blurred than this, seeds seem to be missing. The
 *  packer's phone has to see the smallest ones too. */
export const BLURRED = { packing: 0.36, checking: 0.6 };

const PICTURES = 8;
const MOST = 14; // pictures kept, because each one takes memory
/** In millimetres. A photo measures less in any light, and real seeds measure more. */
const FLAT = 0.3;
/** The clearest pairs come first in a mark. If one of these looks different, a seed has moved. */
const SURE = 160;

/** Learns a new seal while the packer moves the phone slowly over it. */
export class Maker {
  private pictures: { img: Gray; frame: Frame; turn: number }[] = [];
  private first: { reading: Reading; seeds: Float32Array } | null = null;
  private lens = new Lens();
  private heights = new Heights(this.lens);
  private strange = 0; // pictures in which no seed is where the first one shows it
  private blurry = false; // although the pattern as a whole was the same
  private again = 0;
  private poor = 0;
  private random: () => number;
  constructor(random: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) { this.random = random; }

  add(img: Gray, found = findFrame(img)): Making {
    if (!found || found.blur > BLURRED.packing) return { step: "look" };
    this.lens.add(found, img);
    const flat = flatten(img, found, 0);
    if (!this.first || this.strange > this.heights.count + 2) {
      // Grains that are too small to be seen one by one are too small to stand up as well.
      if (this.first && ++this.again > 3) return { step: "stop", why: this.blurry ? "flat" : "moved" };
      [this.pictures, this.heights, this.strange] = [[], new Heights(this.lens), 0];
      this.first = { reading: readAll(flat), seeds: seedsIn(flat, 0) };
      this.pictures.push({ img, frame: found, turn: 0 });
      return { step: "tilt", done: 0 };
    }
    const fits = [0, 1, 2, 3].map((turn) => alike(readAll(flat, turn), this.first!.reading));
    const turn = fits.indexOf(Math.max(...fits));
    const { move, fit } = drift(seedsIn(flat, turn), this.first.seeds);
    if (fit < 0.5) {
      this.strange++;
      this.blurry = fits[turn] > 0.6;
      return { step: "tilt", done: this.done };
    }
    this.heights.add(found, img, turn, move);
    this.pictures.push({ img, frame: found, turn });
    if (this.pictures.length > MOST) this.pictures.shift();
    const height = this.heights.value;
    if (!height || this.pictures.length < PICTURES) return { step: "tilt", done: this.done };
    if (height.mm + 2 * height.off < FLAT) return { step: "stop", why: "flat" };
    return height.off < 0.1 && height.mm - 2 * height.off > FLAT ? this.finish(height.mm) : { step: "tilt", done: this.done };
  }

  private get done() {
    const off = this.heights.value?.off ?? 1;
    return Math.min(0.95, Math.min(this.pictures.length / PICTURES, 0.1 / off));
  }

  private finish(mm: number): Making {
    const seen = this.pictures.map(({ img, frame, turn }) => {
      const flat = flatten({ ...img, lens: this.lens.of(img) }, frame, mm * MM);
      return { all: readAll(flat, turn), seeds: coverOf(seedsIn(flat, turn)) };
    });
    // Leave out the pictures that agree least with the others. They are blurred, or a reflection hid something.
    const { mean: rough } = average(seen.map((s) => s.all));
    const best = seen.map((s) => ({ ...s, fit: alike(s.all, rough) })).sort((a, b) => b.fit - a.fit).slice(0, PICTURES);
    const { mean, doubt } = average(best.map((s) => s.all));
    const { mean: cover } = average(best.map((s) => s.seeds));
    // The next phone may stand in other light, where the shadows fall somewhere else. So the dark spot of
    // a pair should be a seed and not a shadow, and the bright one should have no seed close by.
    const risk = mean.map((dark, k) => {
      const [x, y] = [k % GRID, (k / GRID) | 0];
      let most = dark;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (x + dx >= 0 && y + dy >= 0 && x + dx < GRID && y + dy < GRID) most = Math.max(most, cover[k + dy * GRID + dx] * (dx * dx + dy * dy < 3 ? 0.35 : 0.15));
      }
      return most;
    });
    // Compare each seed with bare paper close by, so uneven light changes both spots alike.
    const near: { a: number; b: number; clear: number; sure: number }[] = [];
    for (let a = 0; a < CELLS; a++) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const [x, y] = [(a % GRID) + dx, ((a / GRID) | 0) + dy];
      const b = y * GRID + x;
      if (x < 0 || y < 0 || x >= GRID || y >= GRID || !(mean[a] > mean[b])) continue;
      const doubts = doubt[a] + doubt[b];
      near.push({ a, b, clear: mean[a] - mean[b] - doubts, sure: Math.min(mean[a], cover[a] * 0.8) - risk[b] - doubts });
    }
    near.sort((p, q) => q.sure - p.sure);
    const used = new Uint8Array(CELLS);
    const chosen: typeof near = [];
    for (const p of near) if (!used[p.a] && !used[p.b]) {
      used[p.a] = used[p.b] = 1;
      if (chosen.push(p) === BITS) break;
    }
    // A few bad pictures can hide good seeds, so look some more before blaming the seeds.
    const faint = chosen.filter((p) => p.clear < 0.1).length + BITS - chosen.length;
    if (faint > BITS / 16) return ++this.poor > 12 ? { step: "stop", why: "few" } : { step: "tilt", done: 0.95 };
    // The order inside each group is random, so it tells nothing about the seeds.
    for (const [from, to] of [[0, SURE], [SURE, BITS]]) for (let i = to - 1; i > from; i--) {
      const j = from + ((this.random() * (i - from + 1)) | 0);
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
  seen: boolean; // the square is in the picture, and sharp enough
  corners: Corners | null; // where it is, starting with the corner the packer's phone started with
  key: Hex | null; // the pattern is the right one
  changed: number; // spots that do not look the way they did, in parts of a hundred
  jump: number; // how far the printed lines jump where a cut would be, in millimetres
  height: Height | null;
  verdict: "whole" | "flat" | "moved" | "cut" | "other" | null; // null while the phone is still looking
};

const CLIP = 0.35; // a pair never counts for more than this, however dark the seed is
const FAINT = 0.55; // a pair has changed when less than this share of the usual difference is left
const CHANGED = 1.5; // in parts of a hundred. A whole seal stays below it in any light
const JUMP = 0.1; // in millimetres. The lines of a whole label stay below 0.03
const ENOUGH = 8; // pictures before the phone says that all is well
const CERTAIN = 14; // and before it says that something is wrong
const GIVE_UP = 16; // pictures without the right key

/** Checks a seal while its new holder moves the phone slowly over it. `right` knows the seal's address. */
export class Checker {
  private mark: Mark | null;
  private text: Hex;
  private right: (key: Hex) => boolean;
  private bits: Uint8Array | null = null;
  private key: Hex | null = null;
  private sum = new Float32Array(BITS); // what all the pictures say together
  private seen: Float32Array[] = []; // what each of the last ones says
  private looks = 0; // pictures with the square in them
  private first: Float32Array | null = null;
  private strange = 0; // pictures that look nothing like the first
  private lens = new Lens();
  private heights = new Heights(this.lens);
  private lines = new Lines();
  constructor(mark: Hex, right: (key: Hex) => boolean) { this.text = mark; this.mark = read(mark); this.right = right; }

  add(img: Gray, found = findFrame(img)): Checked {
    if (!this.mark || !found || found.blur > BLURRED.checking) return this.state(null);
    this.lens.add(found, img);
    const tall = this.mark.mm * MM;
    const flat = flatten({ ...img, lens: this.lens.of(img) }, found, tall);
    const best = this.lineUp(flat);
    this.looks++;
    if (!best) return this.state(found);
    for (let k = 0; k < BITS; k++) this.sum[k] += best.soft[k];
    if (this.seen.push(best.soft) > ENOUGH_TO_KEEP) this.seen.shift();
    if (!this.key && !this.open(best.soft) && !this.open(this.sum)) return this.state(found);

    this.lines.add(found.edges, best.turn);
    const seeds = seedsIn(flat, best.turn);
    if (!this.first || this.strange > this.heights.count + 2) [this.first, this.heights, this.strange] = [seeds, new Heights(this.lens), 0];
    const { move, fit } = drift(seeds, this.first);
    // Seeds as high as the mark says do not seem to move, because the picture was flattened at that height.
    const lean = turnBack(flat.lean, best.turn);
    if (fit > 0.45) this.heights.add(found, img, best.turn, { x: move.x + tall * lean.x, y: move.y + tall * lean.y });
    else this.strange++;
    return this.state(found, best.turn);
  }

  /** Every seed that counts, for drawing over the picture. */
  dots(img: Gray, corners: Corners): Dot[] {
    const { bits, mark } = this;
    if (!bits || !mark) return [];
    const map = project(corners);
    const view = viewOf({ corners }, { ...img, lens: this.lens.of(img) });
    const push = (mark.mm * MM) / (view.far - mark.mm * MM);
    const along = (n: number) => INSET + (n + 0.5) * SCALE * SAMPLE;
    const gone = this.gone;
    return Array.from(bits, (b, k) => {
      const cell = mark.pairs[2 * k + b];
      const [u, v] = [along(cell % GRID), along((cell / GRID) | 0)];
      return { ...map(u + (u - view.x) * push, v + (v - view.y) * push), ok: !gone[k] };
    });
  }

  /** The first pairs in the mark are so clear that a faint one has changed. The others only help with the key.
   *  A reflection hides a seed in some pictures, so what counts is the better half of them. */
  private get gone(): boolean[] {
    const clear = Array.from({ length: SURE }, (_, k) => {
      const all = this.seen.map((soft) => (this.bits![k] ? -soft[k] : soft[k])).filter((c) => c).sort((a, b) => b - a);
      const half = all.slice(0, Math.ceil(all.length / 2));
      return half.reduce((a, b) => a + b, 0) / half.length;
    });
    const known = clear.filter((c) => c === c).sort((a, b) => a - b);
    const least = known[known.length >> 1] * FAINT;
    return Array.from({ length: BITS }, (_, k) => clear[k] < least);
  }

  private state(found: Frame | null, turn = 0): Checked {
    const height = this.heights.value;
    let changed = 0;
    let jump = 0;
    let verdict: Checked["verdict"] = null;
    if (height) {
      if (height.mm - 3 * height.off > FLAT) verdict = "whole";
      else if (height.mm + 3 * height.off < FLAT) verdict = "flat";
    }
    if (this.bits) {
      changed = (100 * this.gone.filter(Boolean).length) / SURE;
      jump = this.lines.jump;
      if (verdict === "whole" && jump > JUMP) verdict = "cut";
      else if (verdict === "whole" && changed > CHANGED) verdict = "moved";
    }
    // A few bad pictures can make a good seal look wrong, so bad news takes longer.
    if (this.seen.length < (verdict === "whole" ? ENOUGH : CERTAIN)) verdict = null;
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
