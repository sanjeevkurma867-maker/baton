// What each person sees when it is their turn.
import { Lock, Signature, Timer } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { CONTENTS, NOBODY, NO_HASH, showRupees } from "../../../shared/protocol.ts";
import { Tick } from "../marks.tsx";
import type { Place } from "../story/world.ts";
import { Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import { Act, clock, PhotoInput, Shot, useSpan } from "./parts.tsx";
import { settle, todo, type Player } from "./player.ts";
import { Receive } from "./Receive.tsx";
import { Backers, BehindMe } from "./Backers.tsx";
import { ROLE } from "./Join.tsx";
import { CARRIERS, carries, ROLES, type Room } from "./room.ts";
import { Sell } from "./Sell.tsx";
import { useVerdict } from "./useRoom.ts";

export type TaskProps = { me: Player; room: Room; scanned: Hex | null; used: () => void; change: (rent?: number) => Promise<void> };

export function Task({ me, room, scanned, used, change }: TaskProps) {
  const { t, line } = useWords();
  const span = useSpan();
  const now = todo(me);
  const { terms, item, offer, order } = room;
  const cash = !!terms?.cash;
  switch (now.kind) {
    case "wait":
      return (
        <>
          <h1>{line(now.title)}</h1>
          <p>{line(now.body)}</p>
          {!room.ready && (
            <ul className="checks">
              {ROLES.map((r) => (
                <li key={r}>{room.people[r] ? <Tick ok /> : <span className="tick wait" />}<span>{t(ROLE[r])}</span><b>{t(room.people[r] ? "Joined" : "Not here yet")}</b></li>
              ))}
            </ul>
          )}
          {!terms && carries(me.role) && <BehindMe me={me} room={room} change={change} />}
        </>
      );
    case "pool": return <Backers me={me} room={room} change={change} />;
    case "sell": return <Sell me={me} scanned={scanned} used={used} records={<Records room={room} />} />;
    case "receive": return <Receive me={me} room={room} scanned={scanned} used={used} />;
    case "collect": return <Receive me={me} room={room} scanned={scanned} used={used} collect />;
    case "done": return <Done me={me} room={room} />;
    case "bond":
      return (
        <>
          <h1>{t("Put money behind your promise")}</h1>
          <p>{t("You post a bond of ₹50,000 in play money.")} {t(me.role === "seller"
            ? "You are paid when the box is delivered. If the buyer sends it back, the contract takes that money from this bond."
            : "The contract locks ₹20,000 of it for each parcel you carry. If one goes missing while you have it, the seller gets that money.")}</p>
          <Act run={() => me.bond()}><Icon of={Lock} />{t("Post the bond")}</Act>
          {!terms && carries(me.role) && <BehindMe me={me} room={room} change={change} />}
        </>
      );
    case "take":
      return (
        <>
          <h1>{t("Carry a parcel worth ₹20,000?")}</h1>
          <p>
            {room.short(me.role) && <>{t("Your phone posts a bond of ₹50,000 in play money.")} </>}
            {t("₹20,000 of your bond is locked until the parcel is delivered. If it goes missing while you have it, the seller gets that money.")}
          </p>
          {cash && me.role === "courier" && <p>{t("The buyer pays you in cash. You keep the notes, and the contract takes the same amount from your bond for the seller.")}</p>}
          <Act run={() => me.takeJob()}>{t("Take the job")}</Act>
        </>
      );
    case "pay":
      return (
        <>
          <h1 className="typed">{item!.product}</h1>
          <p>{t(cash ? "₹20,000 in cash at the door, delivered by {time}." : "₹20,000, delivered by {time}.", { time: clock(terms!.deliverBy) })}{" "}
            {t("You can return it for {span} after that.", { span: span(terms!.returnWindow) })}{" "}
            {!cash && t("A contract holds your money, so neither the seller nor the warehouse can touch it.")}</p>
          <Records room={room} />
          <Act run={() => me.pay()}>{t(cash ? "Order it" : "Pay ₹20,000")}</Act>
        </>
      );
    case "carry": {
      const { next, turned } = room;
      const back = ROLES[ROLES.indexOf(me.role) - 1];
      return (
        <>
          <h1>{t("You have the box")}</h1>
          <p>
            {t("Hand it to the {next}. You are responsible until the {next} signs.", { next: next! })}{" "}
            {me.role !== "seller" && !turned && t("If nobody takes it, you can take it back.")}
          </p>
          {cash && next === "buyer" && <p><b>{t("Take ₹20,000 in cash before you let go of the box.")}</b></p>}
          {me.role === "seller"
            ? <Cancel me={me} cash={cash} />
            : <Act className="go quiet" run={() => me.turn(!turned)}>{turned ? t("Send it out again") : t("Take it back to the {who}", { who: back })}</Act>}
        </>
      );
    }
    case "undo":
      return (
        <>
          <h1>{t("The box is back")}</h1>
          <p>{t(cash ? "The buyer never got it and never paid. End the order, and the carriers' bonds are free again."
            : "The buyer never got it, so the money goes back to them, and the carriers' bonds are free again.")}</p>
          <Act run={() => me.cancel()}>{t(cash ? "End the order" : "Refund the buyer")}</Act>
        </>
      );
    case "give": {
      const { h } = offer!;
      const to = room.roleOf(h.to)!;
      const wrong = h.contents === CONTENTS.wrong;
      const back = h.newSeal !== NOBODY;
      return (
        <>
          <h1>{t(wrong ? "The {to} says the item is wrong" : "The {to} checked the box", { to })}</h1>
          <ul className="checks">
            <li><Tick ok /><span>{t("Seal")}</span><b>{t("Signed")}</b></li>
            <li><Tick ok /><span>{t("Weight")}</span><b>{h.weight} {t("g")}</b></li>
            <li>{h.contents ? <Tick ok={!wrong} /> : <span className="tick wait" />}<span>{t("Item")}</span><b>{t((["Not opened", "Right", "Wrong"] as const)[h.contents])}</b></li>
            {h.cash > 0n && <li><Tick ok /><span>{t("Cash")}</span><b>{showRupees(h.cash)}</b></li>}
          </ul>
          {h.evidence !== NO_HASH && <Shot src={room.photos[h.evidence]} alt={t("Photo the {who} took", { who: to })} />}
          {h.cash > 0n && (
            <p><b>{t("Count the notes before you sign.")}</b>{" "}
              {t(back ? "The courier gives you ₹20,000 in cash." : "You keep them, and the contract takes ₹20,000 from your bond for the seller.")}</p>
          )}
          <p>{wrong ? t("Sign only if you saw it too. The seal was whole, so this falls on whoever closed the box. If that is not true, the panel can make you pay.")
            : !back ? t("Once you sign, the {to} is responsible and you are not.", { to })
              : t(room.alone ? "No internet, so the contract cannot refund you yet. If you let go of the box now, you have to trust the courier until one of you is online."
                : "Do not let go of the box until this phone says that you have been refunded.")}</p>
          <Act run={() => me.give()}><Icon of={Signature} />{wrong ? t("Sign: I saw it too") : t("Sign: I gave it to the {to}", { to })}</Act>
        </>
      );
    }
    case "keep": {
      const opened = room.receipts.some((x) => x.h.contents === CONTENTS.match);
      return (
        <>
          <h1>{t("It is yours")}</h1>
          <p>{t("You can return it for another {span}.", { span: span(order!.until - room.now()) })}</p>
          <Act run={() => me.askReturn()}>{t("Return it")}</Act>
          {!opened && !room.due && (
            <AskPanel label="Photograph what you found" run={(photo) => me.claim(photo)}>
              {t("Opened it alone and found the wrong item? The panel can decide. It costs ₹500, and you get that back if you are right.")}
            </AskPanel>
          )}
        </>
      );
    }
    case "prove": {
      const wrong = room.closer !== null;
      const cost: Sentence = me.role !== "seller" ? "If you do nothing, ₹20,000 moves from your bond to the seller."
        : cash ? "If you do nothing, this goes on your public record." : "If you do nothing, the buyer gets the money back.";
      return (
        <>
          <h1>{t(wrong ? "The box you closed had the wrong item" : "The contract says you have the box")}</h1>
          <p className="clock"><Icon of={Timer} size={24} /><span><b>{span(order!.respondBy - room.now())}</b> {t(wrong ? "to answer" : "to show who took it")}</span></p>
          <p>{wrong && t("Two people signed that the seal was whole and the item was wrong.")} {t(cost)}</p>
          <Overdue room={room} />
          {me.role === "seller" && order!.state === "Open" && <Act run={() => me.cancel()}>{t(cash ? "End the order" : "Refund the buyer")}</Act>}
          <AskPanel label={wrong ? "Add a photo you have" : "Take a photo of the box"} run={(photo) => me.escalate(photo)}>
            {t(wrong ? "Did they sign for something that is not true?" : "Did the next person refuse a good box?")}{" "}
            {t("The panel can look at it. It costs ₹500 from your bond.")}
          </AskPanel>
        </>
      );
    }
  }
}

/** What the contract remembers about the carriers, for the two people who have to trust them. */
export function Records({ room }: { room: Room }) {
  const { t } = useWords();
  const seen = CARRIERS.filter((r) => room.people[r] && room.bonds[r]);
  if (!seen.length) return null;
  return (
    <div>
      <h3>{t("Who carries it")}</h3>
      <ul className="checks">
        {seen.map((r) => {
          const { carried: n, faults: m } = room.bonds[r]!;
          return (
            <li key={r} className={m ? "gap" : undefined}>
              {n || m ? <Tick ok={!m} /> : <span className="tick wait" />}<span>{t(ROLE[r])}</span>
              <b><a href={`#/carriers/${room.people[r]}`} target="_blank" rel="noreferrer">
                {m ? t("{n} arrived, found responsible {m} times", { n, m }) : n ? t("{n} arrived, never responsible", { n }) : t("No parcels yet")}
              </a></b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Cancel({ me, cash }: { me: Player; cash: boolean }) {
  const { t } = useWords();
  const [sure, setSure] = useState(false);
  if (!sure) return <p><button className="linkish" onClick={() => setSure(true)}>{t("Cancel the order")}</button></p>;
  return (
    <div className="extra">
      <p>{t(cash ? "Nobody has paid anything, and the order ends here." : "The buyer gets everything back, and the order ends here.")}</p>
      <Act className="go quiet" run={() => me.cancel()}>{t(cash ? "End the order" : "Refund the buyer")}</Act>
      <button className="back" onClick={() => setSure(false)}>{t("Keep the order")}</button>
    </div>
  );
}

function AskPanel({ label, run, children }: { label: Sentence; run: (jpeg?: string) => Promise<unknown>; children: ReactNode }) {
  const { t } = useWords();
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <div className="extra">
      <p>{children}</p>
      <PhotoInput label={label} photo={photo} set={setPhoto} alone />
      <Act className="go quiet" run={() => run(photo ?? undefined)}>{t("Ask the panel")}</Act>
    </div>
  );
}

/** The table usually settles a case on time. If it is closed, any phone can. */
function Overdue({ room }: { room: Room }) {
  const { t } = useWords();
  return room.order && room.now() > room.order.respondBy + 6 ? <Act run={() => settle(room)}>{t("Settle the case")}</Act> : null;
}

export function CaseNote({ room, who, until }: { room: Room; who: Place; until: number }) {
  const { t } = useWords();
  const span = useSpan();
  return (
    <div className="extra">
      <p>
        {t(room.closer ? "The seal was whole and the item was wrong, so the {who} has to answer for it."
          : "The contract has asked the {who} to show who took the box.", { who })}{" "}
        {t("{span} left.", { span: span(until - room.now()) })}
      </p>
      <Overdue room={room} />
    </div>
  );
}

function Done({ me, room }: { me: Player; room: Room }) {
  const { t, line } = useWords();
  const end = useVerdict(room);
  const { id, openBlock, due } = room;
  return (
    <>
      <h1>{end ? line(end.verdict) : t(due ? "Everyone has signed" : "This order is finished")}</h1>
      <p>{end ? end.money.map(line).join(" ") : t(due ? "The contract ends the order as soon as it knows." : "Reading the result from the blockchain.")}</p>
      {id && openBlock > 0 && !due && <a className="go" href={`#/case/${id}/${openBlock}`}>{t("See how it was decided")}</a>}
      {carries(me.role) && !due && <a className="go quiet" href={`#/carriers/${me.me.address}`}>{t("See your record")}</a>}
      {me.role !== "buyer" && !me.lent && !due && <TakeOut me={me} />}
    </>
  );
}

/** A bond belongs to whoever posted it, and goes back to them with one signature. */
export function TakeOut({ me }: { me: Player }) {
  const { t } = useWords();
  const [free, setFree] = useState<bigint | null>(null);
  const [taken, setTaken] = useState<bigint | null>(null);
  useEffect(() => { me.free().then(setFree, () => {}); }, [me, taken]);
  if (taken) return <p className="got"><Tick ok />{t("{money} is back in your own account.", { money: showRupees(taken) })}</p>;
  if (!free) return null;
  return (
    <div className="extra">
      <p>{t("{money} of your bond is free.", { money: showRupees(free) })}</p>
      <Act className="go quiet" run={async () => { await me.takeOut(free); setTaken(free); }}>{t("Take it out")}</Act>
    </div>
  );
}

export function Facts({ room }: { room: Room }) {
  const { t } = useWords();
  const { terms, item, receipts } = room;
  const time = (at: number) => new Date(at * 1000).toLocaleTimeString("en-IN", { hour12: false });
  const n = receipts.length;
  return (
    <details className="seen">
      <summary>{n === 1 ? t("1 signed receipt on this phone") : t("{n} signed receipts on this phone", { n })}</summary>
      <dl>
        <div><dt>{t("Item")}</dt><dd>{item!.product}</dd></div>
        <div><dt>{t("Serial number")}</dt><dd>{item!.serial}</dd></div>
        <div><dt>{t("Deliver by")}</dt><dd>{clock(terms!.deliverBy)}</dd></div>
        {receipts.map(({ h }) => (
          <div key={h.at}><dt>{time(h.at)}</dt><dd>{t("The {to} signed for it from the {from}, {g} g.", { to: room.roleOf(h.to)!, from: room.roleOf(h.from)!, g: h.weight })}</dd></div>
        ))}
      </dl>
    </details>
  );
}
