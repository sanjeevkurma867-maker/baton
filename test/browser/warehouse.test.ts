// Runs the belt the way a visitor does, in a real browser. The camera over it really reads the seals.
import assert from "node:assert/strict";
import { test } from "node:test";
import { skip, type Page } from "./browser.ts";
import { hurry, stage } from "./stage.ts";

const { visit, wait } = stage(8698);
const each = (page: Page, what: string) => page.run<string[]>(`[...document.querySelectorAll(${JSON.stringify(what)})].map((e) => e.innerText.trim())`);

test("six boxes pass the camera, and each loss is paid by whoever signed last", { skip, timeout: 150_000 }, async () => {
  const page = await visit("/#/warehouse");
  await page.ask("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.press("Start the belt", 40);
  for (const title of ["Every box signs for itself", "The camera does not like box 3", "The courier does not take box 3", "Five boxes left, and one stayed"]) await page.see(title, 60);
  await page.see("1 transaction, 5 private receipts");
  const [with_, still] = ["With the courier", "Still with the warehouse"];
  assert.deepEqual(await each(page, ".parcels em"), [with_, with_, still, with_, with_, with_]);

  await page.press("A thief takes the courier's scanner");
  await page.see("One signature stops the stolen scanner", 20);
  await page.press("Two parcels never arrive");
  await page.see("The receipts say who had them last", 30);
  assert.deepEqual(await each(page, ".parcels em"), [with_, with_, "Missing. The warehouse answers for it", with_, "Missing. The courier answers for it", with_]);
  await page.press("Sign with the stolen scanner");
  await page.see("The contract refuses the stolen scanner", 20);
  await page.see("The receiver did not sign this.");

  await hurry(page);
  await page.press("Let the time run out");
  await wait(31);
  await page.see("Each loss was paid by whoever signed last", 30);
  assert.deepEqual(await each(page, ".moves b"), ["+₹19,998", "−₹14,999", "−₹4,999"]);
  assert.deepEqual(await each(page, ".parcels [data-look=paid]"), ["Paid by the warehouse", "Paid by the courier"]);

  await page.press("Read the watch's case");
  await page.see("The warehouse was responsible", 20);
  assert.deepEqual(page.errors, []);
});

test("on a small and slow phone the page moves up to the belt when it starts", { skip, timeout: 90_000 }, async () => {
  const page = await visit("/#/warehouse");
  await page.ask("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await page.see("Start the belt", 40);
  await page.ask("Emulation.setCPUThrottlingRate", { rate: 8 }); // Safari's engine has no such switch, and stays quick
  await page.press("Start the belt");
  await page.see("Every box signs for itself", 40);
  const [moved, below, read] = await page.run<[number, number, string]>(`(async () => {
    for (let k = 0, at = -1; k < 60 && (!scrollY || scrollY !== at); k++) { // it glides there
      at = scrollY;
      await new Promise((r) => setTimeout(r, 150));
    }
    const title = document.querySelector(".dock h2");
    return [scrollY, title.getBoundingClientRect().top - document.querySelector(".top").clientHeight, document.activeElement.innerText];
  })()`);
  assert.ok(moved > 0 && below >= 0, `the page moved up by ${moved}, and the title is ${below} below the menu`);
  assert.equal(read, "Every box signs for itself");
  assert.deepEqual(page.errors, []);
});

/** Nobody answers until `away` is false. */
const AWAY = `{
  const real = window.fetch;
  window.away = true;
  window.fetch = (...what) => (window.away ? Promise.reject(new TypeError("nobody is there")) : real(...what));
}`;

test("the page can be read without the server, and everybody can put in the numbers of their own warehouse", { skip, timeout: 60_000 }, async () => {
  const page = await visit("/#/warehouse", AWAY);
  await page.see("Connecting to the blockchain");
  for (const words of ["₹2.88 for each parcel", "one loss in 277 parcels", "₹24 lakh locked"]) await page.see(words);
  for (const [what, n] of [["Price of a parcel", "2000"], ["Parcels a day", "10000"], ["Days on the road", "5"]]) await page.type(what, n);
  for (const words of ["₹7.88 for each parcel", "one loss in 253 parcels", "₹10 crore locked"]) await page.see(words);

  await page.run("window.away = false");
  await page.press("Try now");
  await page.see("Start the belt", 40);
  assert.deepEqual(page.errors, []);
});
