// Makes the film that goes with the project: it films the site, draws every picture, plays the music and writes
// video/baton.mp4. It needs a Mac with GarageBand, because the voice and the instruments come with those.
//
//   npm run studio:moves             once, before the first film: draws the 3D pictures, which takes some hours
//   npm run video                    films everything on a private chain on this computer, and makes the film
//   npm run video -- https://…       the same on the live site
//   npm run video -- 5 6             films only parts 5 and 6 again, and keeps the rest
//   npm run video -- film 5 6        only films these parts, and draws nothing. Without numbers: all of them
//   npm run video -- draw 5 6        the other way round: only draws them, from what was filmed before
//   npm run video -- join            only plays the music again, and joins what is there
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dice, draw as label, scatter } from "../../shared/seal/draw.ts";
import { Page } from "../../test/browser/chrome.ts";
import { filmOf } from "../../test/browser/film.ts";
import { setup } from "../../test/setup.ts";
import { loudness } from "./band.ts";
import { Camera, type Reel } from "./camera.ts";
import { TITLES } from "./film/story.ts";
import { clock, RATE } from "./film/time.ts";
import { factsOf, poster, Press, REELS, serve } from "./press.ts";
import { scenes, type Set } from "./scenes.ts";
import { layers, save, together } from "./sound.ts";
import { chapters, subtitles } from "./subtitles.ts";
import { all, CACHE, OUT, partOf, run, speak, tool } from "./voice.ts";

const args = process.argv.slice(2), live = args.find((a) => a.startsWith("http"))?.replace(/\/+$/, "");
const every = Object.keys(scenes).map(Number), chosen = args.map(Number).filter((n) => scenes[n]), parts = chosen.length ? chosen : every;
const SITE = `${REELS}/site.json`, PICTURES = `${CACHE}/pictures`, [LANES, PRESSES] = [2, 5];
type Site = { live: boolean; links: string[] };
const site = () => JSON.parse(readFileSync(SITE, "utf8")) as Site, reelOf = (n: number) => JSON.parse(readFileSync(`${REELS}/${n}/reel.json`, "utf8")) as Reel;
const pictures = (n: number) => Array.from({ length: Math.round(reelOf(n).seconds * RATE) }, (_, k) => `${PICTURES}/${n}/${String(k).padStart(5, "0")}.jpg`);
const since = (from: number) => `${((Date.now() - from) / 1000).toFixed(0)} s`;
process.setMaxListeners(0); // every browser wants to know when this ends

async function film() {
  const sounds = new Map(await Promise.all(all.filter((l) => parts.includes(partOf(l))).map(async (l) => [l, await speak(l)] as const)));
  const mine = [...sounds.values()].filter((s) => s.own).length;
  console.log(mine === sounds.size ? "Every sentence is in your own voice." : `${mine} of ${sounds.size} sentences are in your own voice. A computer says the others.`);
  const env = live ? null : await setup(8797, { pages: true }), net = live && await (await fetch(`${live}/api/config`)).json() as { baton: string };
  if (live) Page.patience = 60; // a public network has slow moments
  mkdirSync(REELS, { recursive: true });
  const links = [
    // Nobody else can open a site on this computer, so it is not in the last picture.
    ...(net && new URL(live!).hostname !== "localhost" ? [new URL(live!).host] : []),
    execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim().replace(/^https:\/\/|\.git$/g, ""), ...(net ? [net.baton] : []),
  ];
  writeFileSync(SITE, JSON.stringify({ live: !!live, links } satisfies Site));
  const set: Set = { url: live ?? env!.url, live: !!live, skip: async (s) => { if (env) await env.chain.until((await env.chain.now()) + s); } };
  // The phones at the door look at a seal that a computer drew, because there is no table here.
  const seal = `${CACHE}/seal.y4m`, roll = dice(7);
  if (parts.includes(4)) filmOf(label(scatter(roll, "mustard")), seal, roll, { pictures: 40, all: true });
  const one = async (n: number, again = true): Promise<void> => {
    const from = Date.now(), cam = new Camera(`${REELS}/${n}`, (l) => sounds.get(l)!, n === 4 ? seal : undefined);
    try {
      await cam.start();
      await scenes[n](cam, set);
      console.log(`part ${n}: ${(await cam.stop(n)).seconds.toFixed(1)} s, filmed in ${since(from)}`);
    } catch (e) {
      cam.chrome.stop();
      console.error(`part ${n} did not work${again ? ", so it is filmed once more" : ""}: ${(e as Error).message}`);
      if (again) return one(n, false);
      process.exitCode = 1;
    }
  };
  // Two at a time, the longest first. More of them would make the pictures jump.
  const long = (n: number) => [...sounds].reduce((sum, [l, s]) => sum + (partOf(l) === n ? s.seconds : 0), 0), queue = [...parts].sort((a, b) => long(b) - long(a));
  await Promise.all(Array.from({ length: LANES }, async () => { for (let n; (n = queue.shift()); ) await one(n); }));
  env?.stop();
}

