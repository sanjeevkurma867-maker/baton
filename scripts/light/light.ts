// Light is what fools a camera. This takes pictures of seals in six kinds of light, with the shadows and
// reflections that light really makes, and lets the code read them that runs on the phones. The seller's
// phone learns each seal in one kind of light, and the next person looks at it in another, with another
// phone. Real seeds, real tape and real phones still have to be tried by hand.
//
//   npm run light          8 seals in each light, about four minutes, needs a Mac
//   npm run light -- 2     fewer seals, and nothing is written down
//   npm run light -- show  one seal in all six kinds of light, as a picture
import { execFileSync } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { crc32, deflateSync } from "node:zlib";
import { dice, disturb, pose, scatter, sweep, type Grain, type Shot } from "../../shared/seal/draw.ts";
import { LABEL } from "../../shared/seal/find.ts";
import { Checker, Maker, type Checked, type Making } from "../../shared/seal/seal.ts";
import { KINDS, LIGHTS, Rays, room, type Kind, type Laid } from "./rays.ts";

type Dice = () => number;
/** What happens to the seal on its way, and how it lies in front of the next person. */
const WAYS: Record<string, (rays: Rays, seeds: Grain[], tape: Laid, r: Dice) => void | Promise<void>> = {
  "whole": (rays, seeds, tape) => rays.lay(seeds, tape),
  "printed photo": async (rays, seeds, tape, r) => {
    rays.lay(seeds, tape);
    await rays.layPhoto(room("window", r), { seed: tape.seed! + 9 });
  },
  "one seed in twenty moved": (rays, seeds, tape, r) => rays.lay(disturb(r, seeds, 0.05), { ...tape, seed: tape.seed! + 77 }),
  "cut, put back 0.2 mm off": (rays, seeds, tape) => rays.lay(seeds, { ...tape, along: 0.2, apart: 0.05 }),
};
/** Somebody rocks the phone 15 to 25 cm away from the seal, because most cameras are not sharp any closer.
 *  No two phones have the same lens. */
function film(r: Dice, hard: number): Shot[] {
  const [lens, away] = [0.65 + 0.2 * r(), 150 + 100 * r()];
  const fill = (lens * (1920 / 1080) * LABEL.side) / away;
  return sweep(r, hard, 40).map((s) => ({ ...s, lens, fill: fill * (0.95 + 0.1 * r()) }));
}
type Result = { light: Kind; way: string; verdict: string; pictures: number };

async function play(rays: Rays, light: Kind, seed: number): Promise<Result[]> {
  const r = dice(seed * 10 + KINDS.indexOf(light));
  const seeds = scatter(r, "mustard", 0.8 + 0.5 * r());
  const tape: Laid = { seed, pull: 0.3 + 0.9 * r(), wrinkle: 0.01 + 0.03 * r() };
  const packed = KINDS[(KINDS.indexOf(light) + 1 + (seed % 5)) % 6];
  const there = room(packed, r);
  const maker = new Maker(r);
  let made: Making = { step: "look" };
  rays.lay(seeds, tape);
  for (const s of film(r, 0.2)) {
    made = maker.add(await rays.photograph(s, there, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  if (made.step !== "done") return [{ light: packed, way: "not packed", verdict: made.step === "stop" ? made.why : made.step, pictures: 40 }];
  const { mark, key } = made.sealed;
  const here = room(light, r);
  const results: Result[] = [];
  for (const [way, happen] of Object.entries(WAYS)) {
    await happen(rays, seeds, tape, r);
    const checker = new Checker(mark, (k) => k === key);
    let [seen, pictures]: [Checked | null, number] = [null, 0];
    for (const s of film(r, 0.3)) {
      seen = checker.add(await rays.photograph(s, here, r));
      pictures++;
      if (seen.verdict) break;
    }
    results.push({ light, way, verdict: seen!.verdict ?? "unsure", pictures });
  }
  return results;
}

/** The same seal in every kind of light. */
async function show() {
  const [rays, across, size] = [new Rays(), 3, 540];
  rays.lay(scatter(dice(5), "mustard"), { seed: 3 });
  const [width, height] = [across * size, (KINDS.length / across) * size];
  const all = new Uint8Array(width * height);
  for (const [k, kind] of KINDS.entries()) {
    const shot = pose(dice(9), 0.2, { fill: 0.76, tilt: 14, blur: 0.5, shake: 0, turn: 4 });
    const { data } = await rays.photograph(shot, room(kind, dice(4)), dice(2), { size, samples: 96 });
    for (let y = 0; y < size; y++) all.set(data.subarray(y * size, (y + 1) * size), (((k / across) | 0) * size + y) * width + (k % across) * size);
  }
  rays.stop();
  const [png, jpg] = ["../../docs/images/light.png", "../../docs/images/light.jpg"].map((p) => new URL(p, import.meta.url).pathname.replaceAll("%20", " "));
  writeFileSync(png, pngOf(all, width, height));
  execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "70", png, "--out", jpg]);
  unlinkSync(png);
  console.log(jpg);
}

function pngOf(gray: Uint8Array, width: number, height: number): Buffer {
  const chunk = (type: string, body: Buffer) => {
    const named = Buffer.concat([Buffer.from(type), body]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([size, named, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) rows.set(gray.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

type Job = [Kind, number] | null;
if (!isMainThread) {
  const rays = new Rays();
  parentPort!.on("message", async (job: Job) => {
    if (job) return parentPort!.postMessage(await play(rays, ...job));
    rays.stop();
    process.exit(0);
  });
} else if (process.argv[2] === "show") {
  await show();
} else {
  const seals = Number(process.argv[2] ?? 8);
  const jobs: Job[] = Array.from({ length: seals }, (_, i) => KINDS.map((kind): Job => [kind, 100 + i])).flat();
  const all: Result[] = [];
  const began = Date.now();
  await Promise.all(Array.from({ length: 6 }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => worker.postMessage(jobs.shift() ?? null);
    worker.on("message", (results: Result[]) => { all.push(...results); next(); }).on("error", fail).on("exit", () => done());
    next();
  })));
  const table = KINDS.map((light) => ({
    light: LIGHTS[light],
    ways: Object.keys(WAYS).map((way) => {
      const mine = all.filter((r) => r.light === light && r.way === way);
      const verdicts: Record<string, number> = {};
      for (const { verdict } of mine) verdicts[verdict] = (verdicts[verdict] ?? 0) + 1;
      return { way, seals: mine.length, verdicts };
    }),
  }));
  for (const { light, ways } of table) console.log(light.padEnd(28), ways.map(({ way, verdicts }) => `${way}: ${JSON.stringify(verdicts).replace(/["{}]/g, "")}`).join("  |  "));
  const lost = all.filter((r) => r.way === "not packed");
  console.log(`not packed: ${lost.length} ${lost.map((r) => `${r.light} ${r.verdict}`).join(", ")}; ${all.reduce((n, r) => n + r.pictures, 0)} pictures in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  if (seals >= 8) writeFileSync(new URL("../../docs/light.json", import.meta.url), JSON.stringify(table, null, 2) + "\n");
}
