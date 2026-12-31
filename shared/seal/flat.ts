// The window with the seeds in it, laid flat: as if the camera had looked straight down, in light that
// is the same everywhere. Every number about the seeds comes from here.
import { at, clamp, leanOf, project, sumUp, viewOf, type Frame, type Gray, type Pt } from "./find.ts";

export const GRID = 32; // spots along each side of the window
export const CELLS = GRID * GRID;
export const INSET = 0.12; // where the window starts, inside the printed line
export const SCALE = 6; // samples along each side of a spot
export const EDGE = 9; // samples around the window, to look a little to each side
export const SIDE = GRID * SCALE + 2 * EDGE;
export const SAMPLE = (1 - 2 * INSET) / (GRID * SCALE);

/** The window with the seeds in it, as if the camera had looked straight down at that height. */
export type Flat = { dots: Float32Array; light: Float64Array; glare: Float64Array; paper: Float32Array; lean: Pt };

/** A phone may see the label any way up. Everything is turned back to the way the packer saw it. */
const LAST = GRID - 1;
const spotAt = (turn: number, cell: number): [number, number] => {
  const [i, j] = [cell % GRID, (cell / GRID) | 0];
  return turn === 0 ? [i, j] : turn === 1 ? [LAST - j, i] : turn === 2 ? [LAST - i, LAST - j] : [j, LAST - i];
};
export const SPOTS = [0, 1, 2, 3].map((turn) => Int32Array.from({ length: CELLS }, (_, cell) => {
  const [x, y] = spotAt(turn, cell);
  return (EDGE + y * SCALE) * (SIDE + 1) + EDGE + x * SCALE;
}));
export const turnBack = ({ x, y }: Pt, turn: number): Pt => (turn === 0 ? { x, y } : turn === 1 ? { x: y, y: -x } : turn === 2 ? { x: -x, y: -y } : { x: -y, y: x });

export function flatten(img: Gray, frame: Frame, tall: number): Flat {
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
  const [n0, n1, n2, n3] = inwards;
  // Something `tall` above the paper hides a point a little further from the camera.
  const push = tall / (view.far - tall);
  const light = new Float32Array(SIDE * SIDE);
  const glare = new Uint8Array(SIDE * SIDE);
  let white = 0;
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    let u = INSET + (i - EDGE + 0.5) * SAMPLE;
    let v = INSET + (j - EDGE + 0.5) * SAMPLE;
    u += (u - view.x) * push;
    v += (v - view.y) * push;
    const p = map(u, v);
    const bu = 4 * u * (1 - u) - 2 / 3;
    const bv = 4 * v * (1 - v) - 2 / 3;
    const b0 = bend[0] * bu * (1 - v);
    const b1 = bend[1] * bv * u;
    const b2 = bend[2] * bu * v;
    const b3 = bend[3] * bv * (1 - u);
    const value = at(img, p.x + n0.x * b0 + n1.x * b1 + n2.x * b2 + n3.x * b3, p.y + n0.y * b0 + n1.y * b1 + n2.y * b2 + n3.y * b3);
    light[j * SIDE + i] = value;
    if (value > WHITE) { glare[j * SIDE + i] = 1; white++; }
  }
  // A camera aimed at a dark box makes a white label glow. That is not a reflection, and hides nothing.
  if (white > SIDE * SIDE * 0.3) glare.fill(0);
  return {
    dots: light, light: sumUp(light, SIDE, SIDE), glare: sumUp(glare, SIDE, SIDE), paper: paperIn(light),
    lean: leanOf(view),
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
export function darkAt({ light, glare, paper }: Flat, a: number): number {
  const w = SIDE + 1;
  const b = a + SCALE;
  const c = a + SCALE * w;
  const d = c + SCALE;
  if (glare[d] - glare[b] - glare[c] + glare[a] > SCALE * SCALE * 0.3) return NaN;
  const mean = (light[d] - light[b] - light[c] + light[a]) / (SCALE * SCALE);
  const x = (a % w) + SCALE / 2;
  const y = ((a / w) | 0) + SCALE / 2;
  return clamp(1 - mean / Math.max(8, paper[((y / BLOCK) | 0) * BLOCKS + ((x / BLOCK) | 0)]), 0, 1);
}

export type Reading = Float32Array;
export function readAll(flat: Flat, turn = 0, dx = 0, dy = 0): Reading {
  const [spots, shift] = [SPOTS[turn], dy * (SIDE + 1) + dx];
  const out = new Float32Array(CELLS);
  for (let k = 0; k < CELLS; k++) out[k] = darkAt(flat, spots[k] + shift);
  return out;
}

/** How alike two readings are, from -1 to 1. */
export function alike(a: Reading, b: Reading): number {
  let [n, sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < CELLS; k++) {
    const p = a[k];
    const q = b[k];
    if (p !== p || q !== q) continue;
    n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
  }
  return (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb) || 1);
}

