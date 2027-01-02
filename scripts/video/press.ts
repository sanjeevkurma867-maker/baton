// Draws the pictures of the film. A page shows one moment after the other, several browsers work at the same time,
// and each of them takes a picture of every moment it was given.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import react from "@vitejs/plugin-react";
import { privateKeyToAccount } from "viem/accounts";
import { build } from "vite";
import { dice, draw, photograph, scatter, sweep } from "../../shared/seal/draw.ts";
import { Maker, type Making } from "../../shared/seal/seal.ts";
import { Chrome, type Page } from "../../test/browser/chrome.ts";
import type { Facts } from "./film/story.ts";
import { CACHE } from "./voice.ts";

export const REELS = `${CACHE}/reels`;
const MOVES = `${CACHE}/moves`, PAGE = `${CACHE}/film-page`;
const KINDS: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".woff2": "font/woff2" };

/** The key that the seeds of the 3D shot make. The phones would find the same one. */
function key() {
  const grains = scatter(dice(11), "mustard", 0.9), r = dice(5), maker = new Maker(r), label = draw(grains);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 40)) if ((made = maker.add(photograph(label, s, r))).step === "done") break;
  if (made.step !== "done") throw new Error("No key came out of these seeds.");
  return privateKeyToAccount(made.sealed.key).address;
}

const moving = (shot: string, n: number) => join(MOVES, shot, `${String(n).padStart(4, "0")}.jpg`);
/** While a 3D shot is not finished, the picture before has to do. Then everything that is drawn over it has to wait too. */
function shown(shot: string, n: number) {
  for (let k = n; k >= 0 && n - k < 40; k--) if (existsSync(moving(shot, k))) return k;
  return n;
}

export function factsOf(links: string[], live: boolean): Facts {
  const code = readFileSync("contracts/src/Baton.sol", "utf8").split("\n"), from = code.findIndex((l) => l.includes("function _checkSignatures")), to = code.indexOf("    }", from);
  const gas = JSON.parse(readFileSync("docs/gas.json", "utf8")) as Record<string, number>;
  const shots = readdirSync(MOVES).filter((name) => existsSync(join(MOVES, name, "0000.jpg")));
  return {
    key: key(), links, live,
    lines: code.slice(from, to + 1).map((text, k): [number, string] => [from + k + 1, text.slice(4)]).filter(([, text]) => !/Hashes\.WRONG|block\.timestamp/.test(text)),
    gas: ["Buyer pays into the contract", "Buyer's signature is recorded", "Final payout after the return window"].map((name) => [name, gas[name]]),
    marks: Object.fromEntries(shots.filter((name) => existsSync(join(MOVES, name, "marks.json"))).map((name) => [name, (JSON.parse(readFileSync(join(MOVES, name, "marks.json"), "utf8")) as [number, number][][]).map((_, n, all) => all[shown(name, n)])])),
    frames: Object.fromEntries(shots.map((name) => [name, Math.max(...readdirSync(join(MOVES, name)).map((f) => parseInt(f)).filter((n) => n >= 0)) + 1])),
  };
}

