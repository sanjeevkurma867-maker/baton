// Reads one order back from the chain and says in words what happened to it.
import type { Address, Hex } from "viem";
import type { BatonEvent, Chain } from "../../shared/chain.ts";
import { NO_HASH, showRupees } from "../../shared/protocol.ts";
import { oops, type Line, type Sentence, type Values } from "./words.ts";

export type Row = { n: number; time: string; hash: Hex; text: Line[]; strong?: boolean; evidence?: Hex };
/** A name for something, what it is, and the address behind it if that has a public record. */
export type Fact = [Sentence, string | readonly [Sentence, Values], Address?];
export type Loaded = { rows: Row[]; verdict: Line; detail: Line; money: Line[]; facts: Fact[]; state: string; status: Sentence };

const SEATS = ["warehouse", "courier", "third carrier", "fourth carrier"] as const;
const REVIEWERS = ["first reviewer", "second reviewer", "third reviewer"] as const;
const STATUS: Record<string, Sentence> = {
  Open: "This order is on its way", Delivered: "The buyer has it", Returning: "The return is on its way back", Closed: "This order is finished",
};

const paidBy = ({ toBuyer, fromBond }: { toBuyer: bigint; fromBond: bigint }): Line[] => [
  ...(toBuyer ? [["{money} went back to the buyer.", { money: showRupees(toBuyer) }] as const] : []),
  ...(fromBond ? [["{money} came out of that bond for the seller.", { money: showRupees(fromBond) }] as const] : []),
];

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const day = (t: number) => new Date(t * 1000).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium", hour12: false });

export async function readCase(chain: Chain, id: Hex, block: number): Promise<Loaded> {
  const events = await chain.history(id, block);
  const first = events[0];
  if (!first || first.eventName !== "Opened") throw oops("The blockchain has no record of that order.");
  const t = first.args.terms;
  const names = new Map<string, Sentence>([[t.seller, "seller"], [t.buyer, "buyer"]]);
  t.route.forEach((a, i) => names.set(a, SEATS[i]));
  t.panel.forEach((a, i) => names.set(a, REVIEWERS[i]));
  const who = (a: Address): Sentence => names.get(a) ?? "funder";
  const price = showRupees(t.price);

  const blocks = [...new Set(events.map((e) => e.blockNumber))];
  const times = new Map(await Promise.all(
    blocks.map(async (b) => [b, Number((await chain.client.getBlock({ blockNumber: b })).timestamp)] as const),
  ));

  const say = (e: BatonEvent): [Line[], boolean?] | null => {
    switch (e.eventName) {
      case "Opened": return [[[t.cash ? "The buyer ordered it and agreed to pay {price} in cash at the door." : "The buyer paid {price} into the contract.", { price }],
        "Each carrier locked the same amount from its bond."]];
      case "Cancelled": return [[t.cash ? "The seller ended the order. The buyer had not paid anything." : "The seller cancelled, and the buyer got everything back."], true];
      case "Delivered": return [[
        e.args.openedAtDoor ? "The buyer opened the box at the door and signed for the item." : "The buyer signed for the sealed box.",
        ...(e.args.cash ? [["The {who} took {price} in cash, and the same amount left that bond for the seller.", { who: who(e.args.from), price }] as const] : []),
      ]];
      case "Advanced": return [[["A funder paid the seller {money}.", { money: showRupees(e.args.amount) }]]];
      case "ReturnCollected": return [[
        ["The {who} signed for the return and closed the box again.", { who: who(e.args.carrier) }],
        e.args.cash ? ["The buyer got {price} back in cash, and the contract paid it into that bond.", { price }] : ["The contract refunded the buyer {price}.", { price }],
      ]];
      case "ReturnReceived": return [["The seller signed for the return."], true];
      case "CaseOpened": return [[["The contract asked the {who} to show a receipt.", { who: who(e.args.holder) }]]];
      case "Passed": return [[["The {from} showed a receipt that the {to} signed at {time}.", {
        from: who(e.args.from), to: who(e.args.to), time: new Date(e.args.at * 1000).toLocaleTimeString("en-IN", { hour12: false }),
      }]]];
      case "WrongContents": return [[
        ["The {who} and the {carrier} signed that the seal was whole and the item was wrong.", { who: who(e.args.reportedBy), carrier: who(e.args.witness) }],
        ["The {who} had closed the box.", { who: who(e.args.sealedBy) }],
      ]];
      case "PanelCalled": return [[["The {who} asked the panel to decide.", { who: who(e.args.by) }]]];
      case "Voted": return [[["The {who} named the {to}.", { who: who(e.args.reviewer), to: who(e.args.responsible) }]]];
      case "Resolved": return [[["The {who} is responsible.", { who: who(e.args.responsible) }], ...paidBy(e.args)], true];
      case "Finalized": return [[["The contract paid {money} to the {who}.", { money: showRupees(e.args.amount), who: who(e.args.paidTo) }]], true];
      default: return null;
    }
  };
  const rows: Row[] = [];
  for (const e of events) {
    const said = say(e);
    if (!said) continue;
    const evidence = "evidence" in e.args && e.args.evidence !== NO_HASH ? e.args.evidence : undefined;
    rows.push({ n: rows.length, time: day(times.get(e.blockNumber)!), hash: e.transactionHash, text: said[0], strong: said[1], evidence });
  }

  const settled = events.findLast((e) => e.eventName === "Resolved");
  const has = (name: BatonEvent["eventName"]) => events.some((e) => e.eventName === name);
  const { state } = await chain.order(t);
  let verdict: Line = STATUS[state];
  let detail: Line = state === "Closed"
    ? "It ended long after it began, and this page did not read that far. The explorer has the rest."
    : "It has not finished yet. What happens next appears here by itself.";
  let money = rows.at(-1)?.text ?? [];
  if (settled) {
    verdict = ["The {who} was responsible", { who: who(settled.args.responsible) }];
    detail = "The contract reached this from the signatures below. Anyone can check it.";
    const paid = paidBy(settled.args);
    if (paid.length) money = paid;
    else if (!has("Finalized")) money = ["No money had to move."];
  } else if (has("Cancelled")) {
    verdict = t.cash ? "The seller ended the order" : "The seller refunded the buyer";
    detail = "The order was called off before it was delivered, and nobody had to pay.";
  } else if (has("ReturnReceived")) {
    verdict = "The item went back to the seller";
    detail = "Every handover was signed, so nobody had to pay.";
  } else if (has("Finalized")) {
    verdict = "The order finished and the seller was paid";
    detail = "Nobody could show that anyone else was at fault.";
  }
  return {
    rows, verdict, detail, money, state, status: STATUS[state],
    facts: [
      ["Order", short(id)], ["Price", price], ["How it was paid", (t.cash ? "In cash, at the door" : "Into the contract, before it left") satisfies Sentence],
      ["Sealed weight", ["{g} g, give or take {off} g", { g: t.weight, off: t.tolerance }]],
      ["Item", ["{hash}, a salted hash", { hash: short(t.item) }]], ["Seal", short(t.seal)], ["Seller", short(t.seller), t.seller],
      ["Buyer", short(t.buyer)], ...t.route.map((a, i): Fact => [(["Warehouse", "Courier", "Third carrier", "Fourth carrier"] as const)[i], short(a), a]),
      ["Status", STATUS[state]],
    ],
  };
}
