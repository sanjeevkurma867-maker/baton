import { ArrowRight, Package, Smartphone, Sprout, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { explain, type Chain } from "../../../shared/chain.ts";
import { CONTENTS, NO_HASH } from "../../../shared/protocol.ts";
import { NoRelay, rooms } from "../api.ts";
import { Reach } from "../carriers/pieces.tsx";
import { invitation, useOrigin } from "../carriers/use.ts";
import { BatonArt, Mark, Tick } from "../marks.tsx";
import { Moves, NAMES, PLACES, Scene, Trail } from "../scene.tsx";
import type { Cover, Money, Place } from "../story/world.ts";
import { Art, Icon } from "../ui.tsx";
import { tell, type Lang } from "../words.ts";
import { Code } from "./Code.tsx";
import { linkTo, loadTable, saveTable, type Table } from "./device.ts";
import { Host } from "./host.ts";
import { newSecret } from "./lock.ts";
import { Shot } from "./parts.tsx";
import { Phone } from "./Phone.tsx";
import { isLate } from "./player.ts";
import { CARRIERS, newSeed, ROLES, type Room } from "./room.ts";
import { openRoom, useRoom, useSeconds, useVerdict } from "./useRoom.ts";

export function Phones({ chain, route: [page, id, what, seed], pick }: { chain: Chain; route: string[]; pick: (l: Lang) => void }) {
  if (page === "p" && id) return <Phone key={id} chain={chain} id={id} seed={what === "s" ? seed : undefined} pick={pick} />;
  return <TableTop chain={chain} />;
}

const key = privateKeyToAccount;
const and = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
const time = (at: number) => new Date(at * 1000).toLocaleTimeString("en-IN", { hour12: false });

/** The page opens before the network has answered. `wait` stands in for a table that is laid already. */
export function TableTop({ chain, wait }: { chain: Chain | null; wait?: ReactNode }) {
  const [table, setTable] = useState(loadTable);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const begin = async () => {
    setBusy(true);
    setFailed(null);
    try {
      if (!chain) throw new NoRelay();
      const t: Table = {
        room: await rooms.create(), secret: newSecret(), funder: generatePrivateKey(),
        panel: [generatePrivateKey(), generatePrivateKey(), generatePrivateKey()], seals: [newSeed(), newSeed()],
      };
      const room = openRoom(chain, linkTo(t));
      await new Host(room, key(t.funder), [key(t.panel[0]), key(t.panel[1]), key(t.panel[2])]).open();
      saveTable(t);
      setTable(t);
    } catch (e) {
      setFailed(explain(e));
    }
    setBusy(false);
  };
  const clear = () => {
    saveTable(null);
    setTable(null);
  };

  if (table) return chain ? <Watching key={table.room} chain={chain} table={table} clear={clear} /> : wait;
  return (
    <>
      <section className="banner field glow">
        <div className="wrap">
          <div className="text">
            <h1>Hand over a real box</h1>
            <p className="lead">
              Put a real box on the table. Each phone makes its own key and becomes the seller, the warehouse, the courier or
              the buyer. This screen shows who is responsible as the box changes hands.
            </p>
            <button className="go" disabled={busy} aria-busy={busy} onClick={begin}>{busy ? "Setting the table" : <>Start<Icon of={ArrowRight} /></>}</button>
            {failed && <p className="oops" role="alert">{failed}</p>}
          </div>
          <Art of="kit" className="art" eager alt="A roll of clear tape, a printed label and a pinch of mustard seeds" />
        </div>
      </section>
      <section className="wrap needed">
        <h2>What you need</h2>
        <ul className="needs">
          <li><Icon of={Smartphone} size={30} /><h3>One or more phones</h3><p>They speak English, Telugu and Hindi. One phone can play more than one person.</p></li>
          <li><Icon of={Package} size={30} /><h3>A box</h3><p>Anything that can be closed with a sticker.</p></li>
          <li><Icon of={Sprout} size={30} /><h3>A printed label, mustard seeds and clear tape</h3><p><a href="#/label">Print the label</a>. Without them, a printed code can stand in for the seal.</p></li>
        </ul>
      </section>
      <section className="wrap cast">
        <h2>Who does what</h2>
        <ul>
          {PLACES.map((p) => <li key={p}><Mark place={p} sizes="(max-width: 760px) 44vw, 300px" /><h3>{NAMES[p]}</h3><p>{CAST[p]}</p></li>)}
        </ul>
      </section>
    </>
  );
}

const CAST: Record<Place, string> = {
  seller: "Packs the box, makes its seal and offers it for ₹20,000.",
  warehouse: "Locks a bond, checks the seal and signs for the box.",
  courier: "Locks a bond too, carries the box, and takes the cash or a return at the door.",
  buyer: "Pays into the contract, opens the box at the door and signs for what is in it.",
};

function Watching({ chain, table, clear }: { chain: Chain; table: Table; clear: () => void }) {
  const room = useMemo(() => openRoom(chain, linkTo(table)), [chain, table]);
  const host = useMemo(
    () => new Host(room, key(table.funder), [key(table.panel[0]), key(table.panel[1]), key(table.panel[2])]), [room, table],
  );
  useRoom(room);
  useSeconds();
  const end = useVerdict(room);
  const [purse, setPurse] = useState<{ money: Money; cover: Cover } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const reach = useOrigin(), origin = reach ?? location.origin;
  const [voting, setVoting] = useState(false);

  useEffect(() => {
    room.start();
    const timer = setInterval(() => host.tick().then(() => setFailed(null), (e) => setFailed(explain(e))), 1000);
    return () => {
      room.stop();
      clearInterval(timer);
    };
  }, [room, host]);
  const beat = `${room.onchain?.state}${room.onchain?.stage}${room.log.length}`;
  useEffect(() => {
    room.money().then((m) => m && setPurse(m), () => {});
  }, [room, beat]);

  const { order, terms, due } = room;
  const cash = !!terms?.cash;
  const missing = ROLES.filter((r) => !room.people[r]);
  const asking = terms ? undefined : CARRIERS.find((r) => room.backed[r] && room.short(r) !== false);
  const inCase = order?.stage === "Baton";
  const blamed = inCase ? room.roleOf(order.holder) : room.closer;
  const left = order ? Math.max(0, order.respondBy - room.now()) : 0;

  const [title, body] = ((): [string, string] => {
    if (room.closed) return ["This table has been cleared", "Start again to get a new one."];
    if (missing.length) return ["Scan this with each phone", "Then choose who that phone is. One phone can be more than one person."];
    if (asking) return [`Stand behind the ${asking}`, `The ${asking} does not have ₹20,500 for a bond. Scan this and put in play money of your own. You earn on every second of it, and you can lose it.`];
    if (!terms) return ["The seller is packing the box", "The seller's phone asks for the item, its weight and the seal."];
    if (!room.booked) return ["The carriers are looking at the job", `Each one has to lock ₹20,000 before the buyer can ${cash ? "order it" : "pay"}.`];
    if (!order || order.state === "None") return [cash ? "The buyer can order it now" : "The buyer can pay now", "The seller and both carriers have signed."];
    if (order.stage === "Panel") {
      return ["The panel decides", room.asker === "buyer"
        ? "The buyer opened the box alone, so no receipt can settle it. You are the reviewers."
        : `The ${room.asker} says this is not their fault, and no receipt can settle it. You are the reviewers.`];
    }
    if (blamed && room.closer) return ["The wrong item under a whole seal", `The ${blamed} closed this box, so the ${blamed} has to answer for it${inCase ? ` within ${left} s` : ""}.`];
    if (blamed) return [`The contract asks the ${blamed} who took the box`, `The ${blamed} has ${left} s to show a receipt. Without one, the ${blamed} is responsible.`];
    if (order.state === "Closed" && !due) return end ? [tell("en", end.verdict), end.money.map((l) => tell("en", l)).join(" ")] : ["The contract has paid everyone", "Reading the result from the blockchain."];
    if (order.state === "Closed") return ["The seller has the box back", "Everyone signed, and the contract is about to know."];
    if (order.state === "Delivered") {
      return ["The buyer has it", room.wantsReturn ? "The buyer wants to send it back. The courier has to check it and sign."
        : due ? "Both of them signed, and the contract is about to know." : "The return window is open."];
    }
    if (!room.next) return ["The seller has the box back", cash ? "The seller can end the order now. Nobody has paid anything." : "The seller can refund the buyer now. If not, the contract does it when the time runs out."];
    return [`The ${room.holder} is responsible`, isLate(room) ? "The time has run out. Any phone can ask the contract who has the box." : `Until the ${room.next} signs for the box.`];
  })();

  const opened = room.receipts.some((x) => x.h.contents !== CONTENTS.notOpened);
  const vote = async (who: Place) => {
    setVoting(true);
    await host.vote(room.people[who]!).catch((e) => setFailed(explain(e)));
    setVoting(false);
  };
  return (
    <section className="stage table">
      <div className="field glow theatre">
        <div className="wrap">
          <div className="crumb">
            <button className="back" onClick={clear}><Icon of={Trash2} />Clear the table</button>
            <p>Real phones, real signatures, play money</p>
          </div>
          <Scene
            step={terms ? {
              box: { at: room.holder, inside: "closed", seal: room.goingBack ? "new" : opened ? "broken" : "whole" },
              baton: order?.stage === "Panel" ? "panel" : order?.state === "Closed" ? null : blamed ?? room.holder,
            } : undefined}
          />
        </div>
      </div>
      <div className="wrap desk">
        <div className={(missing.length || asking) && !room.closed ? "label inviting" : "label"} aria-live="polite">
          <h2>{title}</h2>
          <p>{body}</p>
          {room.refusal && order?.state !== "Closed" && <p className="oops">The {room.refusal.role} did not sign: {room.refusal.why}.</p>}
          {missing.length > 0 && !room.closed && (
            <>
              <div className="joincode"><Code text={`${origin}/#/p/${linkTo(table)}`} label="Link to join with a phone" /></div>
              <Reach origin={reach} />
              <p className="small">
                Still needed: {and(missing.map((r) => `the ${r}`))}. No phone?{" "}
                <a href={`${location.origin}/#/p/${linkTo(table)}`} target="_blank" rel="noreferrer">Join from this computer</a>.
              </p>
            </>
          )}
          {!missing.length && asking && !room.closed && (
            <>
              <div className="joincode"><Code text={invitation(origin, room.people[asking]!)} label={`Link to stand behind the ${asking}`} /></div>
              <Reach origin={reach} />
              <p className="small">No phone? <a href={invitation(location.origin, room.people[asking]!)} target="_blank" rel="noreferrer">Do it on this computer</a>.</p>
            </>
          )}
          {room.closed && <button className="go" onClick={clear}>Start again</button>}
          {order?.stage === "Panel" && (
            <>
              {room.claimPhoto && room.photos[room.claimPhoto] && <Shot src={room.photos[room.claimPhoto]} alt="The photo they sent" />}
              <div className="row">
                {choices(room).map(([who, label], i) => (
                  <button key={who} className={i ? "go quiet" : "go"} disabled={voting} onClick={() => vote(who)}>{label}</button>
                ))}
              </div>
            </>
          )}
          {order?.state === "Closed" && !due && room.id && <a className="go" href={`#/case/${room.id}/${room.openBlock}`}>Read this case from the blockchain</a>}
          {failed && !room.closed && <p className="oops">{failed}</p>}
        </div>
        <aside>
          {terms && <Receipts room={room} blamed={blamed} />}
          <Seals table={table} origin={origin} />
        </aside>
        <aside>
          {purse && room.before && <Moves {...purse} before={room.before} notes={room.notesHeld} />}
          {!room.ready && (
            <div className="seen">
              <h3>People</h3>
              <ul className="seats">
                {ROLES.map((r) => (
                  <li key={r} className={room.people[r] ? "in" : undefined}>
                    <Mark place={r} /><span>{NAMES[r]}</span>
                    <b className={room.people[r] && r !== asking ? "pill good" : "pill"}>{!room.people[r] ? "Waiting" : r === asking ? "Needs backers" : "Joined"}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {room.log.length > 0 && (
            <Trail explorer={chain.net.explorer} txs={room.log.filter((l): l is { label: string; hash: Hex } => !!l.hash)} receipts={room.receipts.length} />
          )}
        </aside>
      </div>
    </section>
  );
}

/** What the reviewers can press. */
function choices({ asker, nameable }: Room): [Place, string][] {
  if (asker === "buyer") return [["seller", "The seller sent the wrong item"], ["buyer", "The buyer is not telling the truth"]];
  return nameable.map((who) => [who, `The ${who} is responsible`]);
}

function Receipts({ room, blamed }: { room: Room; blamed: Place | null }) {
  return (
    <div className="seen">
      <h3>Signed receipts</h3>
      {!room.receipts.length && !blamed && (
        <p className="small">None yet. Each time the box changes hands, its seal and two people sign one.</p>
      )}
      <ul className="checks">
        {room.receipts.map((x) => {
          const [from, to] = [room.roleOf(x.h.from) ?? "seller", room.roleOf(x.h.to) ?? "buyer"];
          const wrong = x.h.contents === CONTENTS.wrong;
          return (
            <li key={x.h.at} className={wrong ? "gap" : undefined}>
              <Tick ok={!wrong} /><span>{NAMES[from]} to {to}{x.h.cash > 0n && ", with ₹20,000 in cash"}</span><b>{wrong ? "Wrong item" : time(x.h.at)}</b>
              {x.h.evidence !== NO_HASH && room.photos[x.h.evidence] && <Shot src={room.photos[x.h.evidence]} alt={`Photo the ${to} took`} />}
            </li>
          );
        })}
        {blamed && !room.answer && !room.closer && <li className="gap"><Tick ok={false} /><span>{NAMES[blamed]} to anyone</span><b>No receipt</b></li>}
      </ul>
    </div>
  );
}

function Seals({ table, origin }: { table: Table; origin: string }) {
  const names = ["Code for the box", "Code for a return"];
  const text = (seed: Hex) => `${origin}/#/p/${linkTo(table)}/s/${seed.slice(2)}`;
  return (
    <details className="seen seals">
      <summary>No seeds or tape?</summary>
      <p className="small">
        The best seal is a pinch of mustard seeds in <a href="#/label">a printed square</a>. These codes can stand in for it.
        Stick the first one across the lid, so opening the box tears it.
      </p>
      {table.seals.map((seed, i) => (
        <figure key={seed} className="seal">
          <Code text={text(seed)} label={names[i]} />
          <figcaption><BatonArt /><b>{names[i]}</b><span>Do not accept if torn</span></figcaption>
        </figure>
      ))}
      <button className="go quiet" onClick={() => print()}>Print the codes</button>
      <p className="small">Anybody can copy a printed code. Nobody can lay the same seeds twice.</p>
    </details>
  );
}
