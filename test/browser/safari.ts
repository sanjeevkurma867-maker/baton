// Lets the tests that were written for Chrome run in Safari's engine: npm run test:safari, on a Mac.
// It answers the few things they ask Chrome for. Its camera and its fingerprint reader are pretend ones too.
import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { Page, type Browser, type Reply } from "./chrome.ts";

const PROGRAM = "node_modules/.cache/safari";
const [WIDTH, HEIGHT] = [1280, 720]; // of a film
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Passes on whatever the page complains about. */
const LISTEN = `{
  const tell = (e) => webkit.messageHandlers.trouble.postMessage(String(e?.stack ?? e));
  addEventListener("error", (e) => tell(e.error ?? e.message));
  addEventListener("unhandledrejection", (e) => tell(e.reason));
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {} });
  window.held = navigator.mediaDevices; // or Safari may drop it, and with it the pretend camera
}`;

/** A camera that plays the pictures a test puts into it, again and again. */
const CAMERA = `{
  const film = [];
  let ready;
  const full = new Promise((r) => { ready = r; });
  window.film = {
    ready,
    add: (text) => {
      const grey = atob(text), picture = new ImageData(${WIDTH}, ${HEIGHT});
      for (let i = 0; i < grey.length; i++) {
        picture.data[4 * i] = picture.data[4 * i + 1] = picture.data[4 * i + 2] = grey.charCodeAt(i);
        picture.data[4 * i + 3] = 255;
      }
      film.push(picture);
    },
  };
  navigator.mediaDevices.getUserMedia = async () => {
    await full;
    const board = document.createElement("canvas");
    [board.width, board.height] = [${WIDTH}, ${HEIGHT}];
    const pen = board.getContext("2d");
    let i = 0;
    const next = () => pen.putImageData(film[i++ % film.length], 0, 0);
    next();
    setInterval(next, 100);
    return board.captureStream(20);
  };
}`;

/** Makes and uses keys the way a fingerprint reader does, but in software and without asking anyone. */
const FINGER = `{
  const EC = { name: "ECDSA", namedCurve: "P-256" };
  const keys = JSON.parse(localStorage.getItem("pretend finger") ?? "[]");
  const bytes = (text) => new TextEncoder().encode(text);
  const sha = async (b) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
  const base64url = (b) => btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const number = (b) => {
    const at = b.findIndex((x) => x);
    const short = b[at] > 127 ? [0, ...b.slice(at)] : [...b.slice(at)];
    return [2, short.length, ...short];
  };
  window.PublicKeyCredential ??= class {};
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
  Object.defineProperty(navigator, "credentials", { value: {
    create: async () => {
      const pair = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
      const id = crypto.getRandomValues(new Uint8Array(16));
      keys.push({ id: base64url(id), key: await crypto.subtle.exportKey("jwk", pair.privateKey) });
      localStorage.setItem("pretend finger", JSON.stringify(keys));
      const open = await crypto.subtle.exportKey("spki", pair.publicKey);
      return { rawId: id.buffer, response: { getPublicKey: () => open } };
    },
    get: async ({ publicKey: { challenge, allowCredentials } }) => {
      const found = keys.find((k) => allowCredentials.some((a) => base64url(new Uint8Array(a.id)) === k.id));
      if (!found) throw new DOMException("There is no such key.", "NotAllowedError");
      const key = await crypto.subtle.importKey("jwk", found.key, EC, false, ["sign"]);
      const said = bytes(JSON.stringify({ type: "webauthn.get", challenge: base64url(new Uint8Array(challenge)), origin: location.origin, crossOrigin: false }));
      const seen = new Uint8Array([...await sha(bytes(location.hostname)), 5, 0, 0, 0, 1]); // 5: somebody was there, and it was the owner
      const raw = new Uint8Array(await crypto.subtle.sign({ ...EC, hash: "SHA-256" }, key, new Uint8Array([...seen, ...await sha(said)])));
      const both = [...number(raw.slice(0, 32)), ...number(raw.slice(32))];
      return { response: { authenticatorData: seen.buffer, clientDataJSON: said.buffer, signature: new Uint8Array([48, both.length, ...both]).buffer } };
    },
  } });
}`;

type Answer = { id: number; value?: unknown; error?: string };

export class Safari implements Browser {
  readonly heard: Reply[] = [];
  private readonly child: ChildProcess;
  private readonly film?: string;
  private readonly ready: Promise<void>;
  private readonly waiting = new Map<number, (a: Answer) => void>();
  private count = 0;

