// Takes pictures of seals in which light behaves as it really does. Every seed is a ball. The tape is a
// skin that the seeds hold up and the glue pulls down, and it mirrors the lamps, the room and the phone
// itself. The work is done on the graphics chip of a Mac, by rays.swift and rays.metal.
//
// shared/seal/draw.ts is quicker and runs everywhere, but it only guesses at shadows and shine.
import { spawn, type ChildProcess } from "node:child_process";
import type { Grain, Shot } from "../../shared/seal/draw.ts";
import { LABEL, type Gray } from "../../shared/seal/find.ts";

type Dice = () => number;
type Vec = [number, number, number];
const between = (r: Dice, a: number, b: number) => a + (b - a) * r();
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a: Vec, ...more: [number, Vec][]) => more.reduce<Vec>((sum, [n, b]) => [sum[0] + n * b[0], sum[1] + n * b[1], sum[2] + n * b[2]], a);

// Everything here is in millimetres, with the corner of the printed square at 0, 0 and the paper at height 0.
const SIDE = LABEL.side;
const MID = SIDE / 2;

export const LIGHTS = {
  office: "Lamps in an office ceiling",
  tube: "One tube light on a wall",
  window: "A window",
  sun: "Direct sun",
  bulb: "One small bulb",
  torch: "The phone's own lamp",
} as const;
export type Kind = keyof typeof LIGHTS;
export const KINDS = Object.keys(LIGHTS) as Kind[];

/** A shining rectangle around `at`, half of it given by `u` and `v`. The sun has a direction and a size
 *  instead. `share` is how much of all the light on the paper comes from it. */
type Lamp = { at: Vec; u: Vec; v: Vec; share: number; sun?: number };
/** `around` is the light that comes from everywhere else. Sometimes a person leans over the label. */
export type Room = { kind: Kind; lamps: Lamp[]; around: number; person: boolean; white: number; noise: number; halo: number };

/** Where the light comes from. It stays the same while somebody films. */
export function room(kind: Kind, r: Dice): Room {
  const way = r() * 2 * Math.PI;
  const camera = { person: r() < 0.6, white: between(r, 0.55, 0.92), noise: between(r, 0.006, 0.014), halo: between(r, 0.005, 0.02) };
  const place = (far: number, high: number): Vec => [MID + far * Math.cos(way), MID + far * Math.sin(way), high];
  /** On a wall, facing the label. */
  const upright = (at: Vec, wide: number, tall: number) => ({ at, u: [(-Math.sin(way) * wide) / 2, (Math.cos(way) * wide) / 2, 0] as Vec, v: [0, 0, tall / 2] as Vec });
  const lit = (lamps: Lamp[], around: number, noisy = 1): Room => ({ ...camera, kind, lamps, around, noise: camera.noise * noisy });
  switch (kind) {
    case "office": {
      const [x, y] = [between(r, -900, 900) + MID, between(r, -900, 900) + MID];
      const panel = (i: number, j: number): Lamp => ({ at: [x + i, y + j, 2100], u: [300, 0, 0], v: [0, 300, 0], share: 0.1 });
      return lit([-1800, 0, 1800].flatMap((i) => [panel(i, -1200), panel(i, 600)]), 0.4);
    }
    case "tube": return lit([{ ...upright(place(between(r, 600, 1800), between(r, 900, 1700)), 1200, 35), share: 0.7 }], 0.3, 1.5);
    case "window": return lit([{ ...upright(place(between(r, 900, 2200), between(r, 700, 1300)), 1200, 1300), share: 0.75 }], 0.25);
    case "bulb": return lit([{ at: place(between(r, 200, 1200), between(r, 1200, 1900)), u: [35, 0, 0], v: [0, 35, 0], share: 0.75 }], 0.25, 2);
    case "sun": {
      const up = (between(r, 28, 70) * Math.PI) / 180;
      const at: Vec = [Math.cos(way) * Math.cos(up), Math.sin(way) * Math.cos(up), Math.sin(up)];
      return lit([{ at, u: [0, 0, 0], v: [0, 0, 0], share: 0.82, sun: Math.cos((0.27 * Math.PI) / 180) }], 0.18, 0.7);
    }
    case "torch": return lit([], 0.12, 1.5); // the lamp moves with the phone, so it is added to each picture
  }
}