/** What several pictures say together, and how much they disagree. */
export function average(seen: Reading[]): { mean: Reading; doubt: Reading } {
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

/** Only the darkest parts, which are the seeds themselves. A shadow is never as dark. It lies on the paper
 *  and stays there when the camera leans over, so it would make the seeds look flat. */
export function seedsIn({ dots, paper }: Flat, turn: number): Float32Array {
  const out = new Float32Array(SIDE * SIDE);
  const often = new Uint32Array(256);
  const end = SIDE - 1;
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const i = turn === 0 ? x : turn === 1 ? end - y : turn === 2 ? end - x : y;
    const j = turn === 0 ? y : turn === 1 ? x : turn === 2 ? end - y : end - x;
    const dark = clamp(1 - dots[j * SIDE + i] / Math.max(8, paper[((j / BLOCK) | 0) * BLOCKS + ((i / BLOCK) | 0)]), 0, 1);
    out[y * SIDE + x] = dark;
    often[(dark * 255) | 0]++;
  }
  // Phones show dark things more or less dark, so the darkest dots of each picture set the scale.
  let top = 255;
  for (let left = SIDE * SIDE * 0.04 - often[top]; left > 0; left -= often[top]) top--;
  for (let k = 0; k < out.length; k++) {
    const t = clamp(((out[k] * 255) / top - 0.75) * 5, 0, 1);
    out[k] = t * t * (3 - 2 * t);
  }
  return out;
}

/** How much of every spot is covered by seeds. */
export function coverOf(seeds: Float32Array): Reading {
  const sum = sumUp(seeds, SIDE, SIDE);
  return Float32Array.from(SPOTS[0], (a) => (sum[a + SCALE * (SIDE + 2)] - sum[a + SCALE] - sum[a + SCALE * (SIDE + 1)] + sum[a]) / (SCALE * SCALE));
}

/** How far the seeds moved over the paper since another picture, in sides of the square. */
export function drift(now: Float32Array, before: Float32Array): { move: Pt; fit: number } {
  const seen = new Map<number, number>();
  const n = (SIDE - 2 * EDGE) ** 2;
  let [sb, sbb] = [0, 0];
  for (let j = EDGE; j < SIDE - EDGE; j++) for (let i = EDGE; i < SIDE - EDGE; i++) {
    const q = before[j * SIDE + i];
    sb += q; sbb += q * q;
  }
  const compare = (x: number, y: number) => {
    let [sa, saa, sab] = [0, 0, 0];
    for (let j = EDGE; j < SIDE - EDGE; j++) {
      const row = j * SIDE;
      const moved = (j + y) * SIDE + x;
      for (let i = EDGE; i < SIDE - EDGE; i++) {
        const p = now[moved + i];
        sa += p; saa += p * p; sab += p * before[row + i];
      }
    }
    return (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb) || 1);
  };
  const fit = (x: number, y: number) => {
    const id = (y + 20) * 41 + x + 20;
    let s = seen.get(id);
    if (s === undefined) seen.set(id, (s = Math.abs(x) > EDGE || Math.abs(y) > EDGE ? -1 : compare(x, y)));
    return s;
  };
  let [x, y] = [0, 0];
  for (const step of [3, 1]) for (let moved = true; moved; ) {
    moved = false;
    for (const [i, j] of [[step, 0], [-step, 0], [0, step], [0, -step]]) if (fit(x + i, y + j) > fit(x, y)) { [x, y, moved] = [x + i, y + j, true]; break; }
  }
  const top = (l: number, m: number, r: number) => (l + r < 2 * m ? clamp((l - r) / (2 * (l + r - 2 * m)), -0.5, 0.5) : 0);
  const m = fit(x, y);
  return { move: { x: (x + top(fit(x - 1, y), m, fit(x + 1, y))) * SAMPLE, y: (y + top(fit(x, y - 1), m, fit(x, y + 1))) * SAMPLE }, fit: m };
}
