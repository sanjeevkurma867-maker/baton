// What happens on the real site while each sentence is spoken. Nothing here is acted out: the clicks, the seals,
// the signatures and the transactions are the same as for anyone who opens the site.
import { sit } from "../../test/browser/hands.ts";
import { pause, type Camera } from "./camera.ts";

/** `skip` lets a test chain jump ahead. On a public chain it does nothing, and the wait is cut out of the film. */
export type Set = { url: string; live: boolean; skip: (seconds: number) => Promise<unknown> };
export type Scene = (cam: Camera, set: Set) => Promise<void>;

const COMPUTER = "The seals in this film are drawn by a computer";

/** "Who swapped the phone?" has no page behind it. Everything in it comes from the folder next to this file. */
const problem: Scene = async (cam, { url }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  await cam.roll();
  await cam.tell("1.1", 300, 750);
  await cam.tell("1.2", 450);
  await cam.tell("1.3", 350);
  await cam.tell("1.4", 250);
  await cam.tell("1.5", 500);
  await cam.tell("1.6", 1100);
};

const seal: Scene = async (cam, { url }) => {
  await cam.open(`${url}/#/seal`);
  await cam.see("What happens to it on the way?", 40);
  await cam.page.press("Scatter new seeds");
  await cam.see("Its key belongs to", 25);
  await cam.scroll(".drawn", 14);
  await cam.roll();
  cam.note(COMPUTER);
  await cam.tell("2.1", 350, 350);
  const key = ".drawn .label h2, .drawn .label h2 + p";
  await cam.say("2.2", [[0.44, () => cam.press("Scatter new seeds")], [0.74, () => cam.ring(key)]]);
  await cam.ring();
  await cam.say("2.3", [[0, () => cam.press("Print a photo of the seal")], [0.3, async () => { await cam.see("This is a photo of the seal", 25); await cam.ring(key); }], [0.9, () => cam.stamp("Refused")]]);
  await pause(350);
  await cam.ring();
  await cam.say("2.4", [[0, () => cam.press("Peel the tape and press it back")], [0.5, async () => { await cam.see("Some seeds have moved", 25); await cam.look(".drawn", 1.3); }]]);
  cam.hear("no");
  await pause(600);
};

const rule: Scene = async (cam, { url }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  await cam.roll();
  await cam.tell("3.1", 450, 200);
  await cam.tell("3.2", 700);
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

  // The money stays at the top of its screen, whatever the page above it does.
  await t.desk.run(`{ document.documentElement.style.scrollBehavior = "auto"; document.body.style.paddingBottom = "600px"; setInterval(() => scrollTo(0, document.querySelector(".moves").getBoundingClientRect().top + scrollY - document.querySelector(".top").offsetHeight - 14), 50); }`);
  cam.page = t.desk;
  const phone = { phone: true, width: 360, height: 720 };
  const [courier, buyer, money] = [0, 1, 2];
  for (const who of [t.courier.page, t.buyer.page]) await who.run(`window.glide = (y) => new Promise((done) => { const from = scrollY, began = performance.now(); document.documentElement.style.scrollBehavior = "auto"; const step = (now) => { const t = Math.min(1, Math.max(0, now - began) / 600); scrollTo(0, from + (y - from) * (1 - (1 - t) ** 3)); t < 1 ? requestAnimationFrame(step) : done(true); }; requestAnimationFrame(step); })`);
  await cam.roll([
    { ...phone, page: t.courier.page, title: "The courier's phone" }, { ...phone, page: t.buyer.page, title: "The buyer's phone" },
    { page: t.desk, title: "The contract", phone: false, width: 520, height: 560 },
  ]);
  cam.note(COMPUTER);
  await cam.say("4.1", [[0.3, () => cam.watch(courier)], [0.76, () => cam.watch(buyer)]]);
  await cam.say("4.2", [[0.05, () => cam.tap(buyer, "Check the seal")]]);
  await t.buyer.see("Now run a finger over it", {}, 40);
  cam.hear("yes");
  await pause(650);
  await cam.tap(buyer, "It feels right");
  await pause(400);
  await cam.tap(buyer, "No scale? Use the packed weight");
  await pause(450);
  await cam.tap(buyer, "The right item");
  await pause(250);
  await cam.say("4.3", [[0.02, () => cam.tap(buyer, "I gave the courier ₹20,000 in cash")], [0.34, () => cam.tap(buyer, "Sign: I have it, in good condition")]]);
  await cam.say("4.4", [
    [0, async () => { cam.watch(courier); await cam.tap(courier, t.courier.say("Sign: I gave it to the {to}", { to: "buyer" }), 20); }],
    [0.2, () => cam.watch(money)],
  ]);
  await t.desk.see("+₹19,600", 60);
  cam.hear("money");
  await pause(1200);
};