/** How the tape lies, and what somebody did to the label. */
export type Laid = {
  seed?: number; pull?: number; wrinkle?: number; tape?: boolean;
  along?: number; apart?: number; step?: number; // one half slid this far along the cut and away from it, and lies this much higher
};
type Camera = { eye: Vec; right: Vec; down: Vec; ahead: Vec; lens: number };
type Order = { size: number; camera: Camera; barrel: number; samples: number; light: Room; seed: number; blur: number; crisp: number; shake: [number, number]; noise: number; hands: boolean; keep?: boolean };

export class Rays {
  private child: ChildProcess;
  private parts: Buffer[] = [];
  private have = 0;
  private want: { size: number; done: (picture: Buffer) => void } | null = null;
  private tape = true;
  private cut = [0, 0, 0];
  private print: number[] | null = null;

  constructor() {
    const path = (name: string) => new URL(name, import.meta.url).pathname.replaceAll("%20", " ");
    this.child = spawn(path("../../node_modules/.cache/rays"), [path("rays.metal")], { stdio: ["pipe", "pipe", "inherit"] });
    process.once("exit", () => this.stop());
    this.child.stdout!.on("data", (b: Buffer) => { this.parts.push(b); this.have += b.length; this.give(); });
  }
  stop() { this.child.kill("SIGKILL"); }
  private tell(order: object) { this.child.stdin!.write(`${JSON.stringify(order)}\n`); }
  private give() {
    if (!this.want || this.have < this.want.size) return;
    const [all, { size, done }] = [Buffer.concat(this.parts), this.want];
    [this.parts, this.have, this.want] = [[all.subarray(size)], all.length - size, null];
    done(all.subarray(0, size));
  }

  /** Puts a new seal on the table. Seeds touch the paper, so their middle is as high as they are wide. */
  lay(grains: Grain[], { seed = 1, pull = 0.6, wrinkle = 0.02, tape = true, along = 0, apart = 0, step = 0 }: Laid = {}) {
    [this.tape, this.cut, this.print] = [tape, [along, apart, step], null];
    const seeds = grains.map(({ x, y, size, shade }) => {
      const [far, up] = x > 0.5 ? [1, step] : [0, 0];
      return [x * SIDE + far * apart, y * SIDE + far * along, size * SIDE + up, size * SIDE, 0.025 + ((shade - 24) / 38) * 0.075, 0.25];
    });
    this.tell({ do: "lay", seeds, seed, pull, wrinkle });
  }

  /** Takes a photo of the seal on the table from right above, prints it, and puts the print there instead. */
  async layPhoto(light: Room, laid: Laid = {}) {
    const [size, far] = [1600, 400];
    const lens = (size * far) / 54;
    const camera: Camera = { eye: [MID, MID, far], right: [1, 0, 0], down: [0, 1, 0], ahead: [0, 0, -1], lens };
    await this.take({ size, camera, barrel: 0, samples: 64, light, seed: 7, blur: 0.8, crisp: 0, shake: [0, 0], noise: 0, hands: false, keep: true });
    this.lay([], laid);
    this.print = [MID, MID, lens / far, size];
  }

