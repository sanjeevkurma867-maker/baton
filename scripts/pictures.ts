// Takes the pictures in the README, and the screen of the phone that the studio draws. All of them show the
// real site. The seal in front of the camera is drawn by a computer.
//
//   npm run pictures               every picture, on a fresh local chain
//   npm run pictures -- play seal  only these: home, play, warehouse, parts, carrier, seal, codes, screen, preview
//   npm run pictures -- https://…  home, play, warehouse and carrier again, on a site that uses the public network
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dice, draw, scatter } from "../shared/seal/draw.ts";
import { launch, type Browser } from "../test/browser/browser.ts";
import { Page } from "../test/browser/chrome.ts";
import { filmOf } from "../test/browser/film.ts";
import { Hand, order, pass, pause, point, scan, sit } from "../test/browser/hands.ts";
import { hurry } from "../test/browser/stage.ts";
import { setup } from "../test/setup.ts";

const words = process.argv.slice(2);
const names = words.filter((w) => !w.startsWith("http"));
const live = words.find((w) => w.startsWith("http"))?.replace(/\/+$/, "");
/** On a public network we take the pictures that say which network it is. */
const wanted = (name: string) => names.length ? names.includes(name) : !live || ["home", "play", "warehouse", "carrier"].includes(name);
if (live) Page.patience = 60;
const home = mkdtempSync(join(tmpdir(), "baton-pictures-"));
const film = join(home, "seal.y4m");
const roll = dice(11);
filmOf(draw(scatter(roll, "mustard")), film, roll, { pictures: 28, all: true });

const online = (url: string) => ({
  url, stop() {}, dark(): never { throw new Error("Only a site on this computer can lose its connection for a picture."); },
});
const [env, chrome, camera] = await Promise.all([live ? online(live) : setup(8761, { pages: true }), launch(), launch(film)]);
const size = (page: Page, width: number, height: number, sharp: number, mobile = false) =>
  page.ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: sharp, mobile });

/** Takes what lies between the top of one thing and the end of another, or the whole screen. */
async function take(page: Page, to: string, from?: string, until = from, edge = 0) {
  const clip = from && await page.run<object>(`(() => {
    const a = document.querySelector(${JSON.stringify(from)}).getBoundingClientRect(), b = document.querySelector(${JSON.stringify(until)}).getBoundingClientRect();
    const [x, y] = [Math.min(a.left, b.left) + scrollX - ${edge}, a.top + scrollY - ${edge}];
    return { x, y, width: Math.max(a.right, b.right) + scrollX + ${edge} - x, height: b.bottom + scrollY + ${edge} - y, scale: 1 };
  })()`);
  const { data } = await page.ask<{ data: string }>("Page.captureScreenshot", {
    ...(to.endsWith(".png") ? { format: "png" } : { format: "jpeg", quality: 86 }), captureBeyondViewport: !!clip, ...(clip && { clip }),
  });
  writeFileSync(to, Buffer.from(data, "base64"));
  console.log(to, `${Math.round((data.length * 3) / 4096)} KB`);
}

/** Seller, warehouse and courier have signed, the buyer has paid, and the warehouse stands in front of the box. */
async function atTheWarehouse(browser: Browser, lang: "te" | "en") {
  const t = await sit(browser, env.url, { langs: { warehouse: lang } });
  await t.seller.press("Make a seal with mustard seeds");
  await t.seller.see("The phone knows this seal.", {}, 40);
  await t.seller.press("Offer it for ₹20,000");
  await Promise.all([t.warehouse.press("Take the job"), t.courier.press("Take the job")]);
  await t.buyer.press("Pay ₹20,000");
  await t.warehouse.see("The {holder} has a box for you", { holder: "seller" }, 30);
  return t.warehouse;
}
/** The phone has found the seeds, and looks a second time while somebody tilts it. */
async function looking(hand: Hand, width: number, height: number) {
  await size(hand.page, width, height, 2, true);
  await hand.press("Check the seal");
  for (const end = Date.now() + 30_000; Date.now() < end; await pause(40)) {
    if (await hand.page.run(`document.querySelectorAll(".finder.done circle").length > 60`)) return;
  }
  throw new Error("The phone never read the seal.");
}