const swap: Scene = async (cam, { url, live, skip }) => {
  await cam.open(url);
  await cam.see("Choose who cheats");
  await cam.scroll(".chooser", 352);
  await cam.roll();
  await cam.say("5.1", [[0.3, () => cam.point("Swaps the phone on the way")]]);
  cam.when("The buyer pays ₹20,000", "money");
  await cam.press("Swaps the phone on the way");
  await cam.see("Seller's phone", 40);
  await cam.look();
  await cam.scroll(".crumb", 0);
  await cam.say("5.2", [[0.36, () => cam.look(".moves")]]);
  await cam.see("The buyer pays ₹20,000", 60);
  await cam.ring(".moves");
  await pause(900);
  await cam.ring();
  cam.when("The warehouse signs for the box", "yes");
  await cam.say("5.3", [[0, () => cam.press("Send it to the warehouse")], [0.4, async () => { await cam.see("The warehouse signs for the box", 40); cam.when("The courier signs for the box", "yes"); await cam.press("Give it to the courier"); }]]);
  await cam.see("The courier signs for the box", 40);
  await cam.look();
  await pause(500);
  await cam.say("5.4", [[0, () => cam.press("Take it to the buyer")], [0.44, async () => { await cam.see("The buyer's phone refuses the box", 40); cam.hear("no"); await cam.ring(".desk .phone"); }]]);
  await pause(500);
  await cam.ring();
  await cam.press("Let the delivery date pass");
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The contract asks who has it", 90);
    await cam.scroll(".crumb", 0);
  });
  await cam.look();
  const receipt = (n: number) => () => cam.ring(`.seen li:nth-child(${n})`, 1, 1.5);
  await cam.say("5.5", [[0.26, () => cam.look(".seen")], [0.55, receipt(1)], [0.65, receipt(2)], [0.83, receipt(3)]]);
  await cam.ring();
  // High enough for the answers, which appear below the buttons.
  await cam.scroll(".escapes", 11);
  await cam.look(".escapes", 1.3);
  await cam.say("5.6", [[0.05, () => cam.press("Forge the next signature")], [0.56, () => cam.stamp("Refused")], [0.6, () => cam.press("Take the bond and run")], [0.91, () => cam.stamp("Refused")]], 500);
  await cam.press("Wait for the deadline", live ? 40 : 10);
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The courier pays the seller ₹20,000", 90);
    await cam.scroll(".crumb", 0);
  });
  cam.hear("money");
  await cam.look();
  await cam.say("5.7", [[0.12, () => cam.ring(".moves")], [0.72, () => cam.ring()]]);
  await pause(300);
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
  cam.when("The buyer is refunded at the door", "money");
  await cam.say("6.1", [[0.3, () => cam.press("Return the phone")], [0.62, () => cam.look(".desk .phone")]]);
  await cam.see("The buyer is refunded at the door", 60);
  await cam.say("6.2", [[0.08, () => cam.ring(".moves")]]);
  await cam.ring();
  await cam.say("6.3", [[0, () => cam.press("Take it to the warehouse")], [0.42, async () => {
    await cam.see("The warehouse signs for the return", 40);
    cam.hear("yes");
    await cam.press("The seller waits, and nothing comes");
    await cam.cut(async () => {
      await skip(61);
      await cam.see("The contract asks who has it", 150);
      await cam.scroll(".crumb", 0);
    });
    await cam.ring(".seen li:last-child", 1, 1.5);
  }]]);
  await cam.ring();
  await cam.press("Wait for the deadline", live ? 40 : 10);
  await cam.cut(async () => {
    await skip(31);
    await cam.see("The warehouse pays the seller ₹20,000", 90);
    await cam.scroll(".crumb", 0);
  });
  cam.hear("money");
  await cam.look();
  await cam.say("6.4", [[0.1, () => cam.ring(".moves")]]);
  await pause(300);
  await cam.ring();
};

