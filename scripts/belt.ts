// In a warehouse nobody has time to tilt a phone over every box. So a camera hangs still over the conveyor
// belt and looks at the seal while the box moves past. That does the same: the camera sees the seeds from one
// side first and from the other side later. This measures it on drawn pictures, with the same code that runs on
// the phones. Only a seal that is clearly whole passes, and a person looks at every other box. Real belts, real
// seeds and real cameras are not part of these numbers.
//
//   npm run belt        24 seals for each camera and each speed, and the table in the README
//   npm run belt -- 4   fewer seals, and nothing is written down
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { copy, cut, dice, disturb, draw, photograph, scatter, sweep, under, type Camera, type Grain, type Label } from "../shared/seal/draw.ts";
import { Checker, Maker, type Making } from "../shared/seal/seal.ts";
import { table as written } from "./belt-table.ts";
import { fill } from "./fill.ts";

type Dice = () => number;
const PHONE: Camera = { width: 1920, height: 1080, fps: 30, away: 250, open: 1 / 1000 };
const LINE: Camera = { width: 1920, height: 720, fps: 100, away: 300, open: 1 / 4000 };
/** What hangs over the belt, and how many metres the belt moves in a second. */
const BELTS: [name: string, camera: Camera, speed: number][] = [
  ["A phone, 30 pictures a second", PHONE, 0.3], ["A phone, 30 pictures a second", PHONE, 0.5],
  ["A camera for factories, 100 a second", LINE, 0.5], ["A camera for factories, 100 a second", LINE, 1],
];
const WAYS: [name: string, change: (r: Dice, seeds: Grain[]) => Label][] = [
  ["whole", (_, g) => draw(g)], ["printed photo", (_, g) => copy(g)], ["one seed in ten moved", (r, g) => draw(disturb(r, g, 0.1))],
  ["cut, put back 0.4 mm off", (_, g) => cut(draw(g), 0.4, 0.05)], ["another seal", (r) => draw(scatter(r, "mustard"))],
];
type Result = { belt: number; way: string; passed: boolean; pictures: number; seconds: number };

function play(belt: number, seed: number): Result[] {
  const r = dice(seed * 10 + belt);
  const [, camera, speed] = BELTS[belt];
  const seeds = scatter(r, "mustard", 0.8 + 0.5 * r());
  const maker = new Maker(r), label = draw(seeds);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 30)) {
    made = maker.add(photograph(label, s, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  if (made.step !== "done") return [];
  const { mark, key } = made.sealed;
  return WAYS.map(([way, change]) => {
    const shown = change(r, seeds), checker = new Checker(mark, (k) => k === key);
    let pictures = 0;
    for (const s of under(r, camera, speed)) {
      const { verdict } = checker.add(photograph(shown, s, r));
      pictures++;
      if (verdict) return { belt, way, passed: verdict === "whole", pictures, seconds: pictures / camera.fps };
    }
    return { belt, way, passed: false, pictures, seconds: pictures / camera.fps };
  });
}

type Job = [belt: number, seed: number] | null;
if (!isMainThread) {
  parentPort!.on("message", (job: Job) => (job ? parentPort!.postMessage(play(...job)) : process.exit(0)));
} else {
  const seals = Number(process.argv[2] ?? 24), began = Date.now();
  const jobs: Job[] = Array.from({ length: seals }, (_, i) => BELTS.map((_, belt): Job => [belt, 300 + i])).flat();
  const all: Result[] = [];
  await Promise.all(Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => worker.postMessage(jobs.shift() ?? null);
    worker.on("message", (some: Result[]) => { all.push(...some); next(); }).on("error", fail).on("exit", () => done());
    next();
  })));
  const table = BELTS.map(([camera, , speed], belt) => {
    const mine = all.filter((r) => r.belt === belt), whole = mine.filter((r) => r.way === "whole" && r.passed);
    const seconds = whole.reduce((n, r) => n + r.seconds, 0) / whole.length;
    const passed = Object.fromEntries(WAYS.map(([way]) => [way, mine.filter((r) => r.way === way && r.passed).length]));
    console.log(`${camera}, ${speed} m/s: ${mine.length / WAYS.length} seals, passed`, JSON.stringify(passed), `after ${seconds.toFixed(2)} s`);
    return { camera, speed, seals: mine.length / WAYS.length, passed, seconds: Number(seconds.toFixed(2)) };
  });
  console.log(`${all.reduce((n, r) => n + r.pictures, 0)} pictures in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  if (seals >= 24) {
    writeFileSync(new URL("../docs/belt.json", import.meta.url), JSON.stringify(table, null, 2) + "\n");
    fill("README.md", "belt", written(table));
  }
}
