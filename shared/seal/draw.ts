// Draws a seal and photographs it the way a hand-held phone would: tilted, turned, blurred, noisy,
// unevenly lit, with a shadow across it and the tape shining. Grains have a height, so they move
// against the paper when the camera does. This lets the tests see thousands of pictures, and lets the
// website show how the seal works to somebody without any seeds. It does not replace trying real ones.
import { LABEL, type Gray, type Pt } from "./find.ts";
import { dice } from "./repair.ts";

export { dice };
type Dice = () => number;
const between = (r: Dice, a: number, b: number) => a + (b - a) * r();
/** Random errors with a bell shape, drawn from a table because every pixel needs one. */
const BELL = (() => {
  const r = dice(99);
  return Float32Array.from({ length: 1 << 16 }, () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()));
})();
const bell = (r: Dice) => BELL[(r() * 65536) | 0];

const MM = 1 / LABEL.side;
const DOTS = 980;
const FROM = -0.2;
const PER = DOTS / 1.4; // dots for one side of the printed square

/** `size` and `tall` are the radius and the height of the middle, in sides of the square. */
export type Grain = { x: number; y: number; size: number; tall: number; shade: number; shape: number[] };
type Layer = { tall: number; shade: Uint8Array; cover: Uint8Array | null };
export type Label = Layer[];
export type Stuff = "mustard" | "tea" | "powder";

/** Millimetres. Brown mustard seeds are 1.3 to 2 across. Tea here means the small round kind. */
const KINDS = {
  mustard: { grains: 130, radius: [0.65, 1], tall: 1, shade: [24, 62], rough: 0.05 },
  tea: { grains: 260, radius: [0.3, 0.75], tall: 0.8, shade: [20, 58], rough: 0.28 },
  powder: { grains: 2200, radius: [0.06, 0.24], tall: 0.6, shade: [50, 110], rough: 0.2 },
} as const;

/** A pinch of something, thrown by hand: a few clumps and a lot of strays. */
export function scatter(r: Dice, stuff: Stuff, amount = 1): Grain[] {
  const kind = KINDS[stuff];
  const clumps = Array.from({ length: 5 }, () => ({ x: between(r, 0.25, 0.75), y: between(r, 0.25, 0.75), s: between(r, 0.08, 0.25) }));
  const grains: Grain[] = [];
  for (let tries = 0; grains.length < kind.grains * amount && tries < 1e5; tries++) {
    const c = clumps[(r() * 5) | 0];
    const size = between(r, kind.radius[0], kind.radius[1]) * MM;
    const [lo, hi] = [LABEL.ring + size, 1 - LABEL.ring - size];
    const near = r() < 0.4;
    const [x, y] = near ? [c.x + bell(r) * c.s, c.y + bell(r) * c.s] : [between(r, lo, hi), between(r, lo, hi)];
    if (x < lo || x > hi || y < lo || y > hi) continue;
    // Seeds lie next to each other, not inside each other.
    if (stuff !== "powder" && grains.some((g) => Math.hypot(g.x - x, g.y - y) < (g.size + size) * 0.85)) continue;
    grains.push({
      x, y, size, tall: size * kind.tall, shade: between(r, kind.shade[0], kind.shade[1]),
      shape: Array.from({ length: 6 }, () => between(r, -kind.rough, kind.rough)),
    });
  }
  return grains;
}

function paint(layer: { shade: Uint8Array; cover: Uint8Array | null }, g: Grain) {
  const reach = Math.ceil(g.size * PER * 1.7) + 1;
  const [cx, cy] = [(g.x - FROM) * PER, (g.y - FROM) * PER];
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
    const [dx, dy] = [x - cx, y - cy];
    const far = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const edge = g.size * PER * (1 + g.shape[0] * Math.cos(2 * a) + g.shape[1] * Math.sin(2 * a) + g.shape[2] * Math.cos(3 * a) + g.shape[3] * Math.sin(3 * a) + g.shape[4] * Math.cos(5 * a) + g.shape[5] * Math.sin(5 * a));
    const cover = Math.min(1, Math.max(0, edge - far + 0.5));
    if (!cover) continue;
    const i = y * DOTS + x;
    // The tape touches the top of a seed and shines there a little.
    const shine = Math.hypot(dx + edge * 0.2, dy + edge * 0.25) < edge * 0.22 ? 70 : 0;
    layer.shade[i] = layer.cover ? g.shade + shine : layer.shade[i] * (1 - cover) + (g.shade + shine) * cover;
    if (layer.cover) layer.cover[i] = Math.max(layer.cover[i], cover * 255);
  }
}

