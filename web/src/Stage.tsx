// One story, step by step. The phones really read the seal, and every signature and rupee is real too.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import type { Chain } from "../../shared/chain.ts";
import { relay } from "./api.ts";
import { Tick } from "./marks.tsx";
import { Moves, NAMES, Scene, Trail } from "./scene.tsx";
import { Lens, LensView, type Drawn } from "./seal/lens.tsx";
import type { Step, Story } from "./story/stories.ts";
import { DEMO_PACE, SLOW_PACE, World, type Cover, type Escape, type Eyes, type Money, type Place } from "./story/world.ts";

type Shown = { step: Step; money: Money; cover: Cover; notes: World["notes"] };
const PACKING = { box: { at: "seller", inside: "closed", seal: "whole" }, baton: null } as const;
/** Whose phone looks at a seal, and whether it learns a new one or checks one it knows. */
type Look = { who: Place; making: boolean; live: boolean };

/** The camera of whoever takes the box. The key of every seal comes out of the pictures it sees. */
function eyesOf(lens: Lens, look: (l: Look) => void): Eyes {
  const seals = new Map<Hex, Drawn>();
  return {
    learn: async (who) => {
      look({ who, making: true, live: true });
      const seal = await lens.learn();
      seals.set(seal.sealed.key, seal);
      return seal.sealed.key;
    },
    read: async (who, seal, what) => {
      look({ who, making: false, live: true });
      await new Promise((r) => setTimeout(r, 500)); // the box has to get there first
      const { sealed } = await lens.read(seals.get(seal)!, what);
      return sealed?.key ?? null;
    },
  };
}

