// What happens on the screen while each sentence is spoken. Nothing here is acted out: the clicks,
// the seals, the signatures and the transactions are the same as for anyone who opens the site.
import { sit } from "../../test/browser/hands.ts";
import { pause, type Camera } from "./camera.ts";
import type { Line } from "./lines.ts";

/** `skip` lets a test chain jump ahead. On a public chain it does nothing, and the wait is cut out of the film. */
export type Set = { url: string; live: boolean; skip: (seconds: number) => Promise<unknown>; links: string[] };
export type Scene = (cam: Camera, set: Set) => Promise<void>;

const go = (cam: Camera, path: string) => cam.page.run(`location.hash = ${JSON.stringify(path)}`);
const column = (n: number, rows = "") => `.compare tr${rows} > :nth-child(${n})`;

const problem: Scene = async (cam, { url }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  // The box is on its way to the buyer, and it opens while the first sentence is spoken.
  await cam.page.run(`new Promise((done) => { const t = setInterval(() => { if (document.querySelector(".walker").style.getPropertyValue("--at") === "2") { clearInterval(t); done(true); } }, 30); })`);
  await cam.roll();
  await pause(700);
  await cam.say("1.1");
  await cam.scroll(".cheats .head", 22);
  const place = (n: number) => () => cam.ring(`.street > :nth-child(${n}), .chooser > :nth-child(${n}) h3`);
  await cam.say("1.2", [[0.27, place(1)], [0.43, place(2)], [0.63, place(3)], [0.82, place(4)]]);
  await cam.ring();
  await cam.scroll(".asks");
  await cam.say("1.3", [[0.1, () => cam.ring(".asks dl > :nth-child(-n+2)")]]);
  await cam.ring();
  await cam.scroll(".compare", -44);
  await cam.say("1.4", [[0.02, () => cam.ring(column(2, ":nth-child(-n+3)"))]]);
  await cam.say("1.5", [[0, () => cam.ring(column(2, ":nth-child(3)"))]]);
  await cam.say("1.6", [[0, () => cam.ring(column(3))]]);
  await cam.ring();
};

const seal: Scene = async (cam, { url }) => {
  await cam.open(`${url}/#/seal`);
  await cam.see("What happens to it on the way?", 40);
  await cam.note("These seals are drawn by a computer", "left");
  await cam.roll();
  await cam.say("2.1", [
    [0.36, () => cam.scroll(".drawn", 8)],
    [0.6, () => cam.press("Scatter new seeds")],
  ]);
  await cam.see("Its key belongs to", 25);
  await cam.say("2.2", [[0.05, () => cam.ring(".drawn .label h2, .drawn .label h2 + p")]]);
  await cam.ring();
  await cam.say("2.3", [[0, () => cam.press("Print a photo of the seal")]]);
  await cam.see("This is a photo of the seal", 25);
  await pause(900);
  await cam.say("2.4", [[0, () => cam.press("Peel the tape and press it back")]]);
  await cam.see("Some seeds have moved", 25);
  await pause(1500);
};

const rule: Scene = async (cam, { url }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  await cam.scroll(".rule", 0);
  await cam.roll();
  await cam.say("3.1");
  await go(cam, "/how");
  await cam.see("Three signatures");
  await pause(500);
  const signs = (n: number) => () => cam.ring(`.slip li:nth-child(${n})`, 4);
  await cam.say("3.2", [[0.22, signs(1)], [0.42, signs(2)], [0.72, signs(3)]]);
  await cam.ring();
};

const door: Scene = async (cam, { url }) => {
  // Everything up to the moment when the courier rings the bell, with real seals and real signatures.
  const t = await sit(cam.chrome, url.replace("127.0.0.1", "localhost"), { langs: { courier: "te" }, fingers: ["buyer"] });
  await t.seller.press("Make a seal with mustard seeds");
  await t.seller.see("The phone knows this seal.", {}, 40);
  await t.seller.press("In cash, at the door");
  await t.seller.press("Offer it for ₹20,000");
  await Promise.all([t.warehouse.press("Take the job"), t.courier.press("Take the job")]);
  await t.buyer.see("Order it", {}, 60);
  await t.buyer.press("Order it");
  for (const [from, to] of [["seller", "warehouse"], ["warehouse", "courier"]] as const) {
    await t[to].see("Check the seal", {}, 60);
    await t[to].press("Check the seal");
    await t[to].see("Now run a finger over it", {}, 40);
    await t[to].press("It feels right");
    await t[to].press("No scale? Use the packed weight");
    await t[to].press("Sign: I have it, in good condition");
    await t[from].see("Sign: I gave it to the {to}", { to }, 40);
    await t[from].press("Sign: I gave it to the {to}", { to });
  }
  await t.buyer.see("Check the seal", {}, 60);

  await cam.open(url);
  await cam.see("Choose who cheats");
  const phone = { phone: true, y: 16, width: 360, height: 676, zoom: 0.8 };
  await cam.table([
    { ...phone, page: t.courier.page, title: "The courier's phone", x: 40 },
    { ...phone, page: t.buyer.page, title: "The buyer's phone", x: 382 },
    { page: t.desk, title: "The contract", phone: false, x: 728, y: 16, width: 512, height: 524, zoom: 1 },
  ]);
  await cam.note("The real app, with a seal drawn by a computer", "right");
  // The money stays at the top of its screen, whatever the page above it does.
  await t.desk.run(`{ document.documentElement.style.scrollBehavior = "auto"; document.body.style.paddingBottom = "600px"; setInterval(() => scrollTo(0, document.querySelector(".moves").getBoundingClientRect().top + scrollY - document.querySelector(".top").offsetHeight - 14), 50); }`);
  await pause(1200);
  await cam.roll();
  const buyer = 1;
  await cam.say("4.1");
  await cam.say("4.2", [[0.05, () => cam.tap(buyer, "Check the seal")]]);
  await t.buyer.see("Now run a finger over it", {}, 40);
  await pause(900);
  await cam.tap(buyer, "It feels right");
  await pause(500);
  await cam.tap(buyer, "No scale? Use the packed weight");
  await pause(600);
  await cam.tap(buyer, "The right item");
  await pause(300);
  await cam.say("4.3", [[0.02, () => cam.tap(buyer, "I gave the courier ₹20,000 in cash")], [0.4, () => cam.tap(buyer, "Sign: I have it, in good condition")]]);
  await cam.say("4.4", [[0, () => cam.tap(0, t.courier.say("Sign: I gave it to the {to}", { to: "buyer" }), 20)]]);
  await t.desk.see("+₹19,600", 60);
  await pause(2000);
};

