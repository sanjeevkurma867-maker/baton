// A courier without money for a bond, and the people who stand behind them, each on a phone of their own.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setup } from "../setup.ts";
import { launch, skip, type Browser, type Page } from "./browser.ts";
import { Hand, order, pass, sit } from "./hands.ts";

let env: Awaited<ReturnType<typeof setup>>;
let chrome: Browser;
before(async () => {
  if (!skip) [env, chrome] = await Promise.all([setup(8689, { pages: true }), launch()]);
});
after(() => {
  chrome?.stop();
  env?.stop();
});
/** Time passes. A page looks at the chain's clock when it opens, and then once a minute. */
const later = async (seconds: number, ...pages: Page[]) => {
  await env.chain.until((await env.chain.now()) + seconds);
  await Promise.all(pages.map((p) => p.ask("Page.reload")));
};
const codeOn = (hand: Hand) => hand.page.run<string>(`document.querySelector(".joincode .code").dataset.text`);

test("people stand behind a courier, who loses the parcel", { skip, timeout: 150_000 }, async () => {
  const t = await sit(chrome, env.url, { langs: { courier: "hi" } });
  const { courier, desk } = t;
  await courier.press("Ask people to stand behind me");
  await courier.see("Put in a part of your own first");
  await desk.see("Stand behind the courier");
  await courier.press("Put in {money}", { money: "₹2,500" });
  await courier.see("{have} of {money}", { have: "₹2,500", money: "₹20,500" });
  await courier.page.type(courier.say("Your name, if you want them to see it"), "రవి");
  assert.deepEqual(await courier.english(), []);
  const link = await codeOn(courier);
  assert.equal(await desk.run(`document.querySelector(".joincode .code").dataset.text`), link.slice(0, link.lastIndexOf("/")), "the big screen has the same link, without the name");

  const aunt = new Hand(await chrome.device(link, { lang: "te-IN" }), "te");
  await aunt.see("Stand behind {name}", { name: "రవి" });
  await aunt.see("This is not enough for a ₹20,000 parcel yet.");
  assert.deepEqual(await aunt.english(), []);
  await aunt.press("Put in {money}", { money: "₹20,000" });
  await aunt.see("Your part");
  assert.deepEqual(await aunt.english(), []);
  await courier.see("{money} stands behind you.", { money: "₹22,500" }); // nobody had to press anything

  await t.seller.see("Who carries it");
  await t.seller.see("No parcels yet");
  await order(t);
  await pass(t, "seller", "warehouse", t.codes[0]);
  await pass(t, "warehouse", "courier", t.codes[0]);
  await aunt.press("I want my money back");
  await aunt.see("until you can take it out");
  await later(61);
  await aunt.see("Your money is covering a parcel. You can take it out as soon as that is delivered.");

  await later(300, t.buyer.page);
  await t.buyer.press("It never came");
  await courier.see("The contract has asked the {who} to show who took the box.", { who: "seller" });
  await env.watch(); // the receipts say that the courier took it
  await courier.see("The contract says you have the box");
  await courier.page.run(`{ const real = window.fetch; let tries = 0; window.fetch = (...a) =>
    String(a[1]?.body).includes("eth_getLogs") && tries++ < 8 ? Promise.reject(new Error("No signal")) : real(...a); }`);
  await later(45, desk);
  await courier.see("The {who} was responsible", { who: "courier" }, 20);
  await aunt.see("You put in {money}. The rest paid for a lost parcel.", { money: "₹20,000" });
  await aunt.see("After a loss, the carrier still owes the backers {money}.", { money: "₹17,500" });
  await aunt.press("I want my money back");
  await aunt.see("until you can take it out");
  await later(62);
  await aunt.press("Take it out");
  await aunt.see("{money} is back in your own account.", { money: "₹2,500" });

  await courier.press("See your record");
  await courier.see("Public record");
  await courier.page.press(courier.say("Read case {id}", { id: "0x" }).split("0x")[0].trim());
  await courier.see("Everything public about this order");
  assert.deepEqual([...courier.page.errors, ...aunt.page.errors, ...desk.errors], []);
});

test("somebody starts as a courier on the website, and everyone can look them up", { skip, timeout: 150_000 }, async () => {
  const me = new Hand(await chrome.device(`${env.url}/#/carriers/new`), "en");
  await me.page.type("Your name", "Asha");
  await me.press("Put in {money}", { money: "₹2,500" });
  await me.page.see("Asha");
  await me.see("{money} of your own part is not needed right now.", { money: "₹2,500" });
  const link = await codeOn(me);
  assert.match(link, /\/#\/back\/0x[0-9a-fA-F]{40}\/Asha$/);
  const at = /0x[0-9a-fA-F]{40}/.exec(link)![0];

  const friend = new Hand(await chrome.device(link.replace("127.0.0.1", "localhost"), { finger: true }), "en");
  await friend.press("With my fingerprint or face");
  await friend.page.press("₹10,000");
  await friend.press("Put in {money}", { money: "₹10,000" });
  await friend.see("Your part");
  await me.see("{money} of your own part is not needed right now.", { money: "₹1,499" }); // a tenth of the rest has to stay
  await me.press("Take it out");
  await me.see("More people can join when you put in more of your own.");

  const stranger = new Hand(await chrome.device(`${env.url}/#/carriers`, { lang: "hi-IN" }), "hi");
  await stranger.see("Would you give them your parcel?");
  await stranger.page.see(at.slice(0, 6));
  assert.deepEqual(await stranger.english(), []);
  await stranger.page.type(stranger.say("Look up an address"), at.slice(0, 30));
  await stranger.press("Look it up");
  await stranger.see("An address begins with {start}, and 40 letters and numbers follow.", { start: "0x" });
  await stranger.page.type(stranger.say("Look up an address"), at);
  await stranger.press("Look it up");
  await stranger.see("Money behind this carrier");
  assert.doesNotMatch(await stranger.page.text(), /Asha/, "a name stays with the people who got the link");
  assert.deepEqual([...me.page.errors, ...friend.page.errors, ...stranger.page.errors], []);
});
