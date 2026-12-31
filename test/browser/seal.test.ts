// A real Chrome looks at a seal through a pretend camera.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { dice, draw, scatter } from "../../shared/seal/draw.ts";
import { setup } from "../setup.ts";
import { Browser, chromePath } from "./chrome.ts";
import { filmOf } from "./film.ts";

const skip = !chromePath && "Chrome is not installed";
const home = mkdtempSync(join(tmpdir(), "baton-film-"));
let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (skip) return;
  const r = dice(3);
  filmOf(draw(scatter(r, "mustard")), join(home, "seal.y4m"), r);
  [env, chrome] = await Promise.all([setup(8661, { pages: true }), new Browser(join(home, "seal.y4m")).start()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
  rmSync(home, { recursive: true, force: true });
});

test("the camera learns a seal and knows it again", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(`${env.url}/#/seal`);
  await page.press("Use my camera");
  await page.see("It knows your seal", 30);
  await page.press("Check a seal");
  await page.see("The seal is whole", 30);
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