  /** One picture as the app sees it: the middle of a full-HD film, 1080 dots on each side. */
  async photograph(s: Shot, light: Room, r: Dice, { size = 1080, samples = 12 } = {}): Promise<Gray> {
    const wide = (1920 * size) / 1080;
    const lens = wide * s.lens;
    const [spin, lean, way] = [s.turn, s.tilt, s.way].map((d) => (d * Math.PI) / 180);
    const [c, k, x, y] = [Math.cos(lean), Math.sin(lean), Math.cos(way), Math.sin(way)];
    const leaned = [[c + x * x * (1 - c), x * y * (1 - c), y * k], [x * y * (1 - c), c + y * y * (1 - c), -x * k], [-y * k, x * k, c]];
    const R = leaned.map(([a, b, d]) => [a * Math.cos(spin) + b * Math.sin(spin), b * Math.cos(spin) - a * Math.sin(spin), d]);
    // Someone aiming with a phone keeps the whole label in the picture.
    let far = lens / (s.fill * size);
    const off = [between(r, -0.05, 0.05), between(r, -0.05, 0.05)];
    const outside = ([u, v]: number[]) => {
      const [px, py, pz] = R.map((row) => row[0] * (u - 0.5) + row[1] * (v - 0.5));
      return [px + off[0] * far, py + off[1] * far].some((p) => Math.abs((lens * p) / (pz + far)) > size / 2 - 4);
    };
    while ([[-0.06, -0.06], [1.06, -0.06], [1.06, 1.06], [-0.06, 1.06]].some(outside)) far *= 1.03;
    const to = [off[0] * far, off[1] * far, far];
    const [ex, ey, ez] = [0, 1, 2].map((j) => -SIDE * (R[0][j] * to[0] + R[1][j] * to[1] + R[2][j] * to[2]));
    const [right, down, ahead] = R.map((row): Vec => [row[0], row[1], -row[2]]);
    const a = r() * Math.PI;
    const data = await this.take({
      size, camera: { eye: [MID + ex, MID + ey, -ez], right, down, ahead, lens }, barrel: s.barrel, samples, light, seed: (r() * 1e9) | 0,
      blur: s.blur, crisp: s.crisp / 2, shake: [s.shake * Math.cos(a), s.shake * Math.sin(a)], noise: (light.noise * s.noise) / 2, hands: true,
    });
    return { data: new Uint8Array(data), width: size, height: size, lens: 0.8 * wide };
  }

  private take(o: Order): Promise<Buffer> {
    const { light, camera: { eye, right, down, ahead, lens } } = o;
    const lamps = [...light.lamps];
    if (light.kind === "torch" && o.hands) lamps.push({ at: plus(eye, [9, right], [1, ahead]), u: plus([0, 0, 0], [1.5, right]), v: plus([0, 0, 0], [1.5, down]), share: 0.88 });
    // How bright a lamp is follows from its share of the light on the paper.
    const lights = lamps.map(({ at, u, v, share, sun }) => {
      if (sun) return [...at, 0, ...u, 1, ...v, sun, share / (2 * (1 - sun) * at[2])];
      const from: Vec = [at[0] - MID, at[1] - MID, at[2]];
      const long = Math.hypot(...from);
      return [...at, 0, ...u, 0, ...v, 0, (share * Math.PI * long ** 4) / (4 * Math.abs(dot(cross(u, v), from)) * from[2])];
    });
    // Whoever holds the phone keeps some of the light away.
    const head = light.person && o.hands ? [...plus(eye, [-260, ahead], [190, down]), 105] : [0, 0, 0, 0];
    this.tell({
      do: "take", size: [o.size, o.size, o.barrel, o.samples], eye, right, down, ahead: [...ahead, lens], shake: [...o.shake, 0], lights, seed: o.seed,
      phone: o.hands ? [37, 78, 18, 55] : [0, 0, 9e3, 9e3], head, cut: this.cut, room: [light.around / 0.883, 0.6, 0.02, this.tape ? 1 : 0],
      film: [light.white / 0.8, o.noise, o.crisp, 0.15, o.blur, 0.03, light.halo], ...(this.print && { print: this.print }), ...(o.keep && { keep: true }),
    });
    return new Promise((done) => { this.want = { size: o.size * o.size, done }; this.give(); });
  }
}