  constructor(film?: string) {
    this.film = film;
    this.child = spawn(PROGRAM, { stdio: ["pipe", "pipe", "ignore"] });
    process.once("exit", () => this.child.kill("SIGKILL"));
    this.ready = new Promise((up, no) => {
      this.child.once("error", () => no(new Error(`${PROGRAM} is missing. Run "npm run test:safari", which makes it.`)));
      createInterface({ input: this.child.stdout! }).on("line", (line) => {
        const m = JSON.parse(line);
        if (m.ready) return up();
        if (m.trouble) return void this.heard.push({ method: "Runtime.exceptionThrown", sessionId: m.tab, params: { exceptionDetails: { text: m.trouble } } });
        this.waiting.get(m.id)?.(m);
        this.waiting.delete(m.id);
      });
    });
  }
  async start() {
    await this.ready;
    return this;
  }

  private async order(what: string, tab: string, more: object = {}): Promise<unknown> {
    const id = ++this.count;
    this.child.stdin!.write(`${JSON.stringify({ id, do: what, tab, ...more })}\n`);
    const { value, error } = await new Promise<Answer>((ok) => this.waiting.set(id, ok));
    if (error) throw new Error(error);
    return value;
  }
  private async run<T>(tab: string, code: string): Promise<T> {
    const it = code.trim().replace(/;$/, "");
    const text = await this.order("run", tab, { code: it.startsWith("{") ? it : `const it = await (${it}\n); return JSON.stringify(it) ?? null;` });
    return (typeof text === "string" ? JSON.parse(text) : undefined) as T;
  }

  /** The commands of Chrome that the tests use. The rest prepares Chrome, and there is nothing to do for it here. */
  async ask<T = Record<string, unknown>>(method: string, params: object = {}, tab = ""): Promise<T> {
    const p = params as { expression: string; url: string; width: number; height: number; clip?: { x: number; y: number; width: number; height: number } };
    const does: Record<string, () => Promise<unknown>> = {
      "Runtime.evaluate": async () => ({ result: { value: await this.run(tab, p.expression) } }),
      "Page.navigate": () => this.run(tab, `void (location.href = ${JSON.stringify(p.url)})`),
      "Page.reload": () => this.run(tab, "void setTimeout(() => location.reload())"), // the answer has to get out first
      "Emulation.setDeviceMetricsOverride": () => this.order("size", tab, { numbers: [p.width, p.height] }),
      "Page.captureScreenshot": async () => {
        const { x, y, width, height } = p.clip ?? { x: 0, y: 0, width: 0, height: 0 };
        // Only what is on the screen gets into the picture.
        const top = p.clip ? await this.run<number>(tab, `(scrollTo(0, ${y - 60}), scrollY)`) : 0;
        return { data: await this.order("picture", tab, p.clip && { numbers: [x, y - top, width, height] }) };
      },
    };
    return (await does[method]?.() ?? {}) as T;
  }

  device = (url: string, how: { finger?: boolean; lang?: string; script?: string } = {}) => this.open(url, how);
  tab = (url: string, device: string) => this.open(url, { share: device });

  private async open(url: string, { finger = false, lang = "en-IN", script = "", share }: { finger?: boolean; lang?: string; script?: string; share?: string }) {
    const tab = `tab ${++this.count}`;
    const speaks = `Object.defineProperty(navigator, "languages", { get: () => ["${lang}"] });`;
    const code = [LISTEN, speaks, this.film && CAMERA, finger && FINGER, script].filter(Boolean).join("\n");
    await this.order("open", tab, { url, share, code, numbers: [420, 860] });
    const page = new Page(this, tab, tab);
    while (!(await page.run<boolean>(`location.href !== "about:blank" && document.readyState !== "loading"`).catch(() => false))) await pause(30);
    if (this.film) void this.roll(page, this.film);
    return page;
  }

  /** Puts a film into a page's camera. Only its grey part matters. */
  private async roll(page: Page, path: string) {
    const frame = 6 + (WIDTH * HEIGHT * 3) / 2; // the word "FRAME", then grey, then two small colour pictures
    const file = openSync(path, "r");
    const start = statSync(path).size % frame; // the first line of the file
    const grey = Buffer.alloc(WIDTH * HEIGHT);
    for (let at = start; readSync(file, grey, 0, grey.length, at + 6); at += frame) await page.run(`film.add("${grey.toString("base64")}")`);
    closeSync(file);
    await page.run("film.ready()");
  }

  stop() { this.child.kill("SIGKILL"); }
}