const facts = () => factsOf(site().links, site().live), played = new Map<number, ReturnType<typeof layers>>();
/** The voice, the music and the sounds of a part. */
function play(n: number) {
  if (!played.has(n)) played.set(n, layers(reelOf(n), facts()));
  return played.get(n)!;
}

async function draw() {
  parts.forEach(play); // a mistake in the sounds shows now, and not only when everything is drawn
  const url = await serve(facts()), from = Date.now();
  const jobs = parts.flatMap((part) => {
    rmSync(`${PICTURES}/${part}`, { recursive: true, force: true });
    mkdirSync(`${PICTURES}/${part}`, { recursive: true });
    const files = pictures(part);
    return Array.from({ length: Math.ceil(files.length / 90) }, (_, k) => ({ part, first: k * 90, files: files.slice(k * 90, (k + 1) * 90) }));
  });
  const count = jobs.reduce((sum, j) => sum + j.files.length, 0);
  let done = 0, told = 0;
  await Promise.all(Array.from({ length: PRESSES }, async () => {
    const press = new Press();
    for (let at = 0, job; (job = jobs.shift()); at = job.part) {
      if (!at) await press.open(url, job.part);
      else if (at !== job.part) await press.turn(url, job.part);
      for (const [k, file] of job.files.entries()) {
        await press.shoot((job.first + k) / RATE, file);
        if (Math.floor((++done / count) * 10) > told) console.log(`${++told * 10} % of ${count} pictures drawn, after ${since(from)}`);
      }
    }
    press.stop();
  }));
}

async function join() {
  const missing = every.filter((n) => !existsSync(`${REELS}/${n}/reel.json`) || pictures(n).some((f) => !existsSync(f)));
  if (missing.length) return void console.log(`These parts are not there yet: ${missing.join(", ")}.`);
  const reels = every.map(reelOf), from = Date.now(), { all: sound } = together(every.map(play));
  save(`${CACHE}/baton.wav`, sound);
  writeFileSync(`${CACHE}/baton.txt`, every.flatMap(pictures).join("\n"));
  await run(await tool("movie"), [`${OUT}/baton.mp4`, `${CACHE}/baton.wav`, `${CACHE}/baton.txt`, String(RATE), "10"]);
  for (const f of readdirSync(OUT)) if (f.startsWith("baton.mp4.")) rmSync(`${OUT}/${f}`); // macOS leaves its working copy behind, and that is as big as the film
  writeFileSync(`${OUT}/baton.vtt`, subtitles(reels));
  writeFileSync(`${OUT}/chapters.txt`, chapters(reels));
  const seconds = reels.reduce((sum, r) => sum + r.seconds, 0);
  const still = `${CACHE}/moves/opening/0124.jpg`;
  await poster(still, "docs/images/film.jpg", TITLES[1], `Watch the video, ${clock(seconds)}`);
  await poster(still, `${OUT}/cover.jpg`, TITLES[1]); // for the place where the film is shown
  console.log(`${OUT}/baton.mp4: ${clock(seconds)} minutes, ${(statSync(`${OUT}/baton.mp4`).size / 1e6).toFixed(0)} MB, ${loudness(sound).all.toFixed(1)} LUFS, written in ${since(from)}`);
  if (seconds > 300) console.log("That is too long. The rules allow five minutes at most.");
}

if (!args.includes("draw") && !args.includes("join")) await film();
if (!process.exitCode && !args.includes("film") && !args.includes("join")) await draw();
if (!process.exitCode && !args.includes("film")) await join();
process.exit();