const swap: Scene = async (cam, { url, live, skip }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  await cam.scroll(".chooser", 352);
  await cam.roll();
  await cam.say("5.1", [[0.4, () => cam.point("Swaps the phone on the way")]]);
  await cam.press("Swaps the phone on the way");
  await cam.see("Seller's phone", 40);
  await cam.scroll(".crumb", 0);
  await cam.say("5.2");
  await cam.see("The buyer pays ₹20,000", 60);
  await cam.ring(".moves");
  await pause(1300);
  await cam.ring();
  await cam.say("5.3", [[0, () => cam.press("Send it to the warehouse")], [0.4, async () => { await cam.see("The warehouse signs for the box", 40); await cam.press("Give it to the courier"); }]]);
  await cam.see("The courier signs for the box", 40);
  await pause(900);
  await cam.say("5.4", [[0, () => cam.press("Take it to the buyer")]]);
  await cam.see("The buyer's phone refuses the box", 40);
  await cam.ring(".desk .phone");
  await pause(1600);
  await cam.ring();
  await cam.press("Let the delivery date pass");
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The contract asks who has it", 90);
    await cam.scroll(".crumb", 0);
  });
  const receipt = (n: number) => () => cam.ring(`.seen li:nth-child(${n})`, 1);
  await cam.say("5.5", [[0.5, receipt(1)], [0.6, receipt(2)], [0.8, receipt(3)]]);
  await cam.ring();
  // High enough for the answers, which appear below the buttons.
  await cam.scroll(".escapes", 11);
  await cam.say("5.6", [[0.05, () => cam.press("Forge the next signature")], [0.55, () => cam.press("Take the bond and run")]], 900);
  await cam.press("Wait for the deadline", live ? 40 : 10);
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The courier pays the seller ₹20,000", 90);
    await cam.scroll(".crumb", 0);
  });
  await cam.say("5.7", [[0.2, () => cam.ring(".moves")]]);
  await cam.ring();
  await pause(600);
};

const back: Scene = async (cam, { url, live, skip }) => {
  await cam.open(url);
  // The way to the buyer looks the same as in the part before this one, so it is not in the film.
  for (const [press, see] of [
    ["Loses a return", "The buyer pays ₹20,000"], ["Send it to the warehouse", "The warehouse signs for the box"],
    ["Give it to the courier", "The courier signs for the box"], ["Take it to the buyer", "The buyer opens it at the door and signs"],
  ]) {
    await cam.page.press(press);
    await cam.see(see, 90);
  }
  await cam.scroll(".crumb", 0);
  await cam.roll();
  await cam.say("6.1", [[0.4, () => cam.press("Return the phone")]]);
  await cam.see("The buyer is refunded at the door", 60);
  await cam.say("6.2", [[0.1, () => cam.ring(".moves")]]);
  await cam.ring();
  await cam.say("6.3", [[0, () => cam.press("Take it to the warehouse")], [0.42, async () => {
    await cam.see("The warehouse signs for the return", 40);
    await cam.press("The seller waits, and nothing comes");
    await cam.cut(async () => {
      await skip(61);
      await cam.see("The contract asks who has it", 150);
      await cam.scroll(".crumb", 0);
    });
    await cam.ring(".seen li:last-child", 1);
  }]]);
  await cam.ring();
  await cam.press("Wait for the deadline", live ? 40 : 10);
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The warehouse pays the seller ₹20,000", 90);
    await cam.scroll(".crumb", 0);
  });
  await cam.say("6.4", [[0.1, () => cam.ring(".moves")]]);
  await cam.ring();
  await pause(600);
};