/** Builds the page, and gives it everything it asks for. */
export async function serve(facts: Facts): Promise<string> {
  await build({ configFile: false, logLevel: "warn", root: "scripts/video/film", plugins: [react()], build: { outDir: join(process.cwd(), PAGE), emptyOutDir: true, target: "esnext", assetsInlineLimit: 0, chunkSizeWarningLimit: 3000 } });
  const text = JSON.stringify(facts);
  const server = createServer((ask, answer) => {
    const name = decodeURIComponent(new URL(ask.url!, "http://film").pathname);
    const [, shot, n] = name.match(/^\/moves\/([a-z]+)\/(\d+)\.jpg$/) ?? [];
    const file = name.startsWith("/reels/") ? join(REELS, name.slice(7)) : shot ? moving(shot, shown(shot, Number(n))) : name.startsWith("/art/") ? join("web/public", name) : join(PAGE, name === "/" ? "index.html" : name);
    if (name === "/facts.json") return void answer.writeHead(200, { "content-type": "application/json" }).end(text);
    if (!existsSync(file)) return void answer.writeHead(404).end();
    answer.writeHead(200, { "content-type": KINDS[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** A browser that shows one part of the film. `sharp` is how many dots it has for each of the 1920. */
export class Press {
  private readonly chrome = new Chrome();
  private page!: Page;
  async open(url: string, part: number, sharp = 4 / 3) {
    await this.chrome.start();
    this.page = await this.chrome.device("about:blank");
    await this.page.ask("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: sharp, mobile: false });
    await this.turn(url, part);
    return this;
  }
  /** Goes on with another part. */
  async turn(url: string, part: number) {
    await this.page.ask("Page.navigate", { url: `${url}/?part=${part}` });
    for (const end = Date.now() + 40_000; !(await this.page.run<boolean>(`document.documentElement.dataset.ready === "yes" && location.search === "?part=${part}"`).catch(() => false)); await new Promise((r) => setTimeout(r, 60))) {
      if (this.page.errors.length || Date.now() > end) throw new Error(this.page.errors.join("\n") || "The film page did not open.");
    }
  }
  async shoot(t: number, file: string, quality = 95) {
    await this.page.run(`seek(${t})`);
    const { data } = await this.page.ask<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality, optimizeForSpeed: true });
    writeFileSync(file, data, "base64");
  }
  stop = () => this.chrome.stop();
}

/** A 3D picture of the film with a button on it, for people who read about the project and have not seen the film yet. */
export async function poster(still: string, to: string, question: string, button?: string) {
  const chrome = await new Chrome().start(), page = await chrome.device("about:blank"), font = readFileSync("node_modules/@fontsource-variable/anek-latin/files/anek-latin-latin-wght-normal.woff2", "base64");
  await page.ask("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1.25, mobile: false });
  await page.run(`document.documentElement.innerHTML = ${JSON.stringify(`<style>
    @font-face { font-family: Anek; src: url(data:font/woff2;base64,${font}); font-weight: 100 800; }
    body { margin: 0; font-family: Anek; } img { display: block; width: 1280px; height: 720px; }
    section { position: absolute; inset: 0; background: linear-gradient(rgb(3 26 20 / 0.94), rgb(3 26 20 / 0.72) 24%, transparent 46%, transparent 62%, rgb(3 26 20 / 0.8)); }
    h1 { position: absolute; left: 0; right: 0; top: 44px; margin: 0; text-align: center; color: #fff; font-size: 104px; line-height: 1; font-weight: 740; letter-spacing: -0.036em; }
    div { position: absolute; left: 50%; bottom: 44px; transform: translateX(-50%); display: flex; align-items: center; gap: 20px; padding: 13px 40px 13px 13px; border-radius: 60px; background: #f6c217; color: #0a3a2d; font-size: 37px; line-height: 1; font-weight: 720; letter-spacing: -0.015em; white-space: nowrap; box-shadow: 0 18px 50px rgb(2 20 14 / 0.6); }
    span { padding-top: 5px; }
    p { position: absolute; left: 48px; bottom: 30px; margin: 0; display: flex; align-items: center; gap: 20px; color: #fff; font-size: 74px; line-height: 1; font-weight: 760; letter-spacing: -0.042em; }
  </style><img src="data:image/jpeg;base64,${readFileSync(still, "base64")}"><section></section><h1>${question}</h1>${button ? `<div><svg width="74" height="74" viewBox="0 0 74 74"><circle cx="37" cy="37" r="37" fill="#0a3a2d"/><path d="M29 22.5v29a2 2 0 0 0 3 1.7l24-14.5a2 2 0 0 0 0-3.4L32 20.8a2 2 0 0 0-3 1.7z" fill="#f6c217"/></svg><span>${button}</span></div>` : `<p><svg width="120" viewBox="0 0 120 34" style="overflow: visible; transform: rotate(-14deg)"><rect width="120" height="34" rx="17" fill="#f6c217"/><path d="M44 0h32v34H44z" fill="#fff"/></svg>Baton</p>`}`)}; Promise.all([document.fonts.load("720 37px Anek"), ...[...document.images].map((i) => i.decode())]).then(() => 1)`);
  const { data } = await page.ask<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: 86 });
  writeFileSync(to, data, "base64");
  chrome.stop();
}

if (import.meta.main) {
  // npm run video:look -- 5 12.5 13 14    shows single moments of a part that has been filmed
  const [part, ...times] = process.argv.slice(2).map(Number), out = process.env.OUT ?? `${CACHE}/look`;
  mkdirSync(out, { recursive: true });
  const url = await serve(factsOf(["baton-dapp.onrender.com", "github.com/sanjeevkurma867-maker/baton", "0x175913daa86826e394a2a4973ca266ed49f439a2"], true));
  const press = await new Press().open(url, part, 1);
  const began = Date.now();
  for (const t of times) await press.shoot(t, join(out, `${part}-${t.toFixed(2).padStart(6, "0")}.jpg`), 90);
  console.log(`${times.length} pictures, ${((Date.now() - began) / times.length).toFixed(0)} ms each`);
  press.stop();
  process.exit(0);
}
