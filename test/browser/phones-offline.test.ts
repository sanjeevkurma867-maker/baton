// The internet is gone: no website, no mailbox, no relay and no chain. The phones look at each other.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Place } from "../../web/src/story/world.ts";
import { setup } from "../setup.ts";
import { launch, skip, type Browser } from "./browser.ts";
import { order, point, scan, sit } from "./hands.ts";

let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (!skip) [env, chrome] = await Promise.all([setup(8674, { pages: true }), launch()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});

test("a box reaches the buyer with no internet, and the contract hears about it later", { skip, timeout: 150_000 }, async () => {
  const t = await sit(chrome, env.url.replace("127.0.0.1", "localhost"), { eyes: true, fingers: ["courier"], langs: { buyer: "te" } });
  await t.courier.press("Post the bond");
  await order(t);
  await env.dark();
  const everyone = ["seller", "warehouse", "courier", "buyer"] as const;
  await Promise.all(everyone.map((r) => t[r].see("No internet. You can still hand over the box, because the phones can read each other's codes.")));
  await t.desk.see("The connection is gone. What you see is the last we heard.", 20);

  const give = async (from: Place, to: Place) => {
    const [giver, taker] = [t[from], t[to]];
    await scan(taker, giver, "Read. Now check the box and sign.");
    await point(taker, t.codes[0]);
    await taker.see("The seal is whole");
    await taker.press("No scale? Use the packed weight");
    if (to === "buyer") await taker.press("The right item");
    await taker.press("Sign: I have it, in good condition");
    await taker.see("Show this to the {who}. When the {who} has signed, scan that phone.", { who: from });
    await scan(giver, taker, "Read. Look at what they found, and sign.");
    await giver.press("Sign: I gave it to the {to}", { to });
    await giver.see("Show this to the {who}. It says that the box is theirs now.", { who: to });
    await scan(taker, giver, "Read. This phone has the receipt now.");
  };
  await give("seller", "warehouse");
  await t.warehouse.see("You have the box");
  await give("warehouse", "courier");
  await give("courier", "buyer");
  await t.buyer.see("It is yours");
  assert.deepEqual(await t.buyer.english(), []);

  // The buyer's phone restarts at the door. There is no server to load the page from.
  await t.buyer.page.ask("Page.reload");
  await t.buyer.see("It is yours");
  await t.buyer.see("Both people signed. The contract does not know yet, and this phone tells it as soon as there is internet.");

  await env.light();
  await t.desk.see("Connected again", 20);
  await t.seller.see("You have been paid ₹19,600", {}, 25);
  await t.desk.see("The buyer has it", 25);
  await t.desk.see("Delivery is recorded and the seller is paid");
  for (const r of everyone) assert.deepEqual(t[r].page.errors, [], r);
});
