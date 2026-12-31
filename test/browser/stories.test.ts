// Plays stories the way a visitor does, in a real browser. The phones in them really read the seals.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { Browser, chromePath, type Page } from "./chrome.ts";

const skip = !chromePath && "Chrome is not installed";
let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (!skip) [env, chrome] = await Promise.all([setup(8692, { pages: true }), new Browser().start()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});

/** Opens a story on a page whose clock runs twelve times as fast, so that nobody has to wait for a deadline. */
async function open(trick: string, width = 1280): Promise<Page> {
  const page = await chrome.device(env.url);
  await page.ask("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.run("{ const real = Date.now, from = real(); Date.now = () => from + (real() - from) * 12; }");
  await page.press(trick);
  await page.see("Seller's phone"); // it learns the seal while everyone signs
  return page;
}
/** Goes on to the next step, and lets the chain jump to the deadline if the story waits for one. */
async function on(page: Page, button: string, title: string, wait = 0) {
  await page.press(button, 20);
  if (wait) await env.chain.until((await env.chain.now()) + wait);
  await page.see(title, 20);
}

test("a printed copy of the seal does not get past the courier", { skip, timeout: 150_000 }, async () => {
  const page = await open("Prints a copy of the seal");
  await on(page, "Send it to the warehouse", "Every seed in place");
  await on(page, "Give it to the courier", "The warehouse swaps the phone for a brick");
  await on(page, "Give it to the courier", "The courier's phone sees that it is a photo");
  await page.see("Not accepted");
  await on(page, "Let the delivery date pass", "The contract asks who has it", 30);
  await page.press("Forge the next signature");
  await page.see("The receiver did not sign this");
  await on(page, "Wait for the deadline", "The warehouse pays the seller ₹20,000", 35);
  await on(page, "It is on the warehouse's public record now", "Times found responsible");
  await page.see("Read case");
  assert.deepEqual(page.errors, []);
});

test("a courier nobody knows loses other people's money, and the seller is paid", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(env.url);
  await page.run("{ const real = Date.now, from = real(); Date.now = () => from + (real() - from) * 12; }");
  await page.press("Nobody knows the courier");
  await page.see("Two people put money behind the courier", 20);
  await on(page, "Take a job", "The courier's ₹22,500 covers the whole price");
  await on(page, "Send it to the warehouse", "The warehouse signs for the box");
  await on(page, "Give it to the courier", "The courier signs for the box");
  await on(page, "Take it to the buyer", "The courier never arrives");
  await on(page, "Let the delivery date pass", "The contract asks who has it", 30);
  await page.press("Take the bond and run");
  await page.see("The carrier has to put in more of their own first");
  await on(page, "Wait for the deadline", "The seller still gets ₹20,000", 35);
  await page.see("-₹17,500");
  await on(page, "It is on the courier's public record now", "the carrier still owes the backers ₹17,500");
  assert.deepEqual(page.errors, []);
});

test("a link opens a story where two people lie together, and the back button leaves it", { skip, timeout: 150_000 }, async () => {
  const page = await chrome.device(`${env.url}/#/how`);
  await page.press("See it happen");
  await on(page, "Send it to the warehouse", "The warehouse signs for the box");
  await on(page, "Give it to the courier", "The courier signs for the box");
  await on(page, "Take it to the buyer", "Two people sign the same lie");
  await on(page, "Ask the reviewers", "The seller asks the reviewers");
  await on(page, "Let the reviewers vote", "Two of three reviewers name the courier");
  await page.see("-₹20,500");
  await on(page, "Read this case from the blockchain", "The courier was responsible");
  await page.see("The buyer and the courier signed that the seal was whole and the item was wrong.");
  await page.run("history.back()");
  await page.see("The courier and the buyer lie together", 20); // the story starts again
  await page.press("Choose another");
  await page.see("Choose who cheats");
  assert.deepEqual(page.errors, []);
});

test("cash at the door, played with a clicker", { skip, timeout: 150_000 }, async () => {
  const page = await open("Keeps the buyer's cash", 700);
  const click = async (title: string, wait = 0) => {
    await page.run(`dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }))`);
    if (wait) await env.chain.until((await env.chain.now()) + wait);
    await page.see(title, 20);
    for (const end = Date.now() + 5_000; Date.now() < end && await page.run(`document.querySelector(".stage").ariaBusy === "true"`);) await new Promise((r) => setTimeout(r, 50));
  };
  await page.see("The buyer will pay ₹20,000 at the door", 20);
  await click("The warehouse signs for the box");
  await click("The courier signs for the box");
  await click("The courier takes ₹20,000 in cash and signs for it");
  await click("The courier keeps the cash, and that is fine", 35);
  await on(page, "Read this case from the blockchain", "took ₹20,000 in cash");
  assert.deepEqual(page.errors, []);
});
