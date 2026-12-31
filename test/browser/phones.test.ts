// The phone screens in a real browser, in all three languages.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { Browser, chromePath } from "./chrome.ts";
import { order, pass, point, sit } from "./hands.ts";

const skip = !chromePath && "Chrome is not installed";
let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
let url: string;
before(async () => {
  if (skip) return;
  [env, chrome] = await Promise.all([setup(8671, { pages: true }), new Browser().start()]);
  url = env.url.replace("127.0.0.1", "localhost"); // a fingerprint needs a name, not a number
});
after(() => {
  chrome?.stop();
  env?.stop();
});

const everyone = ["seller", "warehouse", "courier", "buyer"] as const;

test("a parcel goes out and back, and nobody reads a word of English", { skip, timeout: 150_000 }, async () => {
  const t = await sit(chrome, url, { langs: { seller: "te", warehouse: "hi", courier: "te", buyer: "hi" }, fingers: ["courier"] });
  const plain = async (step: string) => {
    for (const r of everyone) assert.deepEqual(await t[r].english(), [], `${step}: the ${r}`);
  };
  await plain("joined");
  await t.courier.press("Post the bond");
  await order(t);
  await plain("ordered");
  await pass(t, "seller", "warehouse", t.codes[0], { photo: plain });
  await pass(t, "warehouse", "courier", t.codes[0]);
  await pass(t, "courier", "buyer", t.codes[0], { inside: "The right item", photo: plain });
  await t.seller.see("You have been paid ₹19,600");
  await plain("delivered");
  await t.buyer.press("Return it");
  await t.courier.press("It matches");
  await point(t.courier, t.codes[1]);
  await t.courier.press("No scale? Use the packed weight");
  await plain("returning");
  await t.courier.press("Sign: I have it, in good condition");
  await t.buyer.press("Sign: I gave it to the {to}", { to: "courier" });
  await pass(t, "courier", "warehouse", t.codes[1]);
  await pass(t, "warehouse", "seller", t.codes[1], { inside: "The right item" });
  await t.seller.see("The item went back to the seller");
  await t.seller.press("Take it out");
  await t.seller.see("{money} is back in your own account.", { money: "₹30,400" });
  await plain("finished");
  await t.buyer.press("See how it was decided");
  await t.buyer.see("What the contract recorded");
  await t.desk.see("The item went back to the seller");
  for (const r of everyone) assert.deepEqual(t[r].page.errors, [], r);
  assert.deepEqual(t.desk.errors, []);
});
