// Films pages in a real browser, and writes down what happens and where. The pages are not sped up or made up:
// every click is a click. Long waits are cut out, and the film says so. Pointer, words and camera moves come later,
// in the folder next to this file, and never touch what was filmed.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chrome, type Page, type Reply } from "../../test/browser/chrome.ts";
import { LEAD, RATE, TAIL } from "./film/time.ts";
import type { Line } from "./lines.ts";
import type { Sound } from "./voice.ts";

/** The size of the page, and how many dots the film has for each of its own. */
export const [WIDTH, HEIGHT, SHARP] = [1280, 720, 2];
export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const js = JSON.stringify;

export type Box = { x: number; y: number; width: number; height: number };
/** What happened on the screen, in seconds of the film. `k` is the screen it happened on, when there are several. */
export type Act = { at: number; k?: number } & (
  | { do: "move"; x: number; y: number; ms: number } | { do: "press" } | { do: "tap"; x: number; y: number } | { do: "rest" }
  | { do: "ring"; box: Box | null } | { do: "look"; box: Box | null; zoom?: number } | { do: "scroll" } | { do: "cut" } | { do: "turn"; to: number } | { do: "note"; words: string } | { do: "address"; url: string }
  | { do: "stamp"; words: string } | { do: "sound"; what: "yes" | "no" | "money" }
);
export type Track = { title: string; phone: boolean; width: number; height: number; pictures: { at: number; file: string }[] };
/** A sentence, when it begins, and its words. */
export type Said = { line: Line; at: number } & Sound;
export type Reel = { part: number; seconds: number; tracks: Track[]; acts: Act[]; says: Said[] };
/** Another page that is filmed at the same time. `width` and `height` are its own dots. */
export type Screen = { page: Page; title: string; phone: boolean; width: number; height: number };
type Spot = Box & { top: number; bar: number };

