// The way most orders in India go: cash at the door. Here with a fingerprint on every phone, and with a return.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { launch, skip, type Browser } from "./browser.ts";
import { roundTrip, sit } from "./hands.ts";

let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (skip) return;
  [env, chrome] = await Promise.all([setup(8683, { pages: true }), launch()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});

const everyone = ["seller", "warehouse", "courier", "buyer"] as const;

test("everybody signs with a fingerprint, the buyer pays at the door, and the item comes back", { skip, timeout: 150_000 }, async () => {
  const url = env.url.replace("127.0.0.1", "localhost"); // a fingerprint needs a name, not a number
  const t = await sit(chrome, url, { langs: { warehouse: "hi", courier: "te" }, fingers: [...everyone] });
  await roundTrip(t);
  await t.desk.see("The item went back to the seller");
  for (const p of [t.desk, ...everyone.map((r) => t[r].page)]) assert.deepEqual(p.errors, []);
});
