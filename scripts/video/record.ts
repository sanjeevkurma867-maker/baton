// A page to record the sentences of the video in your own voice: npm run voice
// It runs only on this computer, and it saves every recording into video/voice.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { lines, type Line } from "./lines.ts";
import { all, ownFile } from "./voice.ts";

const PORT = Number(process.env.PORT ?? 8830);
const LIMIT = 30_000_000;

const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Your voice</title>
<style>
  body { margin: 0; background: #f3f6f2; color: #0f1f19; font: 18px/1.5 "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 860px; margin: 0 auto; padding: 48px 24px 80px; }
  #words { font-size: 38px; line-height: 1.25; font-weight: 700; min-height: 5em; margin: 10px 0 24px; text-wrap: balance; }
  button { font: inherit; font-weight: 700; line-height: 1; padding: 16px 24px; border: 1.5px solid #b9c7bf; border-radius: 12px; background: #fff; color: #0f1f19; cursor: pointer; }
  button:focus-visible { outline: 3px solid #0d7a55; outline-offset: 3px; }
  #rec { background: #f6c217; border-color: #f6c217; min-width: 190px; } #rec.on { background: #c2322c; border-color: #c2322c; color: #fff; }
  button:disabled { opacity: 0.35; cursor: default; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; }
  #note { min-height: 1.5em; margin: 18px 0; }
  #level { height: 6px; border-radius: 3px; background: #dce4de; margin: 18px 0 0; overflow: hidden; } #level i { display: block; height: 100%; width: 0; background: #0d7a55; }
  ol { list-style: none; padding: 0; margin: 28px 0 0; background: #fff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 30px -12px rgb(8 34 26 / 0.2); }
  li + li { border-top: 1px solid #dce4de; }
  li button { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 28px 1fr; gap: 8px; width: 100%; padding: 10px 16px; cursor: pointer; font-size: 16px; }
  li button:focus-visible { outline: 3px solid #0d7a55; outline-offset: -3px; } li button[aria-current=true] { background: #0a3a2d; color: #fff; }
</style>
<main>
  <div id="at"></div><p id="words"></p>
  <div class="row"><button id="rec">Record</button><button id="hear">Listen</button><button id="next">Next</button><button id="drop">Delete</button></div>
  <div id="level"><i></i></div><p id="note" aria-live="polite">Press the space bar to start and to stop. Press the right arrow for the next sentence.</p>
  <ol id="all"></ol>
</main>
<script type="module">
const $ = (id) => document.getElementById(id);
const all = await (await fetch("/lines")).json();
let at = Math.max(0, all.findIndex((l) => !l.done)), recorder = null, mic = null, sound = new Audio();
const show = () => {
  const l = all[at];
  $("at").textContent = "Part " + l.line.split(".")[0] + ", sentence " + (at + 1) + " of " + all.length;
  $("words").textContent = l.words;
  $("hear").disabled = $("drop").disabled = !l.done;
  $("all").replaceChildren(...all.map((x, k) => {
    const [li, b, tick, words] = ["li", "button", "span", "span"].map((t) => document.createElement(t));
    tick.textContent = x.done ? "\\u2713" : ""; words.textContent = x.words; b.append(tick, words); b.onclick = () => go(k);
    b.setAttribute("aria-current", String(k === at)); li.append(b); return li;
  }));
};
const go = (k) => { if (recorder) return; sound.pause(); at = Math.min(all.length - 1, Math.max(0, k)); $("note").textContent = ""; show(); };
const say = (text) => { $("note").textContent = text; };

/** One channel, without the silence before and after the words. */
const clean = (buffer) => {
  const x = buffer.getChannelData(0), step = Math.round(buffer.sampleRate / 50), loud = [];
  for (let i = 0; i + step <= x.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += x[k] * x[k]; loud.push(Math.sqrt(s / step)); }
  const least = Math.max(0.004, 0.08 * Math.max(...loud)), first = loud.findIndex((v) => v > least), last = loud.findLastIndex((v) => v > least);
  return first < 0 ? null : x.slice(Math.max(0, (first - 5) * step), Math.min(x.length, (last + 9) * step));
};
const wav = (x, rate) => {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2)), put = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  put(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, "data"); v.setUint32(40, x.length * 2, true);
  x.forEach((s, k) => v.setInt16(44 + k * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return v.buffer;
};
const start = async () => {
  sound.pause();
  try { mic ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch { return say("The microphone is not available. Allow it in your browser and try again."); }
  const parts = [], l = all[at];
  recorder = new MediaRecorder(mic);
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.onstop = async () => {
    const context = new AudioContext();
    try {
      const buffer = await context.decodeAudioData(await new Blob(parts, { type: recorder.mimeType }).arrayBuffer());
      const x = clean(buffer);
      if (!x) say("Nothing could be heard. Come closer to the microphone and try again.");
      else {
        const r = await fetch("/voice/" + l.line, { method: "PUT", headers: { "content-type": "audio/wav" }, body: wav(x, buffer.sampleRate) });
        if (!r.ok) throw new Error(await r.text());
        l.done = Date.now(); say("Saved. Listen to it, or go to the next one.");
      }
    } catch (e) { say("That did not work: " + e.message); }
    void context.close(); recorder = null; $("rec").className = ""; $("rec").textContent = "Record"; show();
  };
  recorder.start(); $("rec").className = "on"; $("rec").textContent = "Stop"; say("Speak now, slowly and clearly.");
  const c = new AudioContext(), ear = c.createAnalyser(), wave = new Float32Array(1024); c.createMediaStreamSource(mic).connect(ear); ear.fftSize = 1024;
  const watch = () => {
    ear.getFloatTimeDomainData(wave);
    $("level").firstChild.style.width = recorder ? Math.min(100, 260 * Math.max(...wave)) + "%" : 0;
    recorder ? requestAnimationFrame(watch) : void c.close();
  };
  watch();
};
$("rec").onclick = () => { recorder ? recorder.stop() : void start(); };
$("hear").onclick = () => { sound.src = "/voice/" + all[at].line + "?" + all[at].done; void sound.play(); };
$("next").onclick = () => go(at + 1);
$("drop").onclick = async () => { await fetch("/voice/" + all[at].line, { method: "DELETE" }); all[at].done = 0; say("Deleted. The computer says this one until you record it again."); show(); };
addEventListener("keydown", (e) => {
  if (e.key === " ") { e.preventDefault(); if (!e.repeat) $("rec").click(); }
  if (e.key === "ArrowRight") go(at + 1);
  if (e.key === "ArrowLeft") go(at - 1);
});
show();
</script></html>`;

createServer(async (ask, answer) => {
  const say = (code: number, body: string | Buffer = "", type = "text/plain; charset=utf-8") => answer.writeHead(code, { "content-type": type, "cache-control": "no-store" }).end(body);
  // Another website must not be able to reach this through the person's browser.
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(ask.headers.host ?? "") || !["same-origin", "none", undefined].includes(ask.headers["sec-fetch-site"] as string)) return say(403);
  const path = new URL(ask.url ?? "/", "http://localhost").pathname;
  if (path === "/") return say(200, page, "text/html; charset=utf-8");
  if (path === "/lines") return say(200, JSON.stringify(all.map((line) => ({ line, words: lines[line], done: existsSync(ownFile(line)) ? 1 : 0 }))), "application/json");
  const line = all.find((l) => path === `/voice/${l}`) as Line | undefined;
  if (!line) return say(404);
  if (ask.method === "GET") return existsSync(ownFile(line)) ? say(200, readFileSync(ownFile(line)), "audio/wav") : say(404);
  if (ask.method === "DELETE") return rmSync(ownFile(line), { force: true }), say(204);
  if (ask.method !== "PUT") return say(405);
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of ask) {
    size += (part as Buffer).length;
    if (size > LIMIT) return say(413, "The recording is too long.");
    parts.push(part as Buffer);
  }
  writeFileSync(ownFile(line), Buffer.concat(parts));
  say(204);
}).listen(PORT, "127.0.0.1", () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Record your voice at ${url}. Press Control and C here when you have finished.`);
  if (!process.env.QUIET) execFile("open", [url]);
});
