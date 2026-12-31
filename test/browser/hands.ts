// A table and four phones in one real browser. Each phone may speak its own language, and these
// helpers press the same buttons in any of them.
import type { Place } from "../../web/src/story/world.ts";
import { tell, type Lang, type Sentence, type Values } from "../../web/src/words.ts";
import type { Browser, Page } from "./browser.ts";

const ROLE: Record<Place, Sentence> = { seller: "Seller", warehouse: "Warehouse", courier: "Courier", buyer: "Buyer" };
export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One phone in somebody's hand. */
export class Hand {
  readonly page: Page;
  readonly lang: Lang;
  constructor(page: Page, lang: Lang) { this.page = page; this.lang = lang; }
  say = (s: Sentence, values?: Values) => tell(this.lang, values ? [s, values] : s);
  see = (s: Sentence, values?: Values, seconds = 10) => this.page.see(this.say(s, values), seconds);
  press = (s: Sentence, values?: Values) => this.page.press(this.say(s, values));

  /** English that nobody translated. The top of the website speaks only English. Names, units, addresses and what the seller typed stay as they are. */
  async english(): Promise<string[]> {
    if (this.lang === "en") return [];
    const text = await this.page.run<string>(`(() => {
      const skip = "header, input, select, dd, .item b, .bar [role=group], svg";
      const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const out = [];
      while (all.nextNode()) if (all.currentNode.parentElement.checkVisibility() && !all.currentNode.parentElement.closest(skip)) out.push(all.currentNode.data);
      return out.join(" ");
    })()`);
    return (text.replace(/0x[\da-f…]+/gi, "").match(/[A-Za-z]{2,}/g) ?? []).filter((w) => !["Baton", "https", "Phone", "GB", "black"].includes(w));
  }
}

export type Party = { desk: Page; link: string; codes: [string, string] } & Record<Place, Hand>;

/** Gives a page a camera that sees whatever the test holds in front of it. */
const EYE = `(() => {
  const board = document.createElement("canvas");
  board.width = board.height = 1000;
  const g = board.getContext("2d");
  const blank = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#6b6259"; g.fillRect(0, 0, 1000, 1000); };
  blank();
  navigator.mediaDevices.getUserMedia = async () => {
    setInterval(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, 1, 1); }, 60); // a camera never stands still
    return board.captureStream(20);
  };
  window.eye = async (png) => {
    const seen = new Image();
    seen.src = "data:image/png;base64," + png;
    await seen.decode();
    blank();
    g.translate(500, 500);
    g.rotate(0.06); // nobody holds a phone straight
    g.drawImage(seen, -350, -350, 700, 700);
  };
})()`;

/** Holds one phone over the moving code on another, until it says that it has read all of it. */
export async function scan(who: Hand, from: Hand, then: Sentence) {
  await who.press("Scan the other phone");
  const done = who.say(then);
  for (const end = Date.now() + 15_000; !(await who.page.text()).includes(done); ) {
    if (Date.now() > end) throw new Error(`It never read the code. The page says:\n${await who.page.text()}`);
    const png = await from.page.shot(".moving .code");
    await who.page.run(`eye(${JSON.stringify(png.toString("base64"))})`);
    await pause(90);
  }
}

/** Sets a table and lets four phones join it. `eyes`: the phones look at each other, not at a film. */
export async function sit(chrome: Browser, url: string, { langs = {}, fingers = [], eyes = false, phones = chrome }: {
  langs?: Partial<Record<Place, Lang>>; fingers?: Place[]; eyes?: boolean; phones?: Browser;
} = {}): Promise<Party> {
  const desk = await chrome.device(`${url}/#/phones`);
  await desk.press("Start");
  await desk.see("Scan this with each phone");
  const read = (what: string) => desk.run<string[]>(`[...document.querySelectorAll(${JSON.stringify(what)})].map((e) => e.dataset.text)`);
  // The code on the table may hold this computer's Wi-Fi address, and there a phone lends no fingerprint and no camera.
  const link = (await read(".joincode .code"))[0].replace(/^https?:\/\/[^/]+/, url);
  const codes = (await read(".seals .code")) as [string, string];
  const hands = await Promise.all((Object.keys(ROLE) as Place[]).map(async (role) => {
    const lang = langs[role] ?? "en";
    const finger = fingers.includes(role);
    const hand = new Hand(await (role === "buyer" ? phones : chrome).device(link, { finger, lang: `${lang}-IN`, script: eyes ? EYE : "" }), lang);
    await hand.see("Who are you?");
    if (finger) await hand.press("With my fingerprint or face");
    await hand.press(ROLE[role]);
    await hand.see(finger && role !== "buyer" ? "Put money behind your promise" : role === "seller" ? "Pack the box" : "You are the {role}", { role });
    return [role, hand] as const;
  }));
  return { desk, link, codes, ...(Object.fromEntries(hands) as Record<Place, Hand>) };
}

type Inside = "The right item" | "The wrong item" | "I will open it later";
/** One handover with a printed seal: the receiver checks the box and signs, then the giver signs. */
export async function pass(t: Party, from: Place, to: Place, seal: string, { inside, cash = false, photo }: {
  inside?: Inside; cash?: boolean; photo?: (step: string, hand: Hand) => Promise<unknown>;
} = {}) {
  const [giver, taker] = [t[from], t[to]];
  await taker.see("The {holder} has a box for you", { holder: from });
  await photo?.("ready", taker);
  await point(taker, seal);
  await taker.see("The seal is whole");
  await taker.press("No scale? Use the packed weight");
  if (inside) await taker.press(inside);
  if (cash) await taker.press("I gave the {holder} ₹20,000 in cash", { holder: from });
  await photo?.("checked", taker);
  const wrong = inside === "The wrong item";
  await taker.press(wrong ? "Sign: this is the wrong item" : "Sign: I have it, in good condition");
  await giver.see(wrong ? "The {to} says the item is wrong" : "The {to} checked the box", { to });
  await photo?.("asked", giver);
  if (wrong) await giver.press("Sign: I saw it too");
  else await giver.press("Sign: I gave it to the {to}", { to });
}

/** Everything up to the moment the buyer has paid and the seller holds a closed box. */
export async function order(t: Party, { cash = false } = {}) {
  await point(t.seller, t.codes[0]);
  await t.seller.see("The phone knows this seal.");
  if (cash) await t.seller.press("In cash, at the door");
  await t.seller.press("Offer it for ₹20,000");
  await Promise.all((["warehouse", "courier"] as const).map((r) => t[r].press("Take the job")));
  await t.buyer.press(cash ? "Order it" : "Pay ₹20,000");
  await t.seller.see("You have the box");
}

/** What a phone's own camera app does with the printed code of a seal: it opens the link. */
export const point = (hand: Hand, code: string) => hand.page.run(`location.href = ${JSON.stringify(code)}`);
