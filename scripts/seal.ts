// Measures the seal on about two thousand drawn pictures: how often a whole seal passes, and what the
// phone says to a printed copy, to another seal and to one that was opened and closed again. Real
// seeds, real tape and real phones still have to be tried by hand.  npm run seal
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { Checker, Maker, type Checked, type Making } from "../shared/seal/seal.ts";
import { copy, cut, dice, disturb, draw, photograph, scatter, sweep, type Grain, type Label, type Shot } from "../shared/seal/draw.ts";

type Dice = () => number;
type Way = [name: string, hard: number, change: (r: Dice, grains: Grain[]) => Label, more?: Partial<Shot>];
/** What happens to the seal between the seller and the next person, and how bad the pictures are. */
const WAYS: Way[] = [
  ["whole, careful pictures", 0.2, (_, g) => draw(g)],
  ["whole, poor pictures", 0.6, (_, g) => draw(g)],
  ["whole, bad pictures", 1, (_, g) => draw(g)],
  ["whole, label too bright", 0.2, (_, g) => draw(g), { light: 1.25 }],
  ["printed copy", 0.2, (_, g) => copy(g)],
  ["printed copy, bad pictures", 1, (_, g) => copy(g)],
  ["5% of the seeds moved", 0.2, (r, g) => draw(disturb(r, g, 0.05))],
  ["10% of the seeds moved", 0.2, (r, g) => draw(disturb(r, g, 0.1))],
  ["25% of the seeds moved", 0.2, (r, g) => draw(disturb(r, g, 0.25))],
  ["cut, put back 0.2 mm off", 0.2, (_, g) => cut(draw(g), 0.2, 0.05)],
  ["cut, put back 0.4 mm off", 0.2, (_, g) => cut(draw(g), 0.4, 0.05)],
  ["another seal", 0.2, (r) => draw(scatter(r, "mustard"))],
];
type Result = { way: string; verdict: string; pictures: number; changed: number; jump: number };
type Packed = { why: string; error: number; results: Result[] };

function play(seed: number): Packed {
  const r = dice(seed);
  const grains = scatter(r, "mustard", 0.8 + 0.5 * r());
  const maker = new Maker(r);
  const label = draw(grains);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 30)) {
    made = maker.add(photograph(label, s, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  if (made.step !== "done") return { why: made.step === "stop" ? made.why : made.step, error: 0, results: [] };
  const { key, mark } = made.sealed;
  const results = WAYS.map(([way, hard, change, more]): Result => {
    const shown = change(r, grains);
    const checker = new Checker(mark, (k) => k === key);
    let [seen, pictures]: [Checked | null, number] = [null, 0];
    for (const s of sweep(r, hard, way === "another seal" ? 8 : 20)) {
      seen = checker.add(photograph(shown, { ...s, ...more }, r));
      pictures++;
      if (seen.verdict) break;
    }
    return { way, pictures, verdict: seen!.verdict ?? (seen!.key ? "unsure" : "no match"), changed: seen!.changed, jump: seen!.jump };
  });
  return { why: "", error: made.mm - (grains.reduce((n, g) => n + g.tall, 0) / grains.length) * 50, results };
}

if (!isMainThread) {
  for (const seed of workerData as number[]) parentPort!.postMessage(play(seed));
} else {
  const seals = Number(process.argv[2] ?? 24);
  const count = Math.min(8, Math.max(1, availableParallelism() - 2));
  const began = Date.now();
  const packed: Packed[] = [];
  await Promise.all(Array.from({ length: count }, (_, k) => new Promise<void>((done, fail) => {
    const seeds = Array.from({ length: seals }, (_, i) => 5000 + i).filter((_, i) => i % count === k);
    const worker = new Worker(new URL(import.meta.url), { workerData: seeds });
    worker.on("message", (m: Packed) => packed.push(m)).on("error", fail).on("exit", () => done());
  })));
  const range = (n: number[]) => { const s = [...n].sort((a, b) => a - b); return `${s[0].toFixed(2)} to ${s[s.length - 1].toFixed(2)}`; };
  const table = WAYS.map(([way]) => {
    const mine = packed.flatMap((p) => p.results.filter((r) => r.way === way));
    const verdicts: Record<string, number> = {};
    for (const r of mine) verdicts[r.verdict] = (verdicts[r.verdict] ?? 0) + 1;
    console.log(way.padEnd(28), String(mine.length).padStart(3), JSON.stringify(verdicts).padEnd(34), (mine.reduce((n, r) => n + r.pictures, 0) / mine.length).toFixed(1).padStart(5), "pictures; changed", range(mine.map((r) => r.changed)), "%; jump", range(mine.map((r) => r.jump)), "mm");
    return { way, seals: mine.length, verdicts };
  });
  const failed = packed.filter((p) => p.why);
  const off = packed.filter((p) => !p.why).map((p) => p.error);
  console.log(`not made: ${failed.length} of ${seals} ${failed.map((p) => p.why).join(" ")}; height off by ${range(off)} mm; ${((Date.now() - began) / 1000).toFixed(0)} s`);
  if (seals >= 24) writeFileSync(new URL("../docs/seal.json", import.meta.url), JSON.stringify(table, null, 2) + "\n");
}