const jobs: Record<string, () => Promise<unknown>> = {
  async home() {
    const page = await chrome.device(env.url);
    await size(page, 1280, 760, 1.5);
    await page.see("Who swapped the phone?");
    await pause(2200);
    await take(page, "docs/images/home.jpg", ".top", ".opening");
  },
  /** What people see when somebody sends them a link. */
  async preview() {
    const page = await chrome.device(env.url);
    await size(page, 1200, 630, 1);
    await page.see("Who swapped the phone?");
    await page.run(`{
      for (const e of document.querySelectorAll(".top nav, .top details, .opening .row, .opening .figures")) e.style.display = "none";
      const o = document.querySelector(".opening"), w = o.querySelector(".wrap");
      o.style.minHeight = "562px"; w.style.alignItems = "center";
    }`);
    await pause(2200);
    await take(page, "web/public/preview.jpg");
  },
  async play() {
    const page = await chrome.device(`${env.url}/#/play/courier-steals`);
    await size(page, 1280, 900, 1.5);
    if (!live) await hurry(page);
    for (const button of ["Send it to the warehouse", "Give it to the courier", "Take it to the buyer"]) await page.press(button, 40);
    await page.see("The buyer's phone refuses the box", 40);
    await pause(2000);
    await take(page, "docs/images/play.jpg", ".theatre", ".desk .phone", 0);
  },
  /** The moment when one box stands to the side and the next one is under the camera. */
  async warehouse() {
    const page = await chrome.device(`${env.url}/#/warehouse`);
    await size(page, 1280, 1000, 1.5);
    await page.press("Start the belt", 60);
    await page.see("Box 4: whole", 60);
    await pause(450);
    await take(page, "docs/images/warehouse.jpg", ".dockside");
  },
  async parts() {
    const page = await chrome.device(`${env.url}/#/how`);
    await size(page, 1280, 900, 2);
    await page.see("How the parts fit together");
    // The picture is about the parts, and not about the chain that it happened to run on. The menus stay where they are
    // while the page moves, so they would lie over it.
    await page.run(`{
      const w = document.createTreeWalker(document.querySelector(".onchain h3"), NodeFilter.SHOW_TEXT); w.nextNode().data = "Blockchain";
      for (const menu of document.querySelectorAll(".top, .jump")) menu.style.display = "none";
    }`);
    await page.run(`{ document.querySelector(".map").scrollIntoView({ behavior: "instant" }); Promise.all([...document.querySelectorAll(".map img")].map((i) => i.complete || i.decode())); }`);
    await pause(900);
    await take(page, "docs/images/parts.jpg", ".map", ".map", 14);
  },
  async carrier() {
    const t = await sit(chrome, env.url);
    await t.courier.press("Ask people to stand behind me");
    await t.courier.see("Put in a part of your own first");
    await t.courier.press("Put in {money}", { money: "₹2,500" });
    await t.courier.see("{have} of {money}", { have: "₹2,500", money: "₹20,500" });
    const link = await t.courier.page.run<string>(`document.querySelector(".joincode .code").dataset.text`);
    const aunt = new Hand(await chrome.device(link.replace(/^https?:\/\/[^/]+/, env.url)), "en");
    await aunt.press("Put in {money}", { money: "₹20,000" });
    await aunt.see("Your part");
    await t.courier.see("{money} stands behind you.", { money: "₹22,500" });
    await order(t);
    await pass(t, "seller", "warehouse", t.codes[0]);
    await pass(t, "warehouse", "courier", t.codes[0]);
    await pass(t, "courier", "buyer", t.codes[0], { inside: "The right item" });
    await t.courier.see("The money in your bond is free again.");
    const page = await chrome.device(`${env.url}/#/carriers/${/0x[0-9a-fA-F]{40}/.exec(link)![0]}`);
    await size(page, 1000, 760, 2);
    await page.see("Public record");
    await pause(1800);
    await take(page, "docs/images/carrier.jpg");
  },
  async seal() {
    const warehouse = await atTheWarehouse(camera, "te");
    await looking(warehouse, 390, 800);
    await take(warehouse.page, "docs/images/seal.jpg");
  },
  async screen() {
    const warehouse = await atTheWarehouse(camera, "en");
    await looking(warehouse, 360, 766);
    await take(warehouse.page, "scripts/studio/screen.png");
  },
  async codes() {
    const t = await sit(chrome, env.url, { eyes: true, langs: { warehouse: "te" } });
    await order(t);
    await env.dark();
    await Promise.all([t.seller, t.warehouse].map((h) => h.see("No internet. You can still hand over the box, because the phones can read each other's codes.")));
    await scan(t.warehouse, t.seller, "Read. Now check the box and sign.");
    await point(t.warehouse, t.codes[0]);
    await t.warehouse.press("No scale? Use the packed weight");
    await t.warehouse.press("Sign: I have it, in good condition");
    await t.warehouse.see("You have signed");
    await size(t.warehouse.page, 390, 800, 2, true);
    await pause(900);
    await take(t.warehouse.page, "docs/images/codes.jpg");
  },
};

const run = (name: string) => jobs[name]().catch((e: Error) => { console.error(`${name}: ${e.message}`); process.exitCode = 1; });
await Promise.all(Object.keys(jobs).filter((n) => wanted(n) && n !== "codes" && n !== "screen").map(run));
if (wanted("screen")) await run("screen");
// This one cuts everybody off from the internet, so it comes last.
if (wanted("codes")) await run("codes");
chrome.stop();
camera.stop();
env.stop();
rmSync(home, { recursive: true, force: true });
process.exit();
