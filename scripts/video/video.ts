// Films the site for the video that goes with the project, and joins the parts into video/baton.mp4.
//
//   npm run video                    on a private chain on this computer
//   npm run video -- https://…       on the live site
//   npm run video -- 5 6             only parts 5 and 6, and the rest as it was
//   npm run video -- without 6       leaves part 6 out, if the video gets too long
//   npm run video -- join            films nothing, and only joins what is there
//
// Your own films go into video/own. 2.mov takes the place of part 2, and 3+.mov comes after part 3.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dice, draw, scatter } from "../../shared/seal/draw.ts";
import { filmOf } from "../../test/browser/film.ts";
import { setup } from "../../test/setup.ts";
import { Camera } from "./camera.ts";
import type { Line } from "./lines.ts";
import { scenes, type Set } from "./scenes.ts";
import { all, OUT, partOf, run, speak } from "./voice.ts";

const CACHE = "node_modules/.cache";
mkdirSync(CACHE, { recursive: true });
/** Two small programs that a Mac can run. They are made once, and again when they change. */
const made = Promise.all(["movie", "join"].map(async (name) => {
  const [from, to] = [`scripts/video/${name}.swift`, `${CACHE}/${name}`];
  if (!existsSync(to) || statSync(to).mtimeMs < statSync(from).mtimeMs) await run("swiftc", ["-suppress-warnings", "-O", from, "-o", to]);
}));
const args = process.argv.slice(2);
const live = args.find((a) => a.startsWith("http"))?.replace(/\/+$/, "");
const numbers = (from: string[]) => from.map(Number).filter((n) => scenes[n]);
const end = args.includes("without") ? args.indexOf("without") : args.length;
const [chosen, out] = [numbers(args.slice(0, end)), numbers(args.slice(end))];
const every = Object.keys(scenes).map(Number).filter((n) => !out.includes(n));
process.setMaxListeners(0); // every browser wants to know when this ends

mkdirSync(`${OUT}/own`, { recursive: true });
const own = (name: string) => readdirSync(`${OUT}/own`).filter((f) => f.replace(/\.\w+$/, "") === name).map((f) => `${OUT}/own/${f}`)[0];
const parts = args.includes("join") ? [] : chosen.length ? chosen : every.filter((n) => !own(String(n)));

const needed = all.filter((l) => parts.includes(partOf(l)));
const sounds = new Map(await Promise.all(needed.map(async (l) => [l, await speak(l)] as const)));
const mine = [...sounds.values()].filter((s) => s.own).length;
if (parts.length) console.log(mine === needed.length ? "Every sentence is in your own voice." : `${mine} of ${needed.length} sentences are in your own voice. A computer says the others.`);

const env = live || !parts.length ? null : await setup(8797, { pages: true });
const net = live && await (await fetch(`${live}/api/config`)).json() as { name: string; baton: string };
const set: Set = {
  url: live ?? env?.url ?? "", live: !!live,
  skip: async (s) => { if (env) await env.chain.until((await env.chain.now()) + s); },
  links: [
    ...(net ? [new URL(live!).host, `${net.name}: ${net.baton}`] : []),
    execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim().replace(/^https:\/\/|\.git$/g, ""),
  ],
};
// The phones at the door look at a seal that a computer drew, because there is no table here.
const SEAL = `${CACHE}/seal.y4m`;
if (parts.includes(4)) {
  const roll = dice(7);
  filmOf(draw(scatter(roll, "mustard")), SEAL, roll, { pictures: 40 });
}

async function make(n: number, again = true): Promise<void> {
  const from = Date.now();
  const cam = new Camera((l: Line) => sounds.get(l)!, n === 4 ? SEAL : undefined);
  try {
    await cam.start();
    await scenes[n](cam, set);
    const reel = await cam.stop();
    await made;
    const list = `${CACHE}/reel-${n}.json`;
    writeFileSync(list, JSON.stringify(reel));
    await run(`${CACHE}/movie`, [list, `${OUT}/${n}.mp4`]);
    rmSync(list);
    console.log(`part ${n}: ${reel.seconds.toFixed(0)} s, made in ${((Date.now() - from) / 1000).toFixed(0)} s`);
  } catch (e) {
    cam.chrome.stop();
    console.error(`part ${n} did not work${again ? ", so it is filmed once more" : ""}: ${(e as Error).message}`);
    if (again) return make(n, false);
    process.exitCode = 1;
  }
}
// Three at a time, the longest first. More of them would make the pictures jump.
const long = (n: number) => needed.filter((l) => partOf(l) === n).reduce((sum, l) => sum + sounds.get(l)!.seconds, 0);
const queue = [...parts].sort((a, b) => long(b) - long(a));
await Promise.all([0, 1, 2].map(async () => { for (let n; (n = queue.shift()); ) await make(n); }));
env?.stop();

await made;
const films = every.flatMap((n) => [own(String(n)) ?? `${OUT}/${n}.mp4`, own(`${n}+`)]).filter((f): f is string => !!f);
if (!process.exitCode && films.every((f) => existsSync(f))) {
  const seconds = Number((await run(`${CACHE}/join`, [`${OUT}/baton.mp4`, ...films])).stdout);
  console.log(`${OUT}/baton.mp4: ${Math.floor(seconds / 60)} min ${seconds % 60} s`);
  if (seconds > 300) console.log("That is too long. The rules allow five minutes at most.");
}
process.exit();
