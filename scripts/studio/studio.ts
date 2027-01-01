// Takes the pictures on the website: the box, the brick, the seal, the phone and the four places. None of
// them is a photo. things.metal describes every shape, light.metal follows the light, and it all happens
// here on the graphics chip.
//
//   npm run studio                  every picture, needs a Mac and Chrome
//   npm run studio -- opened van    only these
//   npm run studio -- quick opened  rough and fast, into the folder named in OUT
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { dice, scatter } from "../../shared/seal/draw.ts";
import { LABEL } from "../../shared/seal/find.ts";
import { launch, type Browser } from "../../test/browser/browser.ts";
import { SIZES } from "../../web/src/warehouse/belt.ts";
import { DOTS, DOWN, LEAN, SPRITES } from "../../web/src/warehouse/view.ts";
import { prints } from "./prints.ts";

type V = [number, number, number];
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V) => times(a, 1 / Math.hypot(...a));

/** A soft square lamp at `at` that shines towards `to`. */
const lamp = (at: V, to: V, wide: number, high: number, glow: V, bright: number) => {
  const n = unit(less(to, at));
  const u = unit(cross(Math.abs(n[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], n));
  return [...at, ...times(u, wide), ...times(cross(n, u), high), ...times(glow, bright)];
};
const WARM: V = [1, 0.93, 0.83], COOL: V = [0.80, 0.92, 1], PLAIN: V = [1, 0.985, 0.96];
/** Daylight from a big window on the left, a weak lamp on the right, and one behind that draws the edges. */
const lamps = (k: number, m = 1, behind: V = [22, 44, -58]) => [
  lamp([-46 * k, 62 * k, 40 * k], [0, 4 * k, 0], 20 * k, 20 * k, WARM, 13 * m),
  lamp([64 * k, 34 * k, 34 * k], [0, 4 * k, 0], 26 * k, 26 * k, COOL, 1.7 * m),
  lamp(times(behind, k), [0, 6 * k, 0], 26 * k, 12 * k, PLAIN, 9 * m),
];

type Shot = {
  make: string; // the words that things.metal looks for
  size: [number, number]; tries: number;
  from: V; to: V; angle?: number; flat?: number; // how wide the lens sees, or dots per unit for a model without perspective
  slant?: [number, number]; // for the loading dock, as view.ts describes it, and then `from` means nothing
  floor?: boolean; // false leaves out the shadow on the floor
  sharp?: { open: number; at: V };
  low: V; high: V; k?: number; light?: number; bright?: number;
  seeds?: number[][]; film?: number[]; behind?: V; lamp?: [at: V, wide: number, bright: number]; // one more lamp, which shines straight down
};

/** The pinch of seeds in the square, and the same one torn away from the box. */
const pinch = (y: number, turn: number, amount: number) => {
  const inner = LABEL.side / 10;
  return scatter(dice(11), "mustard", amount).map((g) => {
    const [x, z] = [(g.x - 0.5) * inner, (g.y - 0.5) * inner - 0.4];
    const r = g.size * inner * 1.05;
    return [x * Math.cos(turn) + z * Math.sin(turn), y + r * 0.92, -x * Math.sin(turn) + z * Math.cos(turn), r];
  });
};
/** Seeds poured on the table. Each one rolls down until something holds it. */
const heap = (many: number, x: number, z: number, wide: number) => {
  const r = dice(5), all: number[][] = [];
  for (let i = 0; i < many; i++) {
    const [a, far, size] = [r() * 6.283, Math.sqrt(-Math.log(1 - r() * 0.98)) * wide * 0.62, 0.105 + 0.03 * r()];
    let at: V = [x + Math.cos(a) * far, 3, z + Math.sin(a) * far];
    for (let step = 0; step < 900 && at[1] > size; step++) {
      at = [at[0], Math.max(size, at[1] - 0.012), at[2]];
      for (let again = 0; again < 3; again++) for (const b of all) {
        const d: V = [at[0] - b[0], at[1] - b[1], at[2] - b[2]], long = Math.hypot(...d), want = size + b[3];
        if (long < want) { const k = (want - long) / (long || 1); at = [at[0] + d[0] * k * 1.05, Math.max(size, at[1] + d[1] * k), at[2] + d[2] * k * 1.05]; }
      }
    }
    all.push([...at, size]);
  }
  return all;
};

/** The seeds that fell off when somebody tore the seal. */
const spilled = (() => {
  const r = dice(21);
  return Array.from({ length: 70 }, () => {
    const [a, far, size] = [r() * 6.283, 0.3 + 5.2 * r() * r(), 0.105 + 0.03 * r()];
    return [9.6 + Math.cos(a) * far * 1.25, size, 18.6 + Math.sin(a) * far * 0.8, size];
  });
})();

const model = (make: string, more: Partial<Shot> = {}): Shot => ({
  make, size: [960, 860], tries: 500, from: [-6.2, 5.6, 9.4], to: [0.1, 1.12, 0], flat: 168, low: [-2.35, 0, -2.0], high: [2.6, 3.2, 2.05], k: 0.13, light: 1, bright: 0.92, ...more,
});
const parcel = (inside: number, torn: boolean): Shot => ({
  make: `PARCEL INSIDE=${inside} TORN=${Number(torn)}`, size: [560, 520], tries: 500, from: [-15, 25, 40], to: [0, 5.2, 0], flat: 23.5, low: [-9, 0, -7], high: [9, 12, 7], k: 0.6, behind: [-44, 40, -46],
});
/** A part of the loading dock. Its lamps hang far away, so that every box gets the same light wherever it is on the belt. */
const dock = (name: keyof typeof SPRITES, words: string, floor = false): Shot => ({
  make: `DOCK ${words}`, size: SPRITES[name].size, tries: 600, from: [0, 0, 0], to: [...SPRITES[name].to] as V, flat: DOTS, slant: [DOWN, LEAN], floor, low: [-60, -14, -24], high: [60, 42, 24], k: 2.6, behind: [-44, 40, -46],
});
const boxed = (name: keyof typeof SIZES): Shot => {
  const [x, z, y] = SIZES[name].map((n) => n / 20);
  return { ...dock(`dock-${name}`, `BOX BOX_X=${SIZES[name][0]} BOX_Y=${SIZES[name][2]} BOX_Z=${SIZES[name][1]}`, true), low: [-x - 0.3, 0, -z - 0.3], high: [x + 0.3, 2 * y + 0.3, z + 0.3] };
};
const SHOTS: Record<string, Shot> = {
  // The problem in one picture, and the answer in another.
  belt: {
    make: "DOCK BELT BED CAMERA HERO", size: [1840, 1240], tries: 520, from: [-30, 38, 58], to: [3.5, 15.2, 0], angle: 36, sharp: { open: 0.55, at: [0, 11, 3] }, floor: false,
    low: [-90, -4, -16], high: [90, 37, 12], seeds: pinch(10.86, 0.05, 0.9), film: [3.6, 2.6, 11.06, 0.03], lamp: [[0, 29, 0], 3.2, 4], k: 1.2, behind: [-44, 40, -46],
  },
  opened: { make: "OPENED", size: [1840, 1510], tries: 420, from: [-20, 44, 62], to: [0.4, 5.9, 4.2], angle: 32.5, sharp: { open: 0.35, at: [0, 9, 4] }, low: [-22.5, 0, -18], high: [22.5, 16.5, 23.5], seeds: spilled },
  sealed: { make: "CLOSED WITH_PHONE", size: [1700, 1700], tries: 500, from: [-23, 42, 56], to: [2.6, 11.5, 1.5], angle: 33, sharp: { open: 0.3, at: [2, 14, 6] }, low: [-14, 0, -10], high: [19, 31, 14], seeds: pinch(10.42, 0.05, 0.75), film: [3.7, 2.75, 10.62, 0.03], behind: [-44, 40, -46] },
  close: { make: "CLOSED", size: [1700, 1200], tries: 500, from: [-6.5, 22.5, 11.5], to: [0.1, 10.4, -0.1], angle: 27, sharp: { open: 0.32, at: [0.1, 10.5, 0.2] }, low: [-14, 0, -10], high: [14, 11.2, 10], seeds: pinch(10.42, 0.05, 0.9), film: [3.9, 2.95, 10.62, 0.06], behind: [54, 50, -34] },
  // What a phone should see when it reads a seal: the square in the middle, from about 20 cm above.
  aim: { make: "CLOSED", size: [720, 720], tries: 2400, from: [0.15, 31, 1.7], to: [0, 10.4, -0.4], angle: 32, low: [-14, 0, -10], high: [14, 11.2, 10], seeds: pinch(10.42, 0.05, 0.9), film: [3.9, 2.95, 10.62, 0.06], behind: [54, 50, -34] },
  kit: { make: "KIT", size: [1600, 1200], tries: 500, from: [-9, 25, 27], to: [0.2, 1.2, 0.4], angle: 32, low: [-11.5, 0, -7], high: [8, 9.2, 7], k: 0.5, seeds: heap(190, -4.6, 4.2, 2.1) },
  shop: model("SHOP"), warehouse: model("WAREHOUSE"), van: model("VAN"), house: model("HOUSE"),
  "dock-belt": dock("dock-belt", "BELT"), "dock-bed": dock("dock-bed", "BED"), "dock-camera": dock("dock-camera", "CAMERA"), "dock-tray": dock("dock-tray", "TRAY"),
  "dock-flat": boxed("flat"), "dock-usual": boxed("usual"), "dock-tall": boxed("tall"),
  "parcel-closed": parcel(0, false), "parcel-phone": parcel(1, false), "parcel-brick": parcel(2, false), "parcel-fake": parcel(3, false), "parcel-nothing": parcel(4, false),
  "parcel-phone-torn": parcel(1, true), "parcel-brick-torn": parcel(2, true), "parcel-fake-torn": parcel(3, true), "parcel-nothing-torn": parcel(4, true), "parcel-closed-torn": parcel(0, true),
};

const words = process.argv.slice(2), quick = words.includes("quick");
const names = words.filter((w) => w !== "quick" && w !== "prints");
const out = process.env.OUT ?? "web/public/art";
const work = mkdtempSync(join(tmpdir(), "baton-studio-"));
mkdirSync(out, { recursive: true });
mkdirSync("node_modules/.cache", { recursive: true });
execFileSync("swiftc", ["-O", "scripts/studio/studio.swift", "-o", "node_modules/.cache/studio"], { stdio: "inherit" });

const chrome: Browser = await launch();
const paper = await prints(chrome, work);

const order = (name: string, s: Shot) => {
  const small = quick ? 0.4 : 1;
  const [w, h] = s.size.map((n) => Math.round(n * small));
  const [down, lean] = s.slant ?? [], tip = ((down ?? 0) * Math.PI) / 180;
  const ahead = unit(s.slant ? [lean!, -Math.tan(tip), -1] : less(s.to, s.from));
  const right: V = s.slant ? [1, 0, 0] : unit(cross(ahead, [0, 1, 0])), up: V = s.slant ? [0, 1 / Math.cos(tip), 0] : cross(right, ahead);
  const lens = s.angle ? h / 2 / Math.tan((s.angle * Math.PI) / 360) : 0;
  const at = less(s.sharp?.at ?? s.to, s.from), away = at[0] * ahead[0] + at[1] * ahead[1] + at[2] * ahead[2];
  const seeds = s.seeds ?? [], far = (k: number, f: (...n: number[]) => number) => (seeds.length ? f(...seeds.map((g) => g[k])) : 0);
  // Without perspective the picture starts on a plane well in front of everything.
  const eye = s.flat ? less(s.to, times(ahead, 60)) : s.from;
  return JSON.stringify({
    out: join(work, `${name}.png`), scene: s.make, size: [w, h, quick ? 60 : s.tries], eye, right, up, ahead: [...ahead, lens],
    lens: [s.sharp?.open ?? 0, away, (s.flat ?? 1) * small, s.bright ?? 1], ...(s.floor === false ? {} : { ground: [0.55, 0.55, 0.52, 0] }), sky: [0.50, 0.53, 0.50].map((c) => c * (s.light ?? 1)),
    low: s.low, high: s.high, pinchLow: [far(0, Math.min) - 0.2, far(1, Math.min) - 0.2, far(2, Math.min) - 0.2], pinchHigh: [far(0, Math.max) + 0.2, far(1, Math.max) + 0.2, far(2, Math.max) + 0.2],
    film: s.film ?? [0, 0, 0, 0], lights: [...lamps(s.k ?? 1, s.light ?? 1, s.behind), ...(s.lamp ? [lamp(s.lamp[0], [s.lamp[0][0], 0, s.lamp[0][2]], s.lamp[1], s.lamp[1], PLAIN, s.lamp[2])] : [])], seeds, prints: s.make.startsWith("PARCEL") ? [paper.wall, paper.side, paper.seal, paper.small] : [paper.screen, paper.side, paper.seal, paper.small],
  });
};

const chosen = Object.entries(SHOTS).filter(([n]) => !names.length || names.includes(n));
const studio = spawn("node_modules/.cache/studio", ["scripts/studio"], { stdio: ["pipe", "pipe", "inherit"] });
studio.stdin.end(chosen.map(([n, s]) => order(n, s)).join("\n"));
const desk = await chrome.device("about:blank");
let done = 0;
for await (const line of createInterface(studio.stdout)) {
  const [name] = chosen[done++];
  const png = readFileSync(join(work, `${name}.png`)).toString("base64");
  // Chrome turns it into a small file that keeps its soft shadow, and into one half as wide, which is enough most of the time.
  for (const [end, part] of [["", 1], ...(quick ? [] : [["-half", 0.5]])] as [string, number][]) {
    const webp = await desk.run<string>(`(async () => {
      const i = new Image(); i.src = "data:image/png;base64,${png}"; await i.decode();
      const c = new OffscreenCanvas(i.width * ${part}, i.height * ${part}), p = c.getContext("2d"); p.imageSmoothingQuality = "high"; p.drawImage(i, 0, 0, c.width, c.height);
      const b = new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.86 })).arrayBuffer());
      let s = ""; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192)); return btoa(s);
    })()`);
    const file = join(out, `${name}${end}.webp`);
    writeFileSync(file, Buffer.from(webp, "base64"));
    console.log(file, `${Math.round((webp.length * 3) / 4096)} KB`, line.split(" ").slice(-2).join(" "));
  }
}
chrome.stop();
process.exit(0);