/** The printed label on a cardboard box, with nothing on it. */
function paper(): Layer {
  const shade = new Uint8Array(DOTS * DOTS).fill(228);
  for (let y = 0; y < DOTS; y++) for (let x = 0; x < DOTS; x++) {
    const [u, v] = [x / PER + FROM, y / PER + FROM];
    const edge = Math.min(u, v, 1 - u, 1 - v);
    if (edge < -0.13) shade[y * DOTS + x] = 142;
    else if (edge >= 0 && edge < LABEL.ring) shade[y * DOTS + x] = 34;
  }
  return { tall: 0, shade, cover: null };
}

/** A real seal. Bigger seeds stand higher. */
export function draw(grains: Grain[]): Label {
  const tall = grains.map((g) => g.tall);
  const [lo, hi] = [Math.min(...tall), Math.max(...tall) + 1e-9];
  const steps = Array.from({ length: 3 }, (_, k): Layer => ({
    tall: lo + ((hi - lo) * (k + 0.5)) / 3, shade: new Uint8Array(DOTS * DOTS), cover: new Uint8Array(DOTS * DOTS),
  }));
  for (const g of grains) paint(steps[Math.min(2, (((g.tall - lo) / (hi - lo)) * 3) | 0)], g);
  return [paper(), ...steps];
}

/** A photo of the seal, printed at the same size. `lifted` puts the printed grains above the paper, in millimetres. */
export function copy(grains: Grain[], lifted = 0): Label {
  if (lifted) {
    const top: Layer = { tall: lifted * MM, shade: new Uint8Array(DOTS * DOTS), cover: new Uint8Array(DOTS * DOTS) };
    for (const g of grains) paint(top, g);
    return [paper(), top];
  }
  const flat = paper();
  for (const g of grains) paint(flat, g);
  return [flat];
}

/** Someone peels the tape and presses it back: exactly this share of the seeds ends up somewhere near. */
export function disturb(r: Dice, grains: Grain[], share: number): Grain[] {
  const order = grains.map((_, k) => ({ k, at: r() })).sort((a, b) => a.at - b.at);
  const moved = new Set(order.slice(0, Math.round(share * grains.length)).map(({ k }) => k));
  return grains.map((g, k) => {
    if (!moved.has(k)) return g;
    const keep = (n: number) => Math.min(1 - LABEL.ring - g.size, Math.max(LABEL.ring + g.size, n));
    return { ...g, x: keep(g.x + bell(r) * 2.5 * MM), y: keep(g.y + bell(r) * 2.5 * MM) };
  });
}

/** Someone cuts the label along the opening and puts the two halves back together, a little off. */
export const cut = (label: Label, along: number, apart: number): Label => label.map((layer) => {
  const [dx, dy] = [Math.round(apart * MM * PER), Math.round(along * MM * PER)];
  const slide = (from: Uint8Array) => {
    const to = Uint8Array.from(from);
    for (let y = 0; y < DOTS; y++) for (let x = DOTS >> 1; x < DOTS; x++) {
      const [sx, sy] = [x - dx, y - dy];
      to[y * DOTS + x] = sx < DOTS >> 1 ? 160 : sy >= 0 && sy < DOTS && sx < DOTS ? from[sy * DOTS + sx] : 142;
    }
    return to;
  };
  return { ...layer, shade: slide(layer.shade), cover: layer.cover && slide(layer.cover) };
});

/** What can happen to a seal on its way. */
export type Trick = "whole" | "photo" | "opened" | "cut" | "other";
export const after = (r: Dice, trick: Trick, seeds: Grain[]): Label =>
  trick === "photo" ? copy(seeds) : trick === "opened" ? draw(disturb(r, seeds, 0.15))
    : trick === "cut" ? cut(draw(seeds), 0.4, 0.05) : draw(trick === "other" ? scatter(r, "mustard") : seeds);

export type Shot = {
  width: number; height: number; lens: number; // how far away the lens is, in widths of the picture
  fill: number; tilt: number; way: number; turn: number; blur: number; shake: number;
  noise: number; slope: number; shadow: boolean; glare: number; light: number; barrel: number; crisp: number;
  sun: number; from: number; long: number; // how dark the shadows of the seeds are, where they point and how far they reach
  all?: boolean; // draw the table around the label as well, for people to look at
  at?: [number, number]; // for a camera that hangs still: how far to the side the label is, for each step away from the lens
  along?: number; // and which way the label was going while the picture was taken
  box?: Box; // draw the box under the label, and the belt under the box
  room?: number; // the same number gives the same light from one picture to the next
  lamp?: [number, number]; // and where on the label the tape shows the lamp
};

