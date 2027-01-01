// Two more stories, about where the money comes from and where it goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { skip } from "./browser.ts";
import { choose, hurry, stage } from "./stage.ts";

const { visit, on, wait } = stage(8695);

test("a courier nobody knows loses other people's money, and the seller is paid", { skip, timeout: 150_000 }, async () => {
  const page = await visit();
  await hurry(page);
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
  await page.see("−₹17,500");
  await on(page, "It is on the courier's public record now", "the carrier still owes the backers ₹17,500");
  assert.deepEqual(page.errors, []);
});

test("cash at the door, played with a clicker", { skip, timeout: 150_000 }, async () => {
  const page = await visit();
  await choose(page, "Keeps the buyer's cash", 700);
  // Presses at the very moment when the words appear, which is sooner than any hand could.
  const click = async (title: string, seconds = 0) => {
    await page.run(`new Promise((done, fail) => {
      const look = () => {
        if (document.querySelector(".stage .label h2")?.textContent !== ${JSON.stringify(title)}) return;
        seen.disconnect();
        dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }));
        done(true);
      };
      const seen = new MutationObserver(look);
      seen.observe(document.body, { childList: true, characterData: true, subtree: true });
      setTimeout(() => fail(new Error("Never saw " + ${JSON.stringify(title)} + ". The page says:\\n" + document.body.innerText)), 20_000);
      look();
    })`);
    await wait(seconds);
  };
  await click("The buyer will pay ₹20,000 at the door");
  await click("The warehouse signs for the box");
  await click("The courier signs for the box");
  await click("The courier takes ₹20,000 in cash and signs for it", 35);
  await page.see("The courier keeps the cash, and that is fine", 20);
  await on(page, "Read this case from the blockchain", "took ₹20,000 in cash");
  assert.deepEqual(page.errors, []);
});