const belt: Scene = async (cam, { url, skip }) => {
  await cam.open(`${url}/#/warehouse`);
  await cam.see("Start the belt", 60);
  await cam.roll();
  cam.note(COMPUTER);
  await cam.tell("7.1", 300, 350);
  await cam.page.press("Start the belt");
  await cam.cut(() => cam.see("Every box signs for itself", 90), true);
  // The belt goes on while the voice speaks, and the camera refuses box 3 about nine seconds after the start.
  await cam.say("7.2", [[0.1, () => cam.look(".dock", 1.25)]]);
  await cam.say("7.3");
  await cam.cut(() => cam.see("Five boxes left, and one stayed", 90), true);
  await cam.say("7.4", [
    [0, async () => {
      await cam.press("A thief takes the courier's scanner");
      await cam.cut(() => cam.see("One signature stops the stolen scanner", 90), true);
      cam.hear("yes");
      await cam.look();
    }],
    [0.43, async () => {
      await cam.press("Two parcels never arrive");
      await cam.cut(async () => {
        for (const [see, press] of [["The receipts say who had them last", "Sign with the stolen scanner"], ["The contract refuses the stolen scanner", "Let the time run out"]]) {
          await cam.see(see, 120);
          await cam.page.press(press);
        }
        await skip(31);
        await cam.see("Each loss was paid by whoever signed last", 120);
        await cam.look(".moves"); // so that the cards below the belt stand still when the film goes on
      });
      cam.hear("money");
      await cam.ring(".parcels li:has([data-look=paid])", -3);
    }],
  ]);
  await cam.ring(".moves");
  await pause(1500);
  await cam.ring();
};

const parts: Scene = async (cam, { url, live }) => {
  await cam.open(`${url}/#/how`);
  await cam.see("How the parts fit together");
  await cam.scroll(".parts", -26);
  await cam.roll();
  await cam.tell("8.1", 300, 250);
  await cam.tell("8.2", 300);
  await cam.tell("8.3", 450);
  await cam.say("8.4", [[0, () => cam.ring(".way.relay p", 5)], [0.3, async () => { await cam.ring(); await cam.press("Our relay"); }], [0.62, () => cam.ring(".way.wallet p", 5)]]);
  await cam.ring();
  await cam.say("8.5", [[0.05, () => cam.press("The contract")], [0.4, () => cam.ring(".parts .answer", 6)]]);
  await cam.ring();
  await cam.tell("8.6", 350);
  await cam.tell("8.7", 450);
  if (!live) return;
  await cam.scroll(".contracts", -40);
  await cam.say("8.8", [
    [0, () => cam.ring(".contracts h2", 8)],
    [0.28, async () => { await cam.ring(); await cam.scroll(".decided", -30); }],
    [0.6, () => cam.press("The courier swaps the phone on the way")],
  ]);
  await cam.see("See the transaction", 30);
  cam.hear("yes");
  await pause(300);
  await cam.scroll(".history", -70);
  await cam.ring(".history li:last-child");
  await pause(1300);
  await cam.ring();
};

const limits: Scene = async (cam, { url }) => {
  await cam.open(`${url}/#/how`);
  await cam.see("What Baton cannot do");
  await cam.scroll(".limits", -40);
  await cam.roll();
  await cam.say("9.1", [[0.05, () => cam.ring(".limits li:nth-child(1)")], [0.64, async () => { await cam.scroll(".limits ul", 20); await cam.ring(".limits li:nth-child(3)"); }]]);
  await cam.ring();
  await cam.tell("9.2", 2900);
};

export const scenes: Record<number, Scene> = { 1: problem, 2: seal, 3: rule, 4: door, 5: swap, 6: back, 7: belt, 8: parts, 9: limits };