/** How somebody holds the phone, from 0 for a careful hand in good light to 1 for a bad picture. */
export function pose(r: Dice, hard: number, more: Partial<Shot> = {}): Shot {
  return {
    width: 1280, height: 720, lens: between(r, 0.74, 0.88), fill: between(r, 0.5 - 0.12 * hard, 0.78), tilt: between(r, 2, 10 + 22 * hard), way: between(r, 0, 360),
    turn: ((r() * 4) | 0) * 90 + between(r, -12 - 33 * hard, 12 + 33 * hard), blur: between(r, 0.6, 1 + 1.6 * hard),
    shake: between(r, 0, 1 + 4 * hard), noise: between(r, 1.5, 3 + 6 * hard), slope: between(r, 0, 0.15 + 0.4 * hard),
    shadow: r() < 0.5 * hard, glare: r() < 0.3 + 0.5 * hard ? between(r, 0.03, 0.07 + 0.13 * hard) : 0,
    light: between(r, 1 - 0.45 * hard, 1.05), barrel: between(r, -0.02, 0.02), crisp: between(r, 0, 0.5),
    sun: between(r, 0, 0.45), from: between(r, 0, 360), long: between(r, 0.6, 1.6), ...more,
  };
}

/** The phone rocks slowly from side to side over the seal, the way the app asks for it. */
export const sweep = (r: Dice, hard: number, frames: number, lean = 22): Shot[] => {
  const way = between(r, 0, 360);
  const base = pose(r, hard);
  const start = between(r, 0, 2 * Math.PI);
  return Array.from({ length: frames }, (_, k) => {
    const s = Math.sin(start + (k * 2 * Math.PI) / 9);
    return pose(r, hard, {
      fill: base.fill * between(r, 0.95, 1.05), turn: base.turn + between(r, -4, 4), light: base.light, slope: base.slope,
      lens: base.lens, sun: base.sun, from: base.from, long: base.long,
      tilt: Math.abs(s) * lean + between(r, 0, 3), way: way + (s < 0 ? 180 : 0) + between(r, -12, 12),
    });
  });
};

/** A camera that hangs still over a belt: its picture, how many it takes in a second, how many millimetres above the
 *  label it hangs, and how long each picture takes, in seconds. */
export type Camera = { width: number; height: number; fps: number; away: number; open: number };
/** The box with the label on it, in millimetres from the middle of the label: half its length and half its width, and
 *  where the box in front of it and the one behind it begin. */
export type Box = { long: number; wide: number; ahead: number; behind: number };
/** How one label lies there: how far it is turned, how far from the camera it is and how far from the middle of the belt. */
export type Lying = { turn: number; away: number; side: number; box?: Box };
/** One label passes the camera. `shot` is the picture when it is `x` millimetres past the middle. The label is complete as
 *  long as `x` is less than `whole` to either side. */
export type Passing = { whole: number; shot: (x: number) => Shot };

/** Hangs the camera up, with its lamp. Both stay as they are, whatever passes at `speed` metres a second. */
export function hang(r: Dice, { width, height, open }: Camera, speed: number, hard = 0.2): (label: Lying) => Passing {
  const base = pose(r, hard, { width, height, tilt: 0, way: 0, along: 0, blur: between(r, 0.7, 1.1), glare: between(r, 0.05, 0.11), room: (r() * 1e9) | 0 });
  const f = base.lens * Math.max(width, height);
  // The lamp hangs beside the camera, and the tape shows it half as far away from the middle of the picture.
  const lamp = [-1, 1].map((way) => way * between(r, 14, 26));
  const [lampX, lampY] = [lamp[(r() * 2) | 0], between(r, -12, 12)];
  return ({ turn, away, side, box }) => {
    const far = away / LABEL.side, a = (turn * Math.PI) / 180;
    // From the middle of the label to the corner that sticks out most, with a little paper around it.
    const reach = 0.56 * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
    return {
      whole: ((width / 2 / f) * far - reach) * LABEL.side,
      shot: (x) => {
        const [lx, ly] = [(lampX - x) / LABEL.side, (lampY - side) / LABEL.side];
        return {
          ...base, turn, box, all: !!box, fill: f / (far * Math.min(width, height)), at: [x / away, side / away], shake: (speed * 1000 * open * f) / away,
          lamp: [0.5 + lx * Math.cos(a) + ly * Math.sin(a), 0.5 + ly * Math.cos(a) - lx * Math.sin(a)],
        };
      },
    };
  };
}

