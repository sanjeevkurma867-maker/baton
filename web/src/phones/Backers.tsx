// A carrier who does not have the money for a bond asks other people to stand behind them.
import { useEffect } from "react";
import { showRupees } from "../../../shared/protocol.ts";
import { debt, OWN_PART, RENT } from "../backing.ts";
import { Invite } from "../carriers/pieces.tsx";
import { useCarrier } from "../carriers/use.ts";
import { Tick } from "../marks.tsx";
import { useWords } from "../useWords.tsx";
import { Act } from "./parts.tsx";
import type { Player } from "./player.ts";
import { NEEDED, type Room } from "./room.ts";

type Props = { me: Player; room: Room; change: (rent?: number) => Promise<void> };

/** Offered before the seller makes an offer, because after that the route is signed. */
export function BehindMe({ me, room, change }: Props) {
  const { t } = useWords();
  if (me.lent) {
    const bond = room.bonds[me.role]?.bond;
    return bond ? <p className="got"><Tick ok />{t("{money} stands behind you.", { money: showRupees(bond) })}</p> : null;
  }
  return (
    <div className="extra">
      <p>{t("Not enough money for a bond of your own? People who trust you can stand behind you.")}</p>
      <Act className="go quiet" run={() => change(RENT)}>{t("Ask people to stand behind me")}</Act>
    </div>
  );
}

export function Backers({ me, room, change }: Props) {
  const { t } = useWords();
  const { carrier } = useCarrier(room.chain, me.me.address);
  const free = carrier ? carrier.account.bond - carrier.account.locked : 0n;
  // The room looks at the chain now and then. Tell it as soon as there is enough.
  const enough = free >= NEEDED;
  useEffect(() => { if (enough) void room.refresh().catch(() => {}); }, [enough, room]);

  const alone = <button className="linkish" onClick={() => void change()}>{t("Use a bond of my own instead")}</button>;
  if (!carrier) return <h1>{t("One moment")}</h1>;
  const { pool } = carrier;
  if (pool && debt(pool)) {
    return (
      <>
        <h1>{t("You lost more than your own part")}</h1>
        <p>{t("You still owe your backers {money}, so nobody new can stand behind you.", { money: showRupees(debt(pool)) })}</p>
        <Act run={() => change()}>{t("Use a bond of my own instead")}</Act>
      </>
    );
  }
  if (!pool?.own) {
    return (
      <>
        <h1>{t("Put in a part of your own first")}</h1>
        <p>{t("You put in {money} of play money, and other people can add up to ten times as much. If a parcel gets lost while you have it, your own part goes first.", { money: showRupees(OWN_PART) })}</p>
        <Act run={() => me.stake(OWN_PART)}>{t("Put in {money}", { money: showRupees(OWN_PART) })}</Act>
        {alone}
      </>
    );
  }
  return (
    <>
      <h1>{t("Ask people to stand behind you")}</h1>
      <div className="towards">
        <p className="sum">{t("{have} of {money}", { have: showRupees(free), money: showRupees(NEEDED) })}</p>
        <progress value={Number(free)} max={Number(NEEDED)} />
      </div>
      <Invite pool={me.me.address} />
      <p className="small">{t("You pay them {rent}% a year for it, out of your own part.", { rent: pool.rent / 100 })}</p>
      {alone}
    </>
  );
}
