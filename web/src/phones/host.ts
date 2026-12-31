// The computer on the table. It plays the funder and the reviewers, and wakes the contract on time.
import type { Address, LocalAccount } from "viem";
import { advanceAmount, advanceNonce, calls, signPayment, signVote } from "../../../shared/protocol.ts";
import { PANEL_FEE, PRICE } from "../story/world.ts";
import { payOut, settle } from "./player.ts";
import type { Room } from "./room.ts";

/** Until the box is delivered or somebody asks who has it, the contract has paid nobody. */
const untouched = ({ state, stage }: NonNullable<Room["onchain"]>) => stage === "None" && (state === "None" || state === "Open");

export class Host {
  readonly room: Room;
  readonly funder: LocalAccount;
  readonly panel: readonly [LocalAccount, LocalAccount, LocalAccount];
  private busy = false;
  private after = 0;

  constructor(room: Room, funder: LocalAccount, panel: Host["panel"]) {
    this.room = room;
    this.funder = funder;
    this.panel = panel;
  }

  async open() {
    await this.room.post("host", { funder: this.funder.address, panel: this.panel.map((p) => p.address) });
    await this.room.send("The funder gets test money", calls.mint(this.room.net, this.funder.address, PRICE));
  }

  /** Does whatever is due. Anyone could send these, and the contract checks them all the same. */
  async tick() {
    const { room } = this;
    const { terms, id, onchain } = room;
    if (this.busy || !terms || !id || Date.now() < this.after) return;
    this.busy = true;
    try {
      if (!room.early) await room.say("early", await signPayment(room.net, this.funder, advanceAmount(terms), advanceNonce(id)));
      if (!onchain) return;
      if (!room.before && room.booked && untouched(onchain)) await this.count();
      if (onchain.stage !== "None" && room.now() > onchain.respondBy + 1) await settle(room);
      else if (onchain.state === "Delivered" && onchain.stage === "None" && room.now() > onchain.until + 1) await payOut(room);
    } catch (e) {
      // Someone else may have got there first, so look again before trying again.
      this.after = Date.now() + 6_000;
      throw e;
    } finally {
      this.busy = false;
    }
  }

  /** What everyone had before the buyer paid. The screen shows what has changed since. */
  private async count() {
    const { room } = this;
    const order = await room.chain.order(room.terms!);
    const now = await room.money();
    // Somebody may have been paid while this was counting.
    const after = await room.chain.order(room.terms!);
    if (!now || !untouched(order) || !untouched(after) || order.state !== after.state) return;
    const paid = room.terms!.cash ? 0n : PRICE;
    // The buyer's play money arrives together with the order.
    const buyer = now.money.buyer + paid + (order.state === "None" ? PANEL_FEE : 0n);
    await room.say("before", { ...now.money, buyer, contract: 0n });
  }

  async vote(who: Address) {
    const { room } = this;
    const o = await room.chain.order(room.terms!);
    const votes = await Promise.all([0, 1].map(async (seat) =>
      calls.vote(room.net, room.terms!, seat, who, await signVote(room.net, this.panel[seat], {
        order: room.id!, accused: o.holder, closesAt: o.respondBy, responsible: who,
      }))));
    await room.send("Two reviewers vote", ...votes);
  }
}