/** Every picture in which a label is complete. No box lies quite in the middle, and no two have the same height. */
export function under(r: Dice, camera: Camera, speed: number): Shot[] {
  const { whole, shot } = hang(r, camera, speed)({ turn: between(r, 0, 360), away: camera.away * between(r, 0.9, 1.1), side: between(r, -0.3, 0.3) * LABEL.side });
  const step = (speed * 1000) / camera.fps, shots: Shot[] = [];
  for (let x = step * r() - whole; x < whole; x += step) shots.push(shot(x));
  return shots;
}

const clip = (at: number, size: number) => Math.min(size, Math.max(0, at | 0));
type Matrix = number[];
const times = (a: Matrix, b: Matrix): Matrix => a.map((_, i) => [0, 1, 2].reduce((n, k) => n + a[((i / 3) | 0) * 3 + k] * b[k * 3 + (i % 3)], 0));
function inverse(m: Matrix): Matrix {
  const c = (a: number, b: number, d: number, e: number) => m[a] * m[e] - m[b] * m[d];
  const n = [c(4, 5, 7, 8), -c(1, 2, 7, 8), c(1, 2, 4, 5), -c(3, 5, 6, 8), c(0, 2, 6, 8), -c(0, 2, 3, 5), c(3, 4, 6, 7), -c(0, 1, 6, 7), c(0, 1, 3, 4)];
  const det = m[0] * n[0] + m[1] * n[3] + m[2] * n[6];
  return n.map((v) => v / det);
}

/** Each dot becomes the average of the `wide` by `wide` dots around it. */
function average(all: Float32Array, wide: number): Float32Array {
  const back = wide >> 1, ahead = wide - back - 1;
  for (const [step, next] of [[1, DOTS], [DOTS, 1]]) {
    const out = new Float32Array(all.length);
    for (let line = 0; line < DOTS; line++) {
      const first = line * next, last = first + (DOTS - 1) * step;
      let sum = 0;
      for (let i = -back; i <= ahead; i++) sum += all[i < 0 ? first : first + i * step];
      for (let k = 0, at = first; k < DOTS; k++, at += step) {
        out[at] = sum / wide;
        sum += all[k + ahead + 1 < DOTS ? at + (ahead + 1) * step : last] - all[k - back < 0 ? first : at - back * step];
      }
    }
    all = out;
  }
  return all;
}

/** One point of a picture takes in a patch of the label, and not just one dot of it. So for a picture from far away every
 *  layer is averaged over such a patch first. Without this, a line that lies almost level would climb in steps. */
const patches = new WeakMap<Layer, Map<number, Layer>>();
function patched(layer: Layer, wide: number): Layer {
  if (wide < 2) return layer;
  const known = patches.get(layer) ?? new Map<number, Layer>();
  patches.set(layer, known);
  let soft = known.get(wide);
  if (!soft) {
    const { cover, shade, tall } = layer, size = DOTS * DOTS;
    soft = { tall, shade: new Uint8Array(size), cover: cover && new Uint8Array(size) };
    const dark = new Float32Array(size);
    for (let k = 0; k < size; k++) dark[k] = cover ? shade[k] * cover[k] : shade[k];
    const darker = average(dark, wide), over = cover && average(Float32Array.from(cover), wide);
    for (let k = 0; k < size; k++) {
      if (!over) soft.shade[k] = darker[k] + 0.5;
      else if (over[k] > 0.5) [soft.shade[k], soft.cover![k]] = [darker[k] / over[k] + 0.5, over[k] + 0.5];
    }
    known.set(wide, soft);
  }
  return soft;
}

/** What lies around a label on a belt: the strip of tape over the opening, the board, and the ribs of the belt. Every edge
 *  is a little soft already, so only the label has to be blurred. */
