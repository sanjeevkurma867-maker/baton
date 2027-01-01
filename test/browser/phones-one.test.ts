// The quickest way to try it: one computer is the table and all four phones.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { launch, skip, type Browser } from "./browser.ts";
import { OVER } from "./fits.ts";
import { Hand } from "./hands.ts";

let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (!skip) [env, chrome] = await Promise.all([setup(8680, { pages: true }), launch()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});

/** The laptop is in one network, and `wifi` changes when somebody carries it to another one. */
const CARRIED = `{
  const real = window.fetch;
  window.wifi = "http://10.0.0.5:4600";
  window.fetch = (...what) => String(what[0]).endsWith("/api/where") ? Promise.resolve(Response.json({ url: window.wifi })) : real(...what);
}`;

test("one computer can play everyone, with a wrong item at the end", { skip, timeout: 150_000 }, async () => {
  const desk = await chrome.device(`${env.url}/#/phones`, { script: CARRIED });
  await desk.press("Start");
  await desk.see("Scan this with each phone");
  await desk.see("The phone has to be on the same Wi-Fi as this computer.");
  const code = () => desk.run<string>(`document.querySelector(".joincode .code").dataset.text`);
  assert.match(await code(), /^http:\/\/10\.0\.0\.5:4600\/#\/p\//);
  const carry = (to: string | null) => desk.run(`(window.wifi = ${JSON.stringify(to)}, dispatchEvent(new Event("online")))`);
  await carry("http://192.168.0.9:4600");
  await desk.run(`(async () => { while (!document.querySelector(".joincode .code").dataset.text.startsWith("http://192.168.0.9:4600/")) await new Promise((r) => setTimeout(r, 50)); })()`);
  await carry(null);
  await desk.see("This computer is not on Wi-Fi, so other phones cannot open this code yet.");
  const link = await code(); // and now it is for this computer
  const cut = await chrome.device(link.slice(0, link.lastIndexOf(".")));
  await cut.see("This link is not complete");
  const first = await chrome.tab(link, desk.device);
  await first.see("Who are you?");
  const me = new Hand(await chrome.tab(link, desk.device), "en");
  await first.see("This table is open in another tab"); // two tabs with the same keys would get in each other's way
  for (const role of ["Seller", "Warehouse", "Courier", "Buyer"] as const) {
    await me.press(role);
    if (role === "Buyer") break;
    await me.see("Not here yet");
    await me.press("Add another");
  }
  // What people type can be one long word, and their phone can be small.
  await me.page.ask("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
  await me.page.type("What is it?", "Smartphone".repeat(4));
  await me.page.type("Serial number", "0123456789".repeat(6));
  await me.press("Use the box code");
  await me.press("In cash, at the door");
  await me.press("Offer it for ₹20,000");
  await me.press("Take the job");
  await me.see("The buyer pays you in cash. You keep the notes, and the contract takes the same amount from your bond for the seller.");
  await me.press("Take the job"); // the screen moved on to the courier by itself
  await me.page.see("Smartphone".repeat(4));
  assert.deepEqual(await me.page.run(OVER), [], "what the buyer sees");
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
  assert.deepEqual(await me.page.run(OVER), [], "what the seller sees, with every receipt open");
  await me.press("End the order");
  await desk.see("The seller ended the order");
  await me.press("Courier");
  await me.press("See your record");
  await me.see("All the money behind this carrier is their own.");
  assert.deepEqual([...me.page.errors, ...desk.errors, ...cut.errors, ...first.errors], []);
});
