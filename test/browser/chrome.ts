// Drives a real Chrome over its own debugging port, so the tests need no extra packages. Each browser
// gets a fresh profile, a pretend camera and, when asked, a pretend fingerprint reader.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PLACES = [
  process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
];
export const chromePath = PLACES.find((p) => p && existsSync(p));

export type Reply = { id?: number; result?: Record<string, unknown>; error?: { message: string }; method?: string; params?: Record<string, unknown>; sessionId?: string };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What the tests need from a browser. Chrome does it here, and Safari's engine does it in safari.ts. */
export interface Browser {
  /** Everything it said without being asked, such as a page's errors. */
  readonly heard: Reply[];
  start(): Promise<Browser>;
  ask<T = Record<string, unknown>>(method: string, params?: object, session?: string): Promise<T>;
  /** A new device: pages that share nothing with the pages of another one. */
  device(url: string, how?: { finger?: boolean; lang?: string; script?: string }): Promise<Page>;
  /** Another tab on the same device. */
  tab(url: string, device: string): Promise<Page>;
  stop(): void;
}

export class Chrome implements Browser {
  private readonly child: ChildProcess;
  private readonly home: string;
  private socket!: WebSocket;
  private count = 0;
  private readonly waiting = new Map<number, (r: Reply) => void>();
  readonly heard: Reply[] = [];
  /** What happens with everything it says without being asked. */
  hear = (m: Reply) => { this.heard.push(m); };

  /** `film` is what its camera sees. `zoom` makes every page bigger, which is the only way to film one in more than 1 dot for each of its own. */
  constructor(film?: string, zoom = 1) {
    this.home = mkdtempSync(join(tmpdir(), "baton-chrome-"));
    if (zoom !== 1) {
      mkdirSync(join(this.home, "Default"));
      writeFileSync(join(this.home, "Default", "Preferences"), JSON.stringify({ partition: { default_zoom_level: { x: Math.log(zoom) / Math.log(1.2) } } }));
    }
    this.child = spawn(chromePath!, [
      "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${this.home}`, "--no-first-run", "--no-default-browser-check",
      // Keep away from this person's keychain and from Google, and let every page run at full speed.
      "--use-mock-keychain", "--password-store=basic", "--disable-sync", "--disable-background-networking", "--disable-component-update",
      "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(film ? [`--use-file-for-fake-video-capture=${film}`] : []),
      "--window-size=480,900", "about:blank",
    ], { stdio: "ignore" });
    process.once("exit", () => this.child.kill("SIGKILL")); // even if a test ends badly
  }

  async start() {
    const file = join(this.home, "DevToolsActivePort");
    // The first start on a slow computer can take a while.
    for (const end = Date.now() + 45_000; !existsSync(file) || !readFileSync(file, "utf8").includes("\n"); await pause(100)) {
      if (Date.now() > end) throw new Error("Chrome did not start.");
    }
    const [port, path] = readFileSync(file, "utf8").split("\n");
    this.socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((ok, no) => { this.socket.onopen = ok; this.socket.onerror = no; });
    this.socket.onmessage = ({ data }) => {
      const m = JSON.parse(String(data)) as Reply;
      if (m.id === undefined) return this.hear(m);
      this.waiting.get(m.id)?.(m);
      this.waiting.delete(m.id);
    };
    return this;
  }

  async ask<T = Record<string, unknown>>(method: string, params: object = {}, sessionId?: string): Promise<T> {
    const id = ++this.count;
    this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    const r = await new Promise<Reply>((ok) => this.waiting.set(id, ok));
    if (r.error) throw new Error(`${method}: ${r.error.message}`);
    return r.result as T;
  }

  async device(url: string, { finger = false, lang = "en-IN", script = "" } = {}): Promise<Page> {
    const { browserContextId } = await this.ask<{ browserContextId: string }>("Target.createBrowserContext");
    const page = await this.tab("about:blank", browserContextId);
    await page.ask("Emulation.setLocaleOverride", { locale: lang });
    await page.ask("Emulation.setUserAgentOverride", { userAgent: "Chrome", acceptLanguage: lang });
    if (finger) {
      await page.ask("WebAuthn.addVirtualAuthenticator", { options: {
        protocol: "ctap2", transport: "internal", hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
      } });
    }
    if (script) await page.ask("Page.addScriptToEvaluateOnNewDocument", { source: script });
    await page.ask("Page.navigate", { url });
    return page;
  }