/** Where something is on a page: all that a CSS selector finds, or the first button or link that starts with these words. */
const spot = (page: Page, what: string, seconds = 10) => page.run<Spot>(`(async () => {
  const what = ${js(what)};
  const find = () => {
    if (/^[.#\\[]/.test(what)) return [...document.querySelectorAll(what)];
    const all = [...document.querySelectorAll("button, a, label, summary")].filter((e) => e.checkVisibility() && !e.disabled);
    return [all.find((e) => e.innerText.trim() === what) ?? all.find((e) => e.innerText.trim().startsWith(what))].filter(Boolean);
  };
  for (const end = Date.now() + ${seconds * 1000}; ; await new Promise((r) => setTimeout(r, 80))) {
    const all = find().map((e) => e.getBoundingClientRect());
    if (all.length) {
      const [x, y] = [Math.min(...all.map((r) => r.left)), Math.min(...all.map((r) => r.top))];
      // How much of the top is covered by the menu, which stays there when the page moves.
      const bar = [...document.querySelectorAll(".top, .jump")].reduce((sum, e) => sum + e.offsetHeight, 0);
      return { x, y, width: Math.max(...all.map((r) => r.right)) - x, height: Math.max(...all.map((r) => r.bottom)) - y, top: y + scrollY, bar };
    }
    if (Date.now() > end) throw new Error("There is no " + what + " on the page:\\n" + document.body.innerText);
  }
})()`);
const click = async (page: Page, x: number, y: number) => {
  for (const type of ["mousePressed", "mouseReleased"]) await page.ask("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};
/** Scrolls softly, and hides the bar at the side. */
const helper = `addEventListener("DOMContentLoaded", () => {
  const css = new CSSStyleSheet();
  css.replaceSync("html { scroll-behavior: auto !important; scrollbar-width: none; }");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
});
window.glide = (y) => new Promise((done) => {
  const from = scrollY, to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight)), ms = 420 + Math.abs(to - from) * 0.4, began = performance.now();
  if (Math.abs(to - from) < 1) return done(false);
  const step = (now) => {
    const t = Math.min(1, Math.max(0, now - began) / ms);
    scrollTo(0, from + (to - from) * (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2));
    t < 1 ? requestAnimationFrame(step) : done(true);
  };
  requestAnimationFrame(step);
});`;

export class Camera {
  readonly chrome: Chrome;
  page!: Page;
  private readonly voice: (line: Line) => Sound;
  private readonly folder: string;
  private readonly screens: Screen[] = [];
  private readonly files: { at: number; file: string }[][] = [];
  private readonly acts: { at: number; act: Record<string, unknown> }[] = [];
  private readonly said: { at: number; line: Line }[] = [];
  /** Waits that are not in the film, and sentences that are in the film while nothing is filmed. */
  private readonly cuts: { from: number; to: number }[] = [];
  private readonly holes: { at: number; seconds: number }[] = [];
  private from = 0;
  private hand = { x: WIDTH * 0.72, y: HEIGHT + 30 };
  private address = "";

  /** `folder` is where the pictures go, and `film` is what the phones' cameras see. */
  constructor(folder: string, voice: (line: Line) => Sound, film?: string) {
    this.voice = voice;
    this.folder = folder;
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    this.chrome = new Chrome(film, SHARP);
    const keep = this.chrome.hear;
    this.chrome.hear = (m) => (m.method === "Page.screencastFrame" ? this.picture(m) : keep(m));
  }
  private picture({ params, sessionId }: Reply) {
    const { data, metadata, sessionId: number } = params as { data: string; metadata: { timestamp: number }; sessionId: number };
    void this.chrome.ask("Page.screencastFrameAck", { sessionId: number }, sessionId).catch(() => {});
    const k = this.screens.findIndex((s) => s.page.session === sessionId);
    if (k < 0) return;
    const file = `${k}-${String(this.files[k].length).padStart(5, "0")}.jpg`;
    writeFileSync(join(this.folder, file), data, "base64");
    this.files[k].push({ at: metadata.timestamp, file });
  }

  start = () => this.chrome.start();
  async open(url: string) {
    this.page = await this.chrome.device("about:blank");
    await this.page.ask("Emulation.setDeviceMetricsOverride", { width: WIDTH * SHARP, height: HEIGHT * SHARP, deviceScaleFactor: 1, mobile: false });
    await this.page.ask("Page.addScriptToEvaluateOnNewDocument", { source: helper });
    await this.page.ask("Page.navigate", { url });
  }

  /** Starts to film the page, or several screens at once. */
  async roll(screens: Screen[] = [{ page: this.page, title: "", phone: false, width: WIDTH, height: HEIGHT }]) {
    for (const { page, width, height } of screens) {
      await page.ask("Emulation.setDeviceMetricsOverride", { width: width * SHARP, height: height * SHARP, deviceScaleFactor: 1, mobile: false });
      await page.run("document.fonts.ready.then(() => true)");
    }
    await pause(400);
    for (const s of screens) {
      this.screens.push(s);
      this.files.push([]);
      await s.page.ask("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: s.width * SHARP, maxHeight: s.height * SHARP });
    }
    await pause(300);
    this.from = Date.now() / 1000;
    await this.where();
  }

  private do(act: Record<string, unknown>) { this.acts.push({ at: Date.now() / 1000, act }); }
  /** Writes down which page this is, whenever it is another one. */
  private async where() {
    const url = await this.page.run<string>("location.host + location.pathname + location.hash").catch(() => this.address), other = url !== this.address;
    if (other) this.do({ do: "address", url });
    this.address = url;
    return other;
  }

  /** A sentence over pictures that do not come from the site. Nothing is filmed in the meantime. */
  tell(line: Line, after = 300, before = 0) {
    const at = Date.now() / 1000, { seconds } = this.voice(line);
    if (before) this.holes.push({ at: at - 0.0002, seconds: before / 1000 });
    this.said.push({ at: at - 0.0001, line });
    this.holes.push({ at, seconds: seconds + after / 1000 });
    return pause(5);
  }

  /**
   * Says something. It is done when the voice is. `meanwhile` are things to do while it speaks, each at its
   * own moment: 0 is the beginning of the sentence and 1 is the end.
   */
  async say(line: Line, meanwhile: [at: number, act: () => unknown][] = [], after = 300) {
    const { seconds } = this.voice(line), from = Date.now(), cut = this.gone();
    // What is cut out in the meantime does not count, because the voice goes on without it.
    const until = (ms: number) => pause(Math.max(0, from + ms + (this.gone() - cut) * 1000 - Date.now()));
    this.said.push({ at: from / 1000, line });
    for (const [at, act] of meanwhile) {
      await until(at * seconds * 1000);
      await act();
    }
    await until(seconds * 1000 + after);
  }

  /** How many seconds have been cut out so far, or before a moment. */
  private gone = (before = Infinity) => this.cuts.reduce((sum, c) => sum + Math.max(0, Math.min(before, c.to) - c.from), 0);

  /** Leaves out whatever happens in here, except for the very end of it. `quiet` is for waits that nobody has to know about. */
  async cut(wait: () => Promise<unknown>, quiet = false) {
    const from = Date.now() / 1000 + 0.3;
    this.do({ do: "rest" });
    await wait();
    const to = Date.now() / 1000;
    if (to <= from) return;
    this.cuts.push({ from, to });
    if (!quiet) this.acts.push({ at: from, act: { do: "cut" } });
    await this.where();
  }

  /** Scrolls until this is below the menu, with `edge` dots above it, or in the middle of what is left. */
  async scroll(what: string, edge?: number) {
    const r = await spot(this.page, what), free = HEIGHT - r.bar;
    this.do({ do: "scroll" });
    await this.page.run(`glide(${r.top - r.bar - (edge ?? Math.max(16, (free - r.height) / 2))})`);
  }
  /** Scrolls no further than it has to, so that people keep seeing where they are. */
  private async inView(what: string, seconds?: number) {
    const edge = 40, r = await spot(this.page, what, seconds), free = HEIGHT - r.bar;
    if (r.height > free - 2 * edge) {
      if (r.y >= r.bar && r.y + r.height <= HEIGHT) return r;
      await this.scroll(what);
    } else if (r.y < r.bar + 8) await this.scroll(what, edge);
    else if (r.y + r.height > HEIGHT - edge) await this.scroll(what, free - r.height - edge * 1.5);
    else return r;
    return spot(this.page, what);
  }
  private box = ({ x, y, width, height }: Spot): Box => ({ x, y, width, height });

  /** Moves the pointer onto something. On a button it stays near the end, so that the words can be read. */
  async point(what: string, [right, down] = [0.88, 0.7], seconds?: number) {
    const r = await this.inView(what, seconds), [x, y] = [r.x + r.width * right, r.y + r.height * down];
    const ms = Math.round(300 + Math.hypot(x - this.hand.x, y - this.hand.y) * 0.62);
    this.do({ do: "look", box: this.box(r), zoom: 1.24 });
    this.do({ do: "move", x, y, ms });
    this.hand = { x, y };
    await pause(ms);
    await this.page.ask("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    return [x, y] as const;
  }
  async press(what: string, seconds?: number) {
    const [x, y] = await this.point(what, undefined, seconds);
    await pause(90);
    this.do({ do: "press" });
    await pause(60);
    await this.page.run("void (window.old = document.querySelector('main > *'))");
    const at = Date.now() / 1000;
    await click(this.page, x, y);
    if (await this.where()) this.turn(at);
  }
  /** The old page goes over into the new one. What the site shows while it gets the new page is left out. */
  private turn(at: number) {
    const act = { do: "turn", to: at };
    this.acts.push({ at, act });
    const ready = `(async () => {
      const busy = () => old.isConnected || document.querySelector(".waiting") || document.getAnimations().some((a) => a.animationName === "appear" && a.playState === "running");
      do await new Promise((r) => setTimeout(r, 30)); while (busy());
    })()`;
    void this.page.run(ready).then(() => { act.to = Date.now() / 1000; }).catch(() => {});
  }
  /** Goes closer to something, or back to the whole page. */
  async look(what?: string, zoom?: number) { this.do({ do: "look", box: what ? this.box(await this.inView(what)) : null, zoom }); }
  /** Lights up one thing and goes closer to it, or stops that. `room` is how far the edge stays away. */
  async ring(what?: string, room = 10, zoom?: number) {
    const r = what && await this.inView(what);
    const box = r ? { x: r.x - 10, y: r.y - room, width: r.width + 20, height: r.height + 2 * room } : null;
    this.do({ do: "ring", box });
    this.do({ do: "look", box, zoom });
  }

  /** Presses something on one of several screens, and shows where the finger is. */
  async tap(k: number, what: string, seconds?: number) {
    const { page, height } = this.screens[k];
    let r = await spot(page, what, seconds);
    if (r.y < 60 || r.y + r.height > height - 24) {
      await page.run(`glide(${r.top - height * 0.55})`);
      await pause(120);
      r = await spot(page, what);
    }
    const [x, y] = [r.x + Math.min(r.width * 0.5, 130), r.y + r.height / 2];
    this.do({ do: "tap", k, x, y });
    await pause(260);
    await click(page, x, y);
  }
  /** Looks at one of several screens, or at all of them. */
  watch = (k?: number, zoom?: number) => this.do({ do: "look", k, box: k === undefined ? null : { x: 0, y: 0, width: this.screens[k].width, height: this.screens[k].height }, zoom });

  /** A few words in a corner, or none at all. */
  note = (words = "") => this.do({ do: "note", words });
  /** A word that is stamped on the picture. */
  stamp = (words: string) => this.do({ do: "stamp", words });
  /** Something has happened that should be heard: it is right, it is wrong, or money has moved. */
  hear = (what: "yes" | "no" | "money") => this.do({ do: "sound", what });
  /** The same, as soon as something can be read on the page. Nobody waits for it. */
  when = (words: string, what: "yes" | "no" | "money") => void this.page.see(words, 90).then(() => this.hear(what)).catch(() => {});
  see = (words: string | RegExp, seconds = 20) => this.page.see(words, seconds);

  /** Stops filming, and works out when everything happens in the film. */
  async stop(part: number): Promise<Reel> {
    const to = Date.now() / 1000;
    await pause(150);
    for (const s of this.screens) await s.page.ask("Page.stopScreencast");
    const errors = this.screens.flatMap((s) => s.page.errors);
    if (errors.length) throw new Error(errors.join("\n"));
    this.chrome.stop();
    // The name of the part comes first. Only the first part has none.
    const lead = part === 1 ? 0 : LEAD;
    // What came before the film is at its beginning. The first sentence may come in the same millisecond as the film.
    const film = (t: number) => t < this.from - 0.0005 ? 0 : Math.round((lead + t - this.from - this.gone(t) + this.holes.reduce((sum, h) => sum + (h.at < t ? h.seconds : 0), 0)) * 1e4) / 1e4;
    const reel: Reel = {
      part, seconds: Math.round((film(to) + TAIL) * RATE) / RATE, // a whole number of pictures
      tracks: this.screens.map(({ title, phone, width, height }, k) => ({ title, phone, width, height, pictures: this.files[k].map(({ at, file }) => ({ at: film(at), file })) })),
      acts: this.acts.map(({ at, act }) => ({ ...act, at: film(at), ...(act.to ? { to: film(act.to as number) } : {}) }) as Act), says: this.said.map(({ at, line }) => ({ line, at: film(at), ...this.voice(line) })),
    };
    writeFileSync(join(this.folder, "reel.json"), JSON.stringify(reel));
    return reel;
  }
}
