// Somebody follows one order on its own page while it is still on its way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { skip } from "./browser.ts";
import { stage } from "./stage.ts";

const { visit, world } = stage(8664);

/** The page has no line to the chain until `cut` is false. */
const LINE = `{
  const real = window.fetch;
  window.cut = true;
  window.fetch = (...what) => (window.cut && String(what[0]).endsWith("/rpc") ? Promise.reject(new TypeError("cut")) : real(...what));
}`;

test("the page of an order gets over a bad line, and shows what happens while it happens", { skip, timeout: 90_000 }, async () => {
  const w = world();
  const opening = w.open();
  const page = await visit("/#/case/0x12", LINE);
  await page.see("That is not an order number.");
  await opening;
  await page.run(`location.hash = "#/case/${w.id}/${w.openBlock}"`);
  await page.see("This page tries again by itself.", 20);
  await page.see("No answer. Check your internet and try again.");
  await page.run("window.cut = false");
  await page.see("This order is on its way", 20); // and nobody pressed anything
  await page.see("What happens next appears here by itself.");
  await w.confirmDelivery(await w.hand("seller", "buyer"));
  await page.see("The buyer has it", 20);
  await page.see("The buyer signed for the sealed box.");
  assert.deepEqual(page.errors, []);
});
