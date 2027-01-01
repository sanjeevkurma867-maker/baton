// Films a page in a real browser. The page is not sped up or made up: every click is a click, and
// long waits are cut out afterwards.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Chrome, type Page, type Reply } from "../../test/browser/chrome.ts";
import { lines, type Line } from "./lines.ts";
import { BAND, overlay } from "./overlay.ts";

export const [WIDTH, HEIGHT, SCALE] = [1280, 720, 1.5];
export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const js = JSON.stringify;

export type Sound = { file: string; seconds: number };
export type Voice = (line: Line) => Sound;
export type Reel = { pictures: { at: number; file: string }[]; sounds: { at: number; file: string }[]; seconds: number };
/** Another page that lies on the table as a screen. `width` and `height` are its own dots, and it is drawn `zoom` times as big. */
export type Screen = { page: Page; title: string; phone: boolean; x: number; y: number; width: number; height: number; zoom: number };
/** `bar`: how much of the top is covered by the menu, which stays there when the page moves. */
type Spot = { x: number; y: number; width: number; height: number; top: number; bar: number };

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
      const bar = [...document.querySelectorAll(".top, .jump")].reduce((sum, e) => sum + e.offsetHeight, 0);
      return { x, y, width: Math.max(...all.map((r) => r.right)) - x, height: Math.max(...all.map((r) => r.bottom)) - y, top: y + scrollY, bar };
    }
    if (Date.now() > end) throw new Error("There is no " + what + " on the page:\\n" + document.body.innerText);
  }
})()`);
const click = async (page: Page, x: number, y: number) => {
  for (const type of ["mousePressed", "mouseReleased"]) await page.ask("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};

export class Camera {
  readonly chrome: Chrome;
  page!: Page;
  private readonly voice: Voice;
  private readonly folder = mkdtempSync(join(tmpdir(), "baton-video-"));
  private pictures: Reel["pictures"] = [];
  private sounds: Reel["sounds"] = [];
  private cuts: { from: number; to: number }[] = [];
  private screens: Screen[] = [];
  private from = 0;

  /** `film` is what the phones' cameras see. */
  constructor(voice: Voice, film?: string) {
    this.voice = voice;
    this.chrome = new Chrome(film);
    process.once("exit", () => rmSync(this.folder, { recursive: true, force: true }));
    const keep = this.chrome.hear;
    this.chrome.hear = (m) => (m.method === "Page.screencastFrame" ? this.picture(m) : keep(m));
  }

  private picture({ params, sessionId }: Reply) {
    const { data, metadata, sessionId: number } = params as { data: string; metadata: { timestamp: number }; sessionId: number };
    void this.chrome.ask("Page.screencastFrameAck", { sessionId: number }, sessionId).catch(() => {});
    if (sessionId !== this.page.session) {
      const k = this.screens.findIndex((s) => s.page.session === sessionId);
      if (k >= 0) void this.page.run(`film.screen(${k}, ${js(data)})`).catch(() => {});
      return;
    }
    const file = join(this.folder, `${this.pictures.length}.jpg`);
    writeFileSync(file, data, "base64");
    this.pictures.push({ at: metadata.timestamp, file });
  }

  start = () => this.chrome.start();
  async open(url: string) {
    this.page = await this.chrome.device("about:blank");
    await this.page.ask("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });
    await this.page.ask("Page.addScriptToEvaluateOnNewDocument", { source: overlay });
    await this.page.ask("Page.navigate", { url });
  }

  async roll() {
    await this.page.run("document.fonts.ready.then(() => true)");
    await pause(400);
    await this.page.ask("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: WIDTH * SCALE, maxHeight: HEIGHT * SCALE });
    await pause(300);
    this.from = Date.now() / 1000;
  }

  /**
   * Says something, with the words at the bottom. It is done when the voice is. `meanwhile` are things
   * to do while it speaks, each at its own moment: 0 is the beginning of the sentence and 1 is the end.
   */
  async say(line: Line, meanwhile: [at: number, act: () => Promise<unknown>][] = [], after = 350) {
    const { file, seconds } = this.voice(line);
    await this.page.run(`film.say(${js(lines[line])})`);
    const from = Date.now();
    const cut = this.gone();
    // What is cut out in the meantime does not count, because the voice goes on without it.
    const until = (ms: number) => pause(Math.max(0, from + ms + (this.gone() - cut) * 1000 - Date.now()));
    this.sounds.push({ at: from / 1000, file });
    for (const [at, act] of meanwhile) {
      await until(at * seconds * 1000);
      await act();
    }
    await until(seconds * 1000 + after);
  }

  /** How many seconds have been cut out so far, or before a moment. */
  private gone = (before = Infinity) => this.cuts.reduce((sum, c) => sum + Math.max(0, Math.min(before, c.to) - c.from), 0);

  /** Leaves out whatever happens in here, except for the very end of it. */
  async cut(wait: () => Promise<unknown>) {
    const from = Date.now() / 1000 + 0.3;
    await this.page.run("film.rest()");
    await wait();
    const to = Date.now() / 1000;
    if (to > from) this.cuts.push({ from, to });
  }

  /** Scrolls until this is below the menu, with `edge` dots above it, or in the middle of what is left. */
  async scroll(what: string, edge?: number) {
    const r = await spot(this.page, what);
    const free = HEIGHT - BAND - r.bar;
    await this.page.run(`film.scroll(${r.top - r.bar - (edge ?? Math.max(16, (free - r.height) / 2))})`);
  }

  /** Scrolls no further than it has to, so that people keep seeing where they are. */
  private async inView(what: string, seconds?: number) {
    const edge = 22;
    let r = await spot(this.page, what, seconds);
    const free = HEIGHT - BAND - r.bar;
    if (r.height > free - 2 * edge) {
      if (r.y < r.bar || r.y + r.height > HEIGHT - BAND) await this.scroll(what);
    } else if (r.y < r.bar + 8) await this.scroll(what, edge);
    else if (r.y + r.height > HEIGHT - BAND - 8) await this.scroll(what, free - r.height - edge);
    else return r;
    r = await spot(this.page, what);
    return r;
  }

  /** Moves the pointer onto something. On a button it stays near the end, so that the words can be read. */
  async point(what: string, [right, down] = [0.88, 0.7], seconds?: number) {
    const r = await this.inView(what, seconds);
    const [x, y] = [r.x + r.width * right, r.y + r.height * down];
    await this.page.run(`film.move(${x}, ${y})`);
    await this.page.ask("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    return [x, y] as const;
  }

  async press(what: string, seconds?: number) {
    const [x, y] = await this.point(what, undefined, seconds);
    await this.page.run("film.press(true)");
    await pause(110);
    await click(this.page, x, y);
    await this.page.run("film.press(false)");
  }

  /** Puts a ring around something, or takes it away. `room` is how far it stays away above and below, because rows lie close together. */
  async ring(what?: string, room = 10) {
    const r = what && await this.inView(what);
    await this.page.run(`film.ring(${js(r || null)}, ${room})`);
  }

  /** Shows a function from a file, word for word. */
  async code(file: string, name: string) {
    const all = readFileSync(file, "utf8").split("\n");
    const from = all.findIndex((l) => l.includes(`function ${name}(`));
    const to = all.indexOf("    }", from);
    const kinds = /(\/\/.*$)|("[^"]*")|\b(function|private|view|returns?|if|revert|address|bytes32|calldata|memory|uint\d*|bool)\b/g;
    const rows = all.slice(from, to + 1).map((l) => {
      const row: [string, string][] = [];
      let at = 4;
      for (const m of l.matchAll(kinds)) {
        row.push(["", l.slice(at, m.index)], [m[1] ? "c" : m[2] ? "s" : "k", m[0]]);
        at = m.index + m[0].length;
      }
      return [...row, ["", l.slice(at)]];
    });
    await this.page.run(`film.code(${js(file)}, ${js(rows)})`);
  }
  light = (from: number, to = from) => this.page.run(`film.light(${from}, ${to})`);
  closeCode = () => this.page.run("film.closeCode()");

  /** Lays other pages on a table and films all of them at once. */
  async table(screens: Screen[]) {
    this.screens = screens;
    await this.page.run(`film.table(${js(screens.map(({ title, phone, x, y, width, height, zoom }) => ({ title, phone, x, y, width: width * zoom, height: height * zoom })))})`);
    for (const { page, width, height, zoom } of screens) {
      const sharp = Math.max(1, zoom * SCALE * 1.2);
      await page.ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: sharp, mobile: false });
      await page.ask("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: Math.round(width * sharp), maxHeight: Math.round(height * sharp) });
    }
  }

  /** Presses something on one of those screens, and shows where the finger is. */
  async tap(k: number, what: string, seconds?: number) {
    const { page, width, height } = this.screens[k];
    let r = await spot(page, what, seconds);
    if (r.y < 60 || r.y + r.height > height - 24) {
      await page.run(`scrollTo({ top: ${r.top - height * 0.55}, behavior: "smooth" })`);
      await pause(650);
      r = await spot(page, what);
    }
    const [x, y] = [r.x + Math.min(r.width * 0.5, 130), r.y + r.height / 2];
    await this.page.run(`film.tap(${k}, ${x / width}, ${y / height})`);
    await pause(230);
    await click(page, x, y);
  }

  /** A few words in a corner, or none at all. */
  note = (words = "", side: "left" | "right" = "left") => this.page.run(`film.note(${js(words)}, ${js(side)})`);
  see = (words: string | RegExp, seconds = 20) => this.page.see(words, seconds);
  card = (title: string, more: string[]) => this.page.run(`film.card(${js(title)}, ${js(more)})`);

  /** Stops filming, and works out when everything happens once the cuts are gone. */
  async stop(): Promise<Reel> {
    const to = Date.now() / 1000;
    await pause(150);
    await this.page.ask("Page.stopScreencast");
    const errors = [this.page, ...this.screens.map((s) => s.page)].flatMap((p) => p.errors);
    if (errors.length) throw new Error(errors.join("\n"));
    this.chrome.stop();
    const film = (t: number) => t - this.from - this.gone(t);
    return {
      pictures: this.pictures.map(({ at, file }) => ({ at: Math.max(0, film(at)), file })),
      sounds: this.sounds.map(({ at, file }) => ({ at: film(at), file })),
      seconds: film(to),
    };
  }
}
