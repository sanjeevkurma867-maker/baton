// The quickest way to try it: one computer is the table and all four phones.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { Browser, chromePath } from "./chrome.ts";
import { Hand } from "./hands.ts";

const skip = !chromePath && "Chrome is not installed";
let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (!skip) [env, chrome] = await Promise.all([setup(8680, { pages: true }), new Browser().start()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});

test("one computer can play everyone, with a wrong item at the end", { skip, timeout: 150_000 }, async () => {
  const desk = await chrome.device(`${env.url}/#/phones`);
  await desk.press("Start");
  await desk.see("Scan this with each phone");
  const link = await desk.run<string>(`document.querySelector(".joincode .code").dataset.text`);
  const me = new Hand(await chrome.tab(link, desk.device), "en");
  for (const role of ["Seller", "Warehouse", "Courier", "Buyer"] as const) {
    await me.press(role);
    if (role !== "Buyer") await me.press("Add another");
  }
  await me.press("Use the box code");
  await me.press("In cash, at the door");
  await me.press("Offer it for ₹20,000");
  await me.press("Take the job");
  await me.see("The buyer pays you in cash. You keep the notes, and the contract takes the same amount from your bond for the seller.");
  await me.press("Take the job"); // the screen moved on to the courier by itself
  await me.press("Order it");
  for (const [holder, to] of [["seller", "warehouse"], ["warehouse", "courier"], ["courier", "buyer"]] as const) {
    await me.see("The {holder} has a box for you", { holder });
    await me.press("Use the box code");
    await me.press("No scale? Use the packed weight");
    if (to === "buyer") await me.press("The wrong item");
    await me.press(to === "buyer" ? "Sign: this is the wrong item" : "Sign: I have it, in good condition");
    if (to === "buyer") await me.press("Sign: I saw it too");
    else await me.press("Sign: I gave it to the {to}", { to });
  }
  await me.see("The box you closed had the wrong item");
  await me.press("End the order");
  await desk.see("The seller ended the order");
  await me.press("Courier");
  await me.press("See your record");
  await me.see("All the money behind this carrier is their own.");
  assert.deepEqual([...me.page.errors, ...desk.errors], []);
});
