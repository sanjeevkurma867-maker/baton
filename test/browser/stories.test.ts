// Plays stories the way a visitor does, in a real browser. The phones in them really read the seals.
import assert from "node:assert/strict";
import { test } from "node:test";
import live from "../../docs/live.json" with { type: "json" };
import { skip } from "./browser.ts";
import { OVER } from "./fits.ts";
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

/** The server says that it works with the contract on the public network. */
const PUBLIC = `{
  const real = window.fetch;
  window.fetch = async (...what) => {
    const answer = await real(...what);
    return String(what[0]).endsWith("/api/config")
      ? Response.json({ ...await answer.json(), chainId: ${live.chainId}, baton: "${live.baton}" })
      : answer;
  };
}`;

test("cases from the public network are shown there, and on no other network", { skip, timeout: 60_000 }, async () => {
  const here = await visit("/#/how");
  await here.see("The contracts on the local test chain");
  assert.ok(!(await here.text()).includes("Cases this contract has decided"));
  const there = await visit("/#/how", PUBLIC);
  await there.see("Cases this contract has decided");
  const links = await there.run<string[]>(`[...document.querySelectorAll(".decided a")].map((a) => a.getAttribute("href"))`);
  assert.deepEqual(links, [...live.stories, ...live.more].map((c) => c.case));
  for (const link of links) assert.match(link, /^#\/case\/0x[0-9a-f]{64}\/\d+$/);
});

/** Somebody presses a story in the instant it appears. */
const QUICK = `new MutationObserver((_, all) => {
  const story = document.querySelector('a[href="#/play/courier-cash"]');
  if (!story) return;
  all.disconnect();
  story.click();
}).observe(document, { childList: true, subtree: true });`;

test("a story opens, however quickly somebody presses it", { skip, timeout: 60_000 }, async () => {
  const page = await visit("", QUICK);
  await page.see("Choose another");
  assert.equal(await page.run("location.hash"), "#/play/courier-cash");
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
  await page.see("Every story runs on the local test chain");
  await page.press("Everyone is honest");
  await page.see("Seller's phone");
  await page.press("Choose another");
  await page.see("Choose who cheats");
  const top = await page.run<number>(`[...document.querySelectorAll("h2")].find((h) => h.innerText === "Choose who cheats").getBoundingClientRect().top`);
  assert.ok(top > 0 && top < 260, `the stories are at ${top}, so nobody has to look for them`);
  assert.deepEqual(page.errors, []);
});

/** The server answers when somebody is looking at the page already. */
const SLOW = `{
  const real = window.fetch;
  window.fetch = async (...what) => {
    if (String(what[0]).endsWith("/api/config")) while (!window.looking) await new Promise((r) => setTimeout(r, 50));
    return real(...what);
  };
}`;

test("nothing reaches over the side of a small phone, in any language", { skip, timeout: 60_000 }, async () => {
  const [nobody, spoken] = [`0x${"0".repeat(36)}dEaD`, ["carriers", "carriers/new", "case/12", "back/none", "p/none"]];
  const pages = { en: ["", "how", "phones", "seal", "label", "warehouse", "play/honest"], te: [...spoken, `carriers/${nobody}`], hi: [...spoken, `carriers/${nobody}`] };
  await Promise.all(Object.entries(pages).map(async ([lang, paths]) => {
    const page = await visit(`/#/${paths[0]}`, `localStorage.setItem("baton:lang", '"${lang}"'); ${SLOW}`);
    for (const path of paths) {
      await page.run(`(location.hash = "#/${path}", new Promise((r) => setTimeout(r, 300)))`);
      for (const width of [320, 360]) {
        await page.ask("Emulation.setDeviceMetricsOverride", { width, height: 640, deviceScaleFactor: 1, mobile: true });
        assert.deepEqual(await page.run(OVER), [], `/${path} in ${lang} on a screen that is ${width} wide`);
      }
    }
    assert.deepEqual(page.errors, []);
  }));
});

test("going back leads to the place where somebody was reading", { skip, timeout: 60_000 }, async () => {
  const page = await visit("/#/how");
  await page.ask("Emulation.setDeviceMetricsOverride", { width: 390, height: 740, deviceScaleFactor: 1, mobile: true });
  const at = () => page.run<number>("Math.round(scrollY)");
  const comes = async (to: number) => {
    const end = Date.now() + 8_000;
    while (Math.abs(await at() - to) > 2 && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
    assert.ok(Math.abs(await at() - to) <= 2, `it is at ${await at()}, and somebody was reading at ${to}`);
  };
  const show = (words: string) => page.run(`[...document.querySelectorAll("main a")].find((a) => a.innerText.trim() === "${words}").scrollIntoView({ block: "center", behavior: "instant" })`);
  await page.see("See it happen");
  await show("See it happen");
  const reading = await at();
  assert.ok(reading > 2_000, "far down on a long page");
  await page.press("See it happen");
  await page.see("The courier and the buyer lie together");
  assert.equal(await at(), 0, "another page begins at its top");
  await page.run("history.back()");
  await page.see("One honest person against everybody else");
  await comes(reading);
  await page.run("setTimeout(() => location.reload())");
  await new Promise((r) => setTimeout(r, 500));
  await page.see("One honest person against everybody else");
  await comes(reading);

  await page.run(`location.hash = "#/"`);
  await page.see("Hand over a real box");
  await show("Print the label");
  const choosing = await at();
  await page.press("Print the label");
  await page.see("Labels for the seal");
  await page.press("Go back"); // it leads to the page they came from, and not always to the same one
  await page.see("Hand over a real box");
  await comes(choosing);
  assert.deepEqual(page.errors, []);
});

test("the parcel on the home page stays on the screen, even when somebody turns the phone", { skip, timeout: 60_000 }, async () => {
  const page = await visit();
  await page.see("Choose who cheats");
  await page.run(`{ window.most = 0; setInterval(() => { most = Math.max(most, document.documentElement.scrollWidth - document.documentElement.clientWidth); }, 16); }`);
  for (const [width, height] of [[740, 360], [360, 740], [320, 640]]) {
    await page.ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    // In this story the box stands at the last house. It slides there for a second.
    await page.run(`document.querySelector('a[href="#/play/honest"]').dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))`);
    await new Promise((r) => setTimeout(r, 1300));
    const [at, over] = await page.run<[string, string[]]>(`(() => {
      const walker = document.querySelector(".walker"), wide = document.documentElement.clientWidth;
      return [walker.style.getPropertyValue("--at"), [walker, ...walker.querySelectorAll("span")].filter((e) => e.getBoundingClientRect().right > wide).map((e) => e.innerText)];
    })()`);
    assert.equal(at, "3", "it is at the last house");
    assert.deepEqual(over, [], `on a screen that is ${width} wide`);
  }
  assert.equal(await page.run("most"), 0, "the page was never wider than the screen");
  assert.deepEqual(page.errors, []);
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
