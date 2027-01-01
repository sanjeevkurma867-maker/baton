// A real Chrome looks at a seal through a pretend camera.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { dice, draw, scatter } from "../../shared/seal/draw.ts";
import { setup } from "../setup.ts";
import { launch, skip, type Browser } from "./browser.ts";
import { filmOf } from "./film.ts";

const home = mkdtempSync(join(tmpdir(), "baton-film-"));
let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (skip) return;
  const r = dice(3);
  filmOf(draw(scatter(r, "mustard")), join(home, "seal.y4m"), r);
  [env, chrome] = await Promise.all([setup(8661, { pages: true }), launch(join(home, "seal.y4m"))]);
});
after(() => {
  chrome?.stop();
  env?.stop();
  rmSync(home, { recursive: true, force: true });
});

/** Another app still has the camera when the page asks for it. */
const BUSY = `{
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  let asked = 0;
  navigator.mediaDevices.getUserMedia = async (what) => {
    if (++asked === 1) throw new DOMException("Could not start video source", "NotReadableError");
    return open(what);
  };
}`;

test("the camera learns a seal and knows it again", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(`${env.url}/#/seal`, { script: BUSY });
  await page.press("Use my camera");
  await page.see("It knows your seal", 60);
  await page.press("Check a seal");
  await page.see("The seal is whole", 60);
  assert.deepEqual(page.errors, []);
});

/** Nobody lets the page use the camera. `takeFilm` takes a film with it, like the phone's own camera app, and gives that to the page. */
const REFUSED = `{
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
  window.takeFilm = async () => {
    const camera = new MediaRecorder(await open({ video: true }), { videoBitsPerSecond: 12_000_000 });
    const parts = [];
    camera.ondataavailable = ({ data }) => parts.push(data);
    const ended = new Promise((r) => { camera.onstop = r; });
    camera.start();
    await new Promise((r) => setTimeout(r, 5000));
    camera.stop();
    await ended;
    const files = new DataTransfer();
    files.items.add(new File(parts, "seal", { type: camera.mimeType }));
    const input = document.querySelector("input[type=file]");
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
}`;

test("a phone that may not use its camera here reads a film of the seal", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(`${env.url}/#/seal`, { script: REFUSED });
  await page.press("Use my camera");
  await page.see("The camera is not available.");
  await page.see("It should look like this");
  await page.run("(async () => { await takeFilm(); })()");
  await page.see("It knows your seal", 60);
  // Something that is no film gets a sentence, and the way on stays.
  await page.press("Learn a new one");
  await page.see("The camera is not available.");
  await page.run(`(async () => {
    const files = new DataTransfer(), input = document.querySelector("input[type=file]");
    files.items.add(new File(["not a film"], "seal.mp4", { type: "video/mp4" }));
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await page.see("That film could not be read. Try another one.", 20);
  await page.see("Film the seal");
  assert.deepEqual(page.errors, []);
});

test("the page tries all five tricks on a drawn seal", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(`${env.url}/#/seal`);
  await page.see("What happens to it on the way?", 20);
  for (const [trick, answer] of [
    ["Nothing happens to it", "The seal is whole"], ["Print a photo of the seal", "This is a photo of the seal"],
    ["Peel the tape and press it back", "Some seeds have moved"], ["Cut along the opening", "The label has been cut"],
    ["Make a new seal", "This is not the right seal"],
  ]) {
    await page.press(trick);
    await page.see(answer, 20);
  }
  assert.deepEqual(page.errors, []);
});
