// Plays stories the way a visitor does, in a real browser. The phones in them really read the seals.
import assert from "node:assert/strict";
import { test } from "node:test";
import { skip } from "./browser.ts";
import { choose, stage } from "./stage.ts";

const { visit, on } = stage(8692);

/** The server is just waking up. The first question gets no answer, and the third gets one when the story is running already. */
const WAKING = `{
  const [real, pause] = [window.fetch, (ms) => new Promise((r) => setTimeout(r, ms))];
  let asked = 0;
  window.fetch = async (...what) => {
    if (String(what[0]).endsWith("/api/config")) {
      const n = ++asked;
      if (n === 1) throw new TypeError("nobody is there");
      if (n === 2) await pause(400);
      else while (!document.body.innerText.includes("It learns where every seed fell")) await pause(20);
    }
    return real(...what);
  };
}`;

test("a visitor who presses twice while the server wakes up still gets the whole story", { skip, timeout: 60_000 }, async () => {
  const page = await visit("/#/play/courier-steals", WAKING);
  await page.see("Baton is not reachable");
  await page.run(`{ const press = () => [...document.querySelectorAll("button")].find((b) => b.innerText === "Try again").click(); press(); setTimeout(press, 100); }`);
  await page.see("Seller's phone");
  await on(page, "Send it to the warehouse", "The warehouse signs for the box");
  assert.deepEqual(page.errors, []);
});

/** Nobody answers until `away` is false. */
const AWAY = `{
  const real = window.fetch;
  window.away = true;
  window.fetch = (...what) => (window.away ? Promise.reject(new TypeError("nobody is there")) : real(...what));
}`;

test("the home page opens without the server, and a story leads back to the others", { skip, timeout: 60_000 }, async () => {
  const page = await visit("", AWAY);
  await page.see("Who swapped the phone?");
  await page.see("Baton is not reachable");
  await page.see("Every story runs on a test network");
  await page.run("window.away = false");
  await page.press("Try now");
  await page.see("Connected again");
  await page.see("Every story runs on Local test chain");
  await page.press("Everyone is honest");
  await page.see("Seller's phone");
  await page.press("Choose another");
  await page.see("Choose who cheats");
  const top = await page.run<number>(`[...document.querySelectorAll("h2")].find((h) => h.innerText === "Choose who cheats").getBoundingClientRect().top`);
  assert.ok(top > 0 && top < 260, `the stories are at ${top}, so nobody has to look for them`);
  assert.deepEqual(page.errors, []);
});

/** Opens the menu and everything that folds out, and returns what reaches over the side of the screen. */
const OVER = `(async () => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  while (!document.querySelector("main > *") || document.querySelector(".waiting, .bones")) await nap(50);
  const wide = document.documentElement.clientWidth, over = new Set();
  const look = (what) => {
    for (const e of document.querySelectorAll(what)) {
      const { left, right, width } = e.getBoundingClientRect();
      if (width && (left < -1 || right > wide + 1)) over.add((e.getAttribute("class") || e.nodeName) + " from " + Math.round(left) + " to " + Math.round(right));
    }
  };
  for (const d of document.querySelectorAll("details")) d.open = true;
  await nap(300);
  look("details, details > *, .net *");
  if (document.documentElement.scrollWidth > wide) over.add("the page is " + document.documentElement.scrollWidth + " wide");
  const menu = document.querySelector(".burger");
  if (menu) {
    menu.click();
    await nap(300);
    look(".top nav, .top nav *");
    menu.click();
  }
  return [...over];
})()`;

test("nothing reaches over the side of a small phone, in any language", { skip, timeout: 60_000 }, async () => {
  const [nobody, spoken] = [`0x${"0".repeat(36)}dEaD`, ["carriers", "carriers/new", "case/12", "back/none", "p/none"]];
  const pages = { en: ["", "how", "phones", "seal", "label", "play/honest"], te: [...spoken, `carriers/${nobody}`], hi: [...spoken, `carriers/${nobody}`] };
  await Promise.all(Object.entries(pages).map(async ([lang, paths]) => {
    const page = await visit(`/#/${paths[0]}`, `localStorage.setItem("baton:lang", '"${lang}"');`);
    await page.ask("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
    for (const path of paths) {
      await page.run(`(location.hash = "#/${path}", new Promise((r) => setTimeout(r, 300)))`);
      assert.deepEqual(await page.run(OVER), [], `/${path} in ${lang}`);
    }
    assert.deepEqual(page.errors, []);
  }));
});

test("a printed copy of the seal does not get past the courier", { skip, timeout: 150_000 }, async () => {
  const page = await visit();
  // The labels come with their picture. A picture that stayed away comes back with the internet.
  await page.see("Somebody opened it on the way");
  await page.run(`{ const i = document.querySelector(".crime img"); i.srcset = ""; i.src = "/art/none.webp"; }`);
  await page.see(/^(?![^]*Somebody opened it on the way)/);
  await page.run(`{ document.querySelector(".crime img").setAttribute("src", "/art/opened-half.webp"); dispatchEvent(new Event("online")); }`);
  await page.see("Somebody opened it on the way");
  // A phone that changes its network is offline for a moment. Nobody has to hear about that.
  await page.run(`dispatchEvent(new Event("offline"))`);
  await new Promise((r) => setTimeout(r, 300));
  assert.doesNotMatch(await page.text(), /connection is gone/);
  await choose(page, "Prints a copy of the seal");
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

test("a link opens a story where two people lie together, and the back button leaves it", { skip, timeout: 150_000 }, async () => {
  const page = await visit("/#/how");
  // The picture of the parts says what still works when one of them is gone.
  await page.press("Our relay");
  await page.see("Any wallet can send the same signed actions");
  await page.press("The contract");
  await page.see("Nobody can do that, and neither can we.");
  await page.press("See it happen");
  await on(page, "Send it to the warehouse", "The warehouse signs for the box");
  await on(page, "Give it to the courier", "The courier signs for the box");
  await on(page, "Take it to the buyer", "Two people sign the same lie");
  await on(page, "Ask the reviewers", "The seller asks the reviewers");
  await on(page, "Let the reviewers vote", "Two of three reviewers name the courier");
  await page.see("−₹20,500");
  await on(page, "Read this case from the blockchain", "The courier was responsible");
  await page.see("The buyer and the courier signed that the seal was whole and the item was wrong.");
  await page.run("history.back()");
  await page.see("The courier and the buyer lie together", 20); // the story starts again
  await page.press("Choose another");
  await page.see("Choose who cheats");
  assert.deepEqual(page.errors, []);
});
