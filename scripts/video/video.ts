// Films the site for the video that goes with the project, and joins the parts into video/baton.mp4.
//
//   npm run video                    on a private chain on this computer
//   npm run video -- https://…       on the live site. A site on this computer will do, if it runs on a public network
//   npm run video -- 5 6             only parts 5 and 6, and the rest as it was
//   npm run video -- without 6       leaves part 6 out, if the video gets too long
//   npm run video -- join            films nothing, and only joins what is there
//
// Your own films go into video/own. 2.mov takes the place of part 2, with the sentences of that part
// over it. So do 2a.mov, 2b.mov and so on, one for each sentence. 2-sound.mov takes its place as well,
// but keeps its own sound, and so does 3+.mov, which comes after part 3.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dice, draw, scatter } from "../../shared/seal/draw.ts";
import { Page } from "../../test/browser/chrome.ts";
import { filmOf } from "../../test/browser/film.ts";
import { setup } from "../../test/setup.ts";
import { Camera } from "./camera.ts";
import type { Line } from "./lines.ts";
import { BAND } from "./overlay.ts";
import { scenes, yours, type Clip, type Set } from "./scenes.ts";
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
const quiet = (n: number) => readdirSync(`${OUT}/own`)
  .filter((f) => new RegExp(`^${n}[a-z]?\\.\\w+$`, "i").test(f)).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
const parts = args.includes("join") ? [] : chosen.length ? chosen : every.filter((n) => !own(`${n}-sound`));

const needed = all.filter((l) => parts.includes(partOf(l)));
const sounds = new Map(await Promise.all(needed.map(async (l) => [l, await speak(l)] as const)));
const mine = [...sounds.values()].filter((s) => s.own).length;
if (parts.length) console.log(mine === needed.length ? "Every sentence is in your own voice." : `${mine} of ${needed.length} sentences are in your own voice. A computer says the others.`);

const env = live || !parts.length ? null : await setup(8797, { pages: true });
const net = live && await (await fetch(`${live}/api/config`)).json() as { name: string; baton: string };
if (live) Page.patience = 60; // a public network has slow moments
const set: Set = {
  url: live ?? env?.url ?? "", live: !!live,
  skip: async (s) => { if (env) await env.chain.until((await env.chain.now()) + s); },
  links: [
    // Nobody else can open a site on this computer, so it is not in the last picture.
    ...(net && new URL(live!).hostname !== "localhost" ? [new URL(live!).host] : []),
    ...(net ? [`The contract on ${net.name}:`, net.baton] : []),
    execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim().replace(/^https:\/\/|\.git$/g, ""),
  ],
};
// The phones at the door look at a seal that a computer drew, because there is no table here.
const SEAL = `${CACHE}/seal.y4m`;
if (parts.includes(4) && !quiet(4).length) {
  const roll = dice(7);
  filmOf(draw(scatter(roll, "mustard")), SEAL, roll, { pictures: 40, all: true });
}

/** A page that shows nothing but your own films, turned and sized like the others. */
async function stage(n: number, films: string[]) {
  await made;
  const lines = needed.filter((l) => partOf(l) === n);
  // The letter of a film says with which sentence it begins. It goes on until the next one.
  const first = films.map((f, k) => (k && f.toLowerCase().charCodeAt(1) - 97) || 0);
  const clips: Clip[] = await Promise.all(films.map(async (film, k) => ({
    seconds: Number((await run(`${CACHE}/join`, [`${CACHE}/own-${n}-${k}.mp4`, `${OUT}/own/${film}`])).stdout),
    lines: lines.slice(first[k], first[k + 1]),
  })));
  // Chrome shows films a little too light on a Mac. We measured by how much, and the filter takes it back.
  const darker = ["R", "G", "B"].map((c) => `<feFunc${c} type="gamma" exponent="1.15"/>`).join("");
  const page = `${CACHE}/own-${n}.html`;
  writeFileSync(page, `<!doctype html><title>Your films</title>
<style>body { margin: 0; background: #0a3a2d; } video { width: 100vw; height: calc(100vh - ${BAND}px); filter: url(#true); } svg { position: absolute; }</style>
<svg width="0" height="0"><filter id="true" color-interpolation-filters="sRGB"><feComponentTransfer>${darker}</feComponentTransfer></filter></svg>
${films.map((_, k) => `<video muted preload="auto" src="own-${n}-${k}.mp4"></video>`).join("")}
<script>
  const all = [...document.querySelectorAll("video")];
  const show = (k) => { all.forEach((v, i) => { v.style.display = i === k ? "block" : "none"; }); return all[k]; };
</script>`);
  return yours(pathToFileURL(page).href, clips);
}

async function make(n: number, again = true): Promise<void> {
  const from = Date.now();
  const films = quiet(n);
  const cam = new Camera((l: Line) => sounds.get(l)!, n === 4 && !films.length ? SEAL : undefined);
  try {
    await cam.start();
    await (films.length ? await stage(n, films) : scenes[n])(cam, set);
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
const films = every.flatMap((n) => [own(`${n}-sound`) ?? `${OUT}/${n}.mp4`, own(`${n}+`)]).filter((f): f is string => !!f);
if (!process.exitCode && films.every((f) => existsSync(f))) {
  const seconds = Math.round(Number((await run(`${CACHE}/join`, [`${OUT}/baton.mp4`, ...films])).stdout));
  console.log(`${OUT}/baton.mp4: ${Math.floor(seconds / 60)} min ${seconds % 60} s`);
  if (seconds > 300) console.log("That is too long. The rules allow five minutes at most.");
}
process.exit();