const belt: Scene = async (cam, { url, skip }) => {
  await cam.open(`${url}/#/warehouse`);
  await cam.see("Start the belt", 60);
  await cam.note("These seals are drawn by a computer", "left");
  await cam.roll();
  await cam.say("7.1", [[0.78, async () => {
    await cam.press("Start the belt");
    await cam.cut(() => cam.see("Every box signs for itself", 90));
  }]], 150);
  // The belt goes on while the voice speaks, and the camera refuses box 3 about nine seconds after the start.
  await cam.say("7.2");
  await cam.say("7.3");
  await cam.cut(() => cam.see("Five boxes left, and one stayed", 90));
  await cam.say("7.4", [
    [0, async () => {
      await cam.press("A thief takes the courier's scanner");
      await cam.cut(() => cam.see("One signature stops the stolen scanner", 90));
    }],
    [0.46, async () => {
      await cam.press("Two parcels never arrive");
      await cam.cut(async () => {
        for (const [see, press] of [["The receipts say who had them last", "Sign with the stolen scanner"], ["The contract refuses the stolen scanner", "Let the time run out"]]) {
          await cam.see(see, 120);
          await cam.page.press(press);
        }
        await skip(31);
        await cam.see("Each loss was paid by whoever signed last", 120);
        await cam.note();
        await cam.ring(".moves"); // so that the cards below the belt stand still when the film goes on
        await cam.ring();
      });
      await cam.ring(".parcels li:has([data-look=paid])", -3);
    }],
  ]);
  await cam.ring(".moves");
  await pause(1800);
  await cam.ring();
};

const parts: Scene = async (cam, { url, live }) => {
  await cam.open(`${url}/#/how`);
  await cam.see("How the parts fit together");
  await cam.scroll(".parts", -26);
  await cam.roll();
  await cam.say("8.1", [[0.2, () => cam.ring(".hands, .free", 5)]]);
  await cam.say("8.2", [[0, () => cam.ring(".onchain")]]);
  await cam.ring();
  await cam.code("contracts/src/Baton.sol", "_checkSignatures");
  await cam.say("8.3", [[0.14, () => cam.light(6, 7)], [0.24, () => cam.light(8, 10)], [0.58, () => cam.light(6, 10)]], 600);
  await cam.closeCode();
  await cam.say("8.4", [[0, () => cam.ring(".way.relay p", 5)], [0.46, async () => { await cam.ring(); await cam.press("Our relay"); }]]);
  await cam.say("8.5", [[0.1, () => cam.press("The contract")]]);
  await cam.scroll(".facts", 0);
  await cam.say("8.6", [[0, () => cam.ring(".facts .sum", 2)]]);
  await cam.ring();
  await cam.scroll(".everybody", -40);
  await cam.say("8.7", [[0.1, () => cam.ring(".everybody > div:first-child > p:nth-of-type(1)", 6)]]);
  await cam.ring();
  if (!live) return;
  await cam.scroll(".contracts", -40);
  await cam.say("8.8", [
    [0, () => cam.ring(".contracts h2", 8)],
    [0.28, async () => { await cam.ring(); await cam.scroll(".decided", -30); }],
    [0.6, () => cam.press("The courier swaps the phone on the way")],
  ]);
  await cam.see("See the transaction", 30);
  await pause(600);
  await cam.scroll(".history", -70);
  await cam.ring(".history li:last-child");
  await pause(1500);
  await cam.ring();
};

const limits: Scene = async (cam, { url, links }) => {
  await cam.open(`${url}/#/how`);
  await cam.see("What Baton cannot do");
  await cam.scroll(".limits", -40);
  await cam.roll();
  await cam.say("9.1", [[0.15, () => cam.ring(".limits li:nth-child(1)")], [0.6, async () => { await cam.scroll(".limits ul", 20); await cam.ring(".limits li:nth-child(3)"); }]]);
  await cam.ring();
  await cam.card("You are responsible for a parcel until the next person signs for it.", links);
  await cam.say("9.2");
  await pause(2500);
};

/** Your own films, already as wide as the others, with the sentences of their part over them. */
export type Clip = { seconds: number; lines: Line[] };
export const yours = (address: string, clips: Clip[]): Scene => async (cam) => {
  await cam.open(address);
  await cam.page.run(`Promise.all([...document.querySelectorAll("video")].map((v) => v.readyState > 3 || new Promise((done) => { v.oncanplaythrough = () => done(true); })))`);
  await cam.page.run("show(0)");
  await cam.roll();
  for (const [k, { seconds, lines }] of clips.entries()) {
    await cam.page.run(`show(${k}).play()`);
    const from = Date.now();
    const until = (at: number) => pause(Math.max(0, from + at * seconds * 1000 - Date.now()));
    for (const [i, line] of lines.entries()) {
      await until(i / lines.length);
      await cam.say(line);
    }
    await until(1);
  }
};

export const scenes: Record<number, Scene> = { 1: problem, 2: seal, 3: rule, 4: door, 5: swap, 6: back, 7: belt, 8: parts, 9: limits };
