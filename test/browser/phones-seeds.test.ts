// A box sealed with mustard seeds travels between phones. On the way somebody puts a printed photo of
// the seal on it, and the buyer's phone notices.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { copy, dice, draw, scatter } from "../../shared/seal/draw.ts";
import { setup } from "../setup.ts";
import { launch, skip, type Browser } from "./browser.ts";
import { filmOf } from "./film.ts";
import { sit } from "./hands.ts";

/** Reading a seal takes a few seconds, and much longer when other tests keep the computer busy. */
const WAIT = 60;
const home = mkdtempSync(join(tmpdir(), "baton-film-"));
let env: Awaited<ReturnType<typeof setup>>;
let [chrome, other]: Browser[] = [];
before(async () => {
  if (skip) return;
  const r = dice(11);
  const seeds = scatter(r, "mustard");
  filmOf(draw(seeds), join(home, "seal.y4m"), r, { pictures: 28 });
  filmOf(copy(seeds), join(home, "photo.y4m"), r, { pictures: 28 });
  [env, chrome, other] = await Promise.all([
    setup(8677, { pages: true }), launch(join(home, "seal.y4m")), launch(join(home, "photo.y4m")),
  ]);
});
after(() => {
  chrome?.stop();
  other?.stop();
  env?.stop();
  rmSync(home, { recursive: true, force: true });
});

test("a printed photo of the seal does not get past the buyer", { skip, timeout: 240_000 }, async () => {
  const t = await sit(chrome, env.url, { phones: other });
  await t.seller.press("Make a seal with mustard seeds");
  await t.seller.see("The phone knows this seal.", {}, WAIT);
  await t.seller.press("Offer it for ₹20,000");
  await Promise.all([t.warehouse.press("Take the job"), t.courier.press("Take the job")]);
  await t.buyer.press("Pay ₹20,000");
  for (const [from, to] of [["seller", "warehouse"], ["warehouse", "courier"]] as const) {
    await t[to].press("Check the seal");
    await t[to].see("Now run a finger over it", {}, WAIT);
    await t[to].press("It feels right");
    await t[to].press("No scale? Use the packed weight");
    await t[to].press("Sign: I have it, in good condition");
    await t[from].press("Sign: I gave it to the {to}", { to });
  }
  await t.buyer.press("Check the seal");
  await t.buyer.see("This is a photo of the seal", {}, WAIT);
  await t.buyer.press("Do not accept");
  await t.buyer.see("Do not accept this box");
  await t.buyer.press("Do not accept");
  await t.courier.see("The {who} did not sign: {why}.", { who: "buyer", why: "the seal was only a photo" });
  await t.courier.see("You are responsible");
  for (const r of ["seller", "warehouse", "courier", "buyer"] as const) assert.deepEqual(t[r].page.errors, [], r);
});