  async tab(url: string, browserContextId: string): Promise<Page> {
    const { targetId } = await this.ask<{ targetId: string }>("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await this.ask<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this, sessionId, browserContextId);
    for (const part of ["Page", "Runtime", "Network"]) await page.ask(`${part}.enable`);
    // The page must never reach a real fingerprint reader on this computer.
    await page.ask("WebAuthn.enable");
    await page.ask("Emulation.setDeviceMetricsOverride", { width: 420, height: 860, deviceScaleFactor: 2, mobile: false });
    if (url !== "about:blank") await page.ask("Page.navigate", { url });
    return page;
  }

  stop() {
    this.socket?.close();
    this.child.kill("SIGKILL"); // it has nothing worth saving, and a polite goodbye takes seconds
    this.child.once("exit", () => rmSync(this.home, { recursive: true, force: true, maxRetries: 5 }));
  }
}

export class Page {
  /** How many seconds to wait for something, unless a test says otherwise. A public network needs more than our own. */
  static patience = 10;
  private readonly browser: Browser;
  readonly session: string;
  readonly device: string;
  constructor(browser: Browser, session: string, device: string) {
    this.browser = browser;
    this.session = session;
    this.device = device;
  }
  ask = <T = Record<string, unknown>>(method: string, params: object = {}) => this.browser.ask<T>(method, params, this.session);

  async run<T>(code: string): Promise<T> {
    const r = await this.ask<{ result: { value: T }; exceptionDetails?: { exception?: { description?: string }; text: string } }>(
      "Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  text = () => this.run<string>("document.body.innerText");

  /** Waits for some words to show up on the page. The page watches for them itself, a second at a time. Some words
   *  are only there for a moment, and a busy computer can take longer than that to answer a question. */
  async see(words: string | RegExp, seconds = Page.patience): Promise<string> {
    const there = typeof words === "string" ? `text.toLowerCase().includes(${JSON.stringify(words.toLowerCase())})` : `${words}.test(text)`;
    const watch = `(async () => {
      for (const end = performance.now() + 1000; ; await new Promise((r) => setTimeout(r, 40))) {
        const text = document.body?.innerText ?? "";
        if (${there}) return { text };
        if (performance.now() > end) return null;
      }
    })()`;
    for (const end = Date.now() + seconds * 1000; ; await pause(40)) {
      const seen = await this.run<{ text: string } | null>(watch).catch(() => null); // the page may just be loading again
      if (seen) return seen.text;
      if (Date.now() > end) throw new Error(`Never saw ${words}. The page says:\n${await this.text().catch(() => "")}`);
    }
  }

  /** Presses the first button, link or choice with these words on it. */
  async press(words: string, seconds = Page.patience) {
    const code = `(() => {
      const all = [...document.querySelectorAll("button, a, label, summary")].filter((e) => e.checkVisibility() && !e.disabled);
      const e = all.find((e) => e.innerText.trim() === ${JSON.stringify(words)}) ?? all.find((e) => e.innerText.trim().startsWith(${JSON.stringify(words)}));
      e?.click();
      return !!e;
    })()`;
    for (const end = Date.now() + seconds * 1000; !(await this.run<boolean>(code)); await pause(80)) {
      if (Date.now() > end) throw new Error(`There is no "${words}" to press. The page says:\n${await this.text()}`);
    }
  }

  async type(label: string, value: string, seconds = Page.patience) {
    const code = `(() => {
      const e = [...document.querySelectorAll("input, select")].find((e) => (e.closest("label")?.innerText ?? e.ariaLabel ?? "").includes(${JSON.stringify(label)}));
      if (!e) return false;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, ${JSON.stringify(value)});
      e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
      return true;
    })()`;
    for (const end = Date.now() + seconds * 1000; !(await this.run<boolean>(code)); await pause(80)) {
      if (Date.now() > end) throw new Error(`There is no field called "${label}".`);
    }
  }

  /** A picture of the screen, of the whole page, or of one thing on it. */
  async shot(what?: string): Promise<Buffer> {
    const clip = what && await this.run<object>(`(() => {
      const r = document.querySelector(${JSON.stringify(what)}).getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 };
    })()`);
    const { data } = await this.ask<{ data: string }>("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!clip, ...(clip && { clip }) });
    return Buffer.from(data, "base64");
  }
  /** Everything the page complained about. */
  get errors(): string[] {
    return this.browser.heard.filter((m) => m.sessionId === this.session && m.method === "Runtime.exceptionThrown")
      .map((m) => { const d = m.params!.exceptionDetails as { text: string; exception?: { description?: string } }; return d.exception?.description ?? d.text; });
  }
}