export function Stage({ chain, story, again, leave }: { chain: Chain; story: Story; again: () => void; leave: () => void }) {
  const world = useRef<World>(null);
  const play = useRef<AsyncGenerator<Step, void, void>>(null);
  const looks = useRef(0);
  const [lens] = useState(() => new Lens());
  const [look, setLook] = useState<Look | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("Setting up");
  const [failed, setFailed] = useState<string | null>(null);
  const label = useRef<HTMLHeadingElement>(null);

  const next = useCallback(async () => {
    setBusy(true);
    setStatus("One moment");
    const before = looks.current;
    try {
      const { value } = await play.current!.next();
      const w = world.current!;
      if (value) {
        const [money, cover] = await Promise.all([w.money(), w.cover()]);
        setShown({ step: value, money, cover, notes: w.notes });
        setLook((l) => (l && looks.current > before ? { ...l, live: false } : null));
        requestAnimationFrame(() => label.current?.focus({ preventScroll: true }));
      }
    } catch (e) {
      setFailed((e as Error).message);
      setLook(null);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (play.current) return;
    const slow = chain.net.chainId === 11155111;
    const w = new World(chain.net, chain, relay, { ...(slow ? SLOW_PACE : DEMO_PACE), ...(slow ? {} : story.pace) }, story.how);
    w.status = setStatus;
    w.eyes = eyesOf(lens, (l) => {
      looks.current++;
      setLook(l);
    });
    world.current = w;
    play.current = story.play(w);
    void next();
  }, [chain, story, next, lens]);
  useEffect(() => () => lens.stop(), [lens]);

  // Presenters can use the arrow key or a clicker.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.key === "ArrowRight" || e.key === "PageDown") && !busy && !failed && shown?.step.next) void next();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [busy, failed, shown, next]);

  const step = shown?.step;
  const w = world.current;
  const looking = look?.live ? look : null;
  const { end } = step ?? {};
  return (
    <section className="wrap stage" aria-busy={busy}>
      <div className="crumb">
        <button className="back" onClick={leave}>Choose another</button>
        <p>{story.wide || story.who === "nobody" ? story.trick : <><b>{NAMES[story.who]}</b> {story.trick[0].toLowerCase() + story.trick.slice(1)}</>}</p>
      </div>
      <Scene step={!step ? PACKING : looking && !looking.making ? { ...step, box: { ...step.box, at: looking.who } } : step} />
      <div className="desk">
        <div className="label" aria-live="polite">
          {failed ? (
            <>
              <h2>That step did not go through</h2>
              <p>{failed}</p>
              <button className="go" onClick={again}>Start this story again</button>
            </>
          ) : !step ? (
            <>
              <h2>Everyone signs before any money moves</h2>
              <p>The seller, the warehouse, the courier and the buyer each get a new key. The seller packs the box and closes it with a pinch of mustard seeds.</p>
              <button className="go" disabled>{status}</button>
            </>
          ) : (
            <>
              <h2 ref={label} tabIndex={-1}>{step.title}</h2>
              <p>{step.body}</p>
              {step.deadline && w && <Escapes key={step.title} world={w} holder={step.baton as Place} deadline={step.deadline} />}
              {step.next && <button className="go" disabled={busy} onClick={next}>{busy ? status : step.next}</button>}
              {end && (
                <div className="end">
                  <p className="verdict">{end.summary}</p>
                  <p className="today"><b>On a marketplace today:</b> {end.today}</p>
                  {end.real && (
                    <p className="today">
                      <b>In real life:</b> {end.real.text}{" "}
                      <a href={end.real.url} target="_blank" rel="noreferrer">{end.real.source}</a>
                    </p>
                  )}
                  <div className="row">
                    <button className="go" onClick={leave}>Try another cheat</button>
                    {w && <a className="go quiet" href={`#/case/${w.id}/${w.openBlock}`}>Read this case from the blockchain</a>}
                  </div>
                  {w && end.responsible && end.responsible !== "buyer" && (
                    <p><a href={`#/carriers/${w.people[end.responsible].address}`}>It is on the {end.responsible}'s public record now</a></p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        <aside>
          {looking ? (
            <div className="phone">
              <h3>{NAMES[looking.who]}'s phone</h3>
              <LensView lens={lens} />
              <p className="small">{looking.making ? "It learns where every seed fell. That makes the key of this seal." : "It looks for every seed that was there when the box was closed."}</p>
            </div>
          ) : step && w && (step.screen
            ? <Phone screen={step.screen}>{look?.who === step.screen.who && <LensView lens={lens} />}</Phone>
            : <Seen world={w} step={step} />)}
        </aside>
        {shown && w && (
          <aside>
            <Moves money={shown.money} cover={shown.cover} before={w.before} notes={shown.notes} />
            <Trail explorer={w.net.explorer} txs={w.txs} receipts={w.slips.length} />
          </aside>
        )}
      </div>
    </section>
  );
}

function Phone({ screen, children }: { screen: NonNullable<Step["screen"]>; children?: React.ReactNode }) {
  return (
    <div className="phone">
      <h3>{NAMES[screen.who]}'s phone</h3>
      {children}
      <ul className="checks">
        {screen.checks.map((c) => <li key={c.label}><Tick ok={c.ok} /><span>{c.label}</span><b>{c.value}</b></li>)}
      </ul>
      <p className={screen.signed ? "sig yes" : "sig no"}><b>{screen.signed ? "Signed" : "Not accepted"}</b>{screen.note}</p>
    </div>
  );
}

type Line = { ok: boolean | null; label: string; value: string };

/** What the contract knows at this point, taken from its own events. */
function seen(w: World, step: Step): { title: string; lines: Line[]; note?: string } {
  const events = w.txs.flatMap((t) => t.events);
  const name = (a: string) => {
    const place = w.place(a as `0x${string}`);
    return place ? NAMES[place] : "Funder";
  };
  const low = (a: string) => name(a).toLowerCase();
  const time = (at: number) => new Date(at * 1000).toLocaleTimeString("en-IN", { hour12: false });

  if (!events.some((e) => e.eventName === "Opened")) {
    return {
      title: "Money behind the courier",
      lines: [
        { ok: true, label: "The courier", value: "₹2,500, lost first" },
        { ok: true, label: "First backer", value: "₹10,000" },
        { ok: true, label: "Second backer", value: "₹10,000" },
      ],
      note: "The contract lets others put in at most ten times what the courier has at stake.",
    };
  }

  if (events.some((e) => e.eventName === "PanelCalled")) {
    const votes = new Map(events.flatMap((e) => (e.eventName === "Voted" ? [[e.args.reviewer, e.args.responsible] as const] : [])));
    return {
      title: "The panel",
      lines: w.panel.map((p, i) => {
        const named = votes.get(p.address);
        return { ok: named ? true : null, label: `Reviewer ${i + 1}`, value: named ? `Named the ${low(named)}` : "No vote yet" };
      }),
      note: "Two matching votes decide. The seller, both carriers and the buyer all accepted these three before any money moved.",
    };
  }

  const wrong = events.find((e) => e.eventName === "WrongContents");
  if (wrong?.eventName === "WrongContents") {
    return {
      title: "What the contract has seen",
      lines: [
        { ok: true, label: "Seal", value: "Whole before opening" },
        { ok: false, label: "Item", value: "Wrong" },
        { ok: null, label: "Signed by", value: `The ${low(wrong.args.witness)} and the ${low(wrong.args.reportedBy)}` },
        { ok: null, label: "Closed by", value: `The ${low(wrong.args.sealedBy)}` },
      ],
      note: "Nobody can reach inside a sealed box, so this falls on whoever closed it. If the other two are lying, the reviewers can name the carrier.",
    };
  }

  if (events.some((e) => e.eventName === "CaseOpened")) {
    const lines: Line[] = [];
    for (const e of events) {
      if (e.eventName === "Passed") lines.push({ ok: true, label: `${name(e.args.from)} to ${low(e.args.to)}`, value: time(e.args.at) });
      if (e.eventName === "Delivered") lines.push({ ok: true, label: `${name(e.args.from)} to buyer`, value: "Signed by the buyer" });
      if (e.eventName === "ReturnCollected") {
        lines.length = 0;
        lines.push({ ok: true, label: `Buyer to ${low(e.args.carrier)}`, value: "Buyer refunded" });
      }
    }
    const found = events.some((e) => e.eventName === "Delivered") && !events.some((e) => e.eventName === "ReturnCollected");
    if (!found && step.baton && step.baton !== "panel") {
      lines.push({ ok: false, label: `${NAMES[step.baton]} to anyone`, value: "No receipt" });
    }
    return { title: "Receipts shown to the contract", lines };
  }

  if (events.some((e) => e.eventName === "Finalized")) {
    return {
      title: "What the contract has seen",
      lines: [
        { ok: true, label: "Delivery", value: "Signed by the buyer" },
        ...(w.how.cash ? [{ ok: true, label: "Cash", value: "Taken from the courier's bond" }] : []),
        { ok: true, label: "Return", value: "None was signed for" },
        { ok: true, label: "Return window", value: "Over" },
      ],
    };
  }
  const { cash } = w.how;
  return {
    title: cash ? "Signed before the box moved" : "Signed before the money moved",
    lines: [
      { ok: true, label: "Seller", value: "Price, route and panel" },
      { ok: true, label: "Warehouse", value: "Locked ₹20,000" },
      { ok: true, label: "Courier", value: "Locked ₹20,000" },
      { ok: true, label: "Buyer", value: cash ? "Will pay at the door" : "Paid ₹20,000" },
    ],
    note: "Each carrier locks the full price. If one of them disappears, the money is already there.",
  };
}

function Seen({ world, step }: { world: World; step: Step }) {
  const { title, lines, note } = seen(world, step);
  return (
    <div className="seen">
      <h3>{title}</h3>
      <ul className="checks">
        {lines.map((l) => (
          <li key={l.label} className={l.ok === false ? "gap" : undefined}>
            {l.ok === null ? <span className="tick wait" /> : <Tick ok={l.ok} />}<span>{l.label}</span><b>{l.value}</b>
          </li>
        ))}
      </ul>
      {note && <p className="small">{note}</p>}
    </div>
  );
}

function Escapes({ world, holder, deadline }: { world: World; holder: Place; deadline: number }) {
  const [list, setList] = useState<Escape[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    world.escapes(holder).then((l) => live && setList(l), () => {});
    let ends = 0;
    world.chain.now().then((now) => { ends = Date.now() + (deadline - now) * 1000; }, () => {});
    const timer = setInterval(() => ends && live && setLeft(Math.max(0, Math.ceil((ends - Date.now()) / 1000))), 250);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [world, holder, deadline]);

  const attempt = async (e: Escape) => {
    setAsking(e.label);
    const no = await world.chain.refusal(e.call, e.from);
    setAnswers((a) => ({ ...a, [e.label]: no ?? "The contract would accept this." }));
    setAsking(null);
  };
  const over = left === 0;
  const name = NAMES[holder].toLowerCase();
  return (
    <div className="escapes">
      <p className="clock">
        <b>{left === null ? "…" : over ? "Time is up" : `${left} s`}</b>
        {over ? ` The ${name} has no receipt to show.` : ` left. Can the ${name} get out of it?`}
      </p>
      <ul>
        {list.map((e) => (
          <li key={e.label}>
            <button disabled={over || asking !== null || !!answers[e.label]} onClick={() => attempt(e)}>{e.label}</button>
            {answers[e.label] && <p><Tick ok={false} /><span><b>{answers[e.label]}</b> {e.why}</span></p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