function around({ long, wide, ahead, behind }: Box, u: number, v: number): number {
  const x = (u - 0.5) * LABEL.side, y = Math.abs(v - 0.5) * LABEL.side;
  const soft = (edge: number) => (edge < -0.4 ? 0 : edge > 0.4 ? 1 : edge * 1.25 + 0.5); // from 0 to 1 within 0.8 mm
  const on = soft(wide - y) * Math.max(soft(long - Math.abs(x)), soft(x - ahead), soft(-x - behind));
  const rib = Math.abs(((x + 6000) % 26) - 13);
  const belt = 46 + 14 * soft(rib - 11.5);
  return belt + on * (142 - 9 * soft(24 - y) - 37 * soft(0.8 - y) - belt);
}

export function photograph(label: Label, s: Shot, r: Dice): Gray {
  const { width, height } = s;
  const f = Math.max(width, height) * s.lens;
  const [spin, lean, way] = [s.turn, s.tilt, s.way].map((d) => (d * Math.PI) / 180);
  const [c, k, x, y] = [Math.cos(lean), Math.sin(lean), Math.cos(way), Math.sin(way)];
  const leaned = [c + x * x * (1 - c), x * y * (1 - c), y * k, x * y * (1 - c), c + y * y * (1 - c), -x * k, -y * k, x * k, c];
  const R = times(leaned, [Math.cos(spin), -Math.sin(spin), 0, Math.sin(spin), Math.cos(spin), 0, 0, 0, 1]);
  // Someone aiming with a phone keeps the whole label in the picture.
  let far = f / (s.fill * Math.min(width, height));
  const off = s.at ?? [between(r, -0.05, 0.05), between(r, -0.05, 0.05)];
  const spot = (u: number, v: number, w: number): Pt => {
    const [a, b] = [u - 0.5, v - 0.5];
    const [px, py, pz] = [0, 3, 6].map((i) => R[i] * a + R[i + 1] * b - R[i + 2] * w);
    return { x: width / 2 + (f * (px + off[0] * far)) / (pz + far), y: height / 2 + (f * (py + off[1] * far)) / (pz + far) };
  };
  const ends = () => [spot(-0.06, -0.06, 0), spot(1.06, -0.06, 0), spot(1.06, 1.06, 0), spot(-0.06, 1.06, 0)];
  while (!s.at && ends().some((p) => p.x < 3 || p.y < 3 || p.x > width - 4 || p.y > height - 4)) far *= 1.03;

  const planes = label.map((sharp) => {
    const layer = patched(sharp, Math.round((PER * far) / f));
    const m = [0, 3, 6].flatMap((i) => [R[i], R[i + 1], -layer.tall * R[i + 2]]);
    m[2] += off[0] * far; m[5] += off[1] * far; m[8] += far;
    return { ...layer, back: inverse(times([f, 0, width / 2, 0, f, height / 2, 0, 0, 1], m)) };
  }).reverse();

  const room = s.room === undefined ? r : dice(s.room);
  const glare = { x: between(room, 0.2, 0.8), y: between(room, 0.2, 0.8), long: between(room, 1, 3), a: room() * Math.PI };
  if (s.lamp) [glare.x, glare.y] = s.lamp;
  const shade = { a: room() * 2 * Math.PI, at: between(room, -0.15, 0.15), soft: between(room, 0.02, 0.1) };
  const lit = room() * 2 * Math.PI;
  // Only the part of the picture with the label in it is worth drawing.
  const box = [spot(FROM, FROM, 0), spot(1.2, FROM, 0), spot(1.2, 1.2, 0), spot(FROM, 1.2, 0)];
  const part = (size: number, at: number[]) => [clip(Math.min(...at), size), clip(Math.max(...at), size)];
  const mine = [...part(width, box.map((p) => p.x)), ...part(height, box.map((p) => p.y))];
  const [x0, x1, y0, y1] = s.all ? [0, width, 0, height] : mine;
  // Every seed throws a soft shadow on the paper, away from the brightest lamp.
  const [sx, sy] = [Math.cos, Math.sin].map((f) => f((s.from * Math.PI) / 180) * s.long * PER);
  const raw = new Float32Array(width * height).fill(118 * s.light);
  const ground = planes[planes.length - 1];
  const seeds = planes.slice(0, -1).reverse();
  const g = ground.back;
  const [litX, litY, edgeX, edgeY] = [Math.cos(lit), Math.sin(lit), Math.cos(shade.a), Math.sin(shade.a)];
  const [shineX, shineY] = [Math.cos(glare.a), Math.sin(glare.a)];
  // This runs for every point of every picture, so it is written for speed.
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const lx = (i - width / 2) / width;
    const ly = (j - height / 2) / width;
    const out = lx * lx + ly * ly;
    const swell = width * (1 + s.barrel * 4 * out);
    const px = width / 2 + lx * swell;
    const py = height / 2 + ly * swell;
    const gw = 1 / (g[6] * px + g[7] * py + g[8]);
    const u = (g[0] * px + g[1] * py + g[2]) * gw + 0.5;
    const v = (g[3] * px + g[4] * py + g[5]) * gw + 0.5;
    const gx = ((u - FROM) * PER) | 0;
    const gy = ((v - FROM) * PER) | 0;
    let value = u > FROM && v > FROM && gx < DOTS && gy < DOTS ? ground.shade[gy * DOTS + gx] : s.box ? around(s.box, u, v) : 118;
    if (u > 0.05 && v > 0.05 && u < 0.95 && v < 0.95) {
      for (let k = 0; k < seeds.length; k++) {
        const { tall, cover } = seeds[k];
        const dark = cover![((gy - tall * sy) | 0) * DOTS + ((gx - tall * sx) | 0)];
        if (dark) value *= 1 - (s.sun * dark) / 255;
      }
      for (let k = 0; k < seeds.length; k++) {
        const { back: b, shade: dots, cover } = seeds[k];
        const w = 1 / (b[6] * px + b[7] * py + b[8]);
        const tx = (((b[0] * px + b[1] * py + b[2]) * w + 0.5 - FROM) * PER) | 0;
        const ty = (((b[3] * px + b[4] * py + b[5]) * w + 0.5 - FROM) * PER) | 0;
        const dot = ty * DOTS + tx;
        const a = cover![dot] / 255;
        if (a) value = value * (1 - a) + a * dots[dot];
      }
    }
    value *= s.light * (1 + s.slope * 2 * (lx * litX + ly * litY)) * (1 - 0.5 * out);
    if (s.shadow) value *= 1 - 0.42 / (1 + Math.exp((-4 * (lx * edgeX + ly * edgeY - shade.at)) / shade.soft));
    if (s.glare) {
      const ax = u - glare.x;
      const ay = v - glare.y;
      const p = (ax * shineX + ay * shineY) / (s.glare * glare.long);
      const q = (ay * shineX - ax * shineY) / s.glare;
      const near = p * p + q * q;
      if (near < 12) value += 330 * Math.exp(-near);
    }
    raw[j * width + i] = value;
  }
  const soft = smear(raw, width, s.box ? mine : [x0, x1, y0, y1], s, r);
  const data = Uint8Array.from(raw);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    // Phones sharpen what they take, which leaves a thin bright line around everything dark.
    const k = y * width + x;
    const around = y && x && y < height - 1 && x < width - 1 ? 4 * soft[k] - soft[k - 1] - soft[k + 1] - soft[k - width] - soft[k + width] : 0;
    data[k] = Math.max(0, Math.min(255, soft[k] + s.crisp * around + bell(r) * s.noise));
  }
  return { data, width, height };
}

/** Out of focus, and a hand that moved. */
function smear(raw: Float32Array, width: number, [x0, x1, y0, y1]: number[], s: Shot, r: Dice): Float32Array {
  const n = Math.ceil(s.blur * 2.3);
  const k = Float32Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-((i - n) ** 2) / (2 * s.blur * s.blur)));
  const all = k.reduce((a, b) => a + b, 0);
  let img = raw;
  for (const step of [1, width]) {
    const out = Float32Array.from(img);
    const [mx, my] = step === 1 ? [n, 0] : [0, n];
    for (let y = y0 + my; y < y1 - my; y++) for (let x = x0 + mx; x < x1 - mx; x++) {
      let sum = 0;
      for (let i = -n, at = y * width + x - n * step; i <= n; i++, at += step) sum += img[at] * k[i + n];
      out[y * width + x] = sum / all;
    }
    img = out;
  }
  if (s.shake < 0.7) return img;
  const [a, m] = [s.along ?? r() * Math.PI, Math.ceil(s.shake)];
  const path = Array.from({ length: m + 1 }, (_, i) => {
    const t = (i / m - 0.5) * s.shake;
    return Math.round(t * Math.sin(a)) * width + Math.round(t * Math.cos(a));
  });
  const out = Float32Array.from(img);
  for (let y = y0 + 4; y < y1 - 4; y++) for (let x = x0 + 4; x < x1 - 4; x++) {
    let sum = 0;
    for (const d of path) sum += img[y * width + x + d];
    out[y * width + x] = sum / (m + 1);
  }
  return out;
}
