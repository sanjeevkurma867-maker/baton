// The front page. Before you choose anything, a phone leaves the shop and a brick arrives.
import { ArrowRight, Check, Clapperboard, FingerprintPattern, Minus, Play as Triangle } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import every from "../../docs/every.json";
import type { Net } from "../../shared/protocol.ts";
import { BoxArt, fetchBoxes, Mark, type Seen } from "./marks.tsx";
import { Code } from "./phones/Code.tsx";
import { NAMES, PLACES, spot } from "./scene.tsx";
import { COMPLAINTS, VIDEO } from "./links.ts";
import { stories, type Story } from "./story/stories.ts";
import type { Place } from "./story/world.ts";
import { Art, Icon, named, useNear } from "./ui.tsx";
import { LANGS, tell } from "./words.ts";

type Peek = Seen & { at: Place };
const TRIP: [Peek, number][] = [
  [{ at: "seller", inside: "phone", seal: "whole" }, 2400],
  [{ at: "warehouse", inside: "closed", seal: "whole" }, 1900],
  [{ at: "courier", inside: "closed", seal: "whole" }, 1900],
  [{ at: "buyer", inside: "closed", seal: "whole" }, 1200],
  [{ at: "buyer", inside: "brick", seal: "broken" }, 3600],
];

/** Everybody can see where the box goes, and nobody sees who opened it. Pointing at a story shows it. */
function Street({ peek }: { peek: Peek | null }) {
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(still ? TRIP.length - 1 : 0);
  const [round, setRound] = useState(0);
  const [ref, near] = useNear<HTMLDivElement>();
  useEffect(() => { if (near) fetchBoxes(TRIP.map(([box]) => box)); }, [near]);
  useEffect(() => {
    if (peek || still || !near) return;
    const timer = setTimeout(() => {
      if (at === TRIP.length - 1) setRound(round + 1);
      setAt((at + 1) % TRIP.length);
    }, TRIP[at][1]);
    return () => clearTimeout(timer);
  }, [at, round, peek, still, near]);
  const box = peek ?? TRIP[at][0];
  return (
    <div className="street" aria-hidden="true" ref={ref}>
      {PLACES.map((p) => <Mark key={p} place={p} />)}
      <div key={round} className="walker" style={spot(PLACES.indexOf(box.at))}><BoxArt box={box} /></div>
    </div>
  );
}

/** `back` is true for somebody who has just left a story. They want the next one, and not the top of the page. */
export function Front({ net, back = false }: { net: Net | null; back?: boolean }) {
  const [peek, setPeek] = useState<Peek | null>(null);
  const cheats = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (back) cheats.current!.scrollIntoView({ behavior: "instant" }); }, [back]);
  const choice = (s: Story) => (
    <a
      key={s.id} href={`#/play/${s.id}`} onPointerEnter={() => setPeek(s.peek)} onPointerLeave={() => setPeek(null)}
      onFocus={() => setPeek(s.peek)} onBlur={() => setPeek(null)}
    ><b>{s.trick}</b><span>{s.blurb}</span><Icon of={ArrowRight} /></a>
  );
  return (
    <>
      <section className="field glow opening">
        <div className="wrap">
          <div className="text">
            <h1>Who swapped the phone?</h1>
            <p className="lead">
              Sellers send their stock to someone else's warehouse. When a parcel goes wrong, the platform that runs the
              warehouse also holds the money and decides who is to blame. Baton gives that job to a smart contract.
            </p>
            <div className="row">
              <a className="go" href="#/play/courier-steals"><Icon of={Triangle} />See it find the thief</a>
              <a className="go quiet" href="#/phones">Try it with real phones</a>
              <a className="watch" href={VIDEO} target="_blank" rel="noreferrer"><Icon of={Clapperboard} />Watch the video</a>
            </div>
          </div>
          <div className="crime">
            <Art of="opened" eager alt="An open parcel with a brick in it, and next to it a torn seal with a few mustard seeds" />
            <p className="tag one">The buyer paid for a phone</p>
            <p className="tag two">Somebody opened it on the way</p>
          </div>
        </div>
        <dl className="wrap figures">
          <div><dt>3 signatures</dt><dd>every time the box changes hands</dd></div>
          <div><dt>{(every.moves / 1e6).toFixed(1)} million moves</dt><dd>tried against one honest person, who never lost the phone or its price</dd></div>
          <div><dt>30 paise</dt><dd>for an honest order on Base, and the relay pays it</dd></div>
          <div><dt>Nobody</dt><dd>can pause the contract, change its rules or take the money out</dd></div>
        </dl>
      </section>

      <section className="wrap cheats" ref={cheats}>
        <div className="head">
          <h2 className="ask">Choose who cheats</h2>
          <p>Thirteen stories, played on the real contract with real signatures.</p>
        </div>
        <Street peek={peek} />
        <div className="chooser">
          {PLACES.map((p) => (
            <div key={p} className="cheat">
              <h3>{NAMES[p]}</h3>
              {stories.filter((s) => s.who === p && !s.wide).map(choice)}
            </div>
          ))}
        </div>
        <div className="cheat wide">{stories.filter((s) => s.wide).map(choice)}</div>
        <p className="small under">
          Every story runs on {net ? named(net) : "a test network"} with new keys and play money. You do not need a wallet.
        </p>
      </section>

      <section className="sun">
        <div className="wrap rule">
          <div className="text">
            <p>You are responsible for a parcel until the next person signs for it.</p>
            <p className="lead">That is the only rule. If something goes wrong, whoever cannot show the next signature pays.</p>
            <a className="go dark" href="#/how">See how a handover works<Icon of={ArrowRight} /></a>
          </div>
          <Art of="sealed" alt="A closed box with a seal of mustard seeds, and a phone that has just checked it" />
        </div>
      </section>

      <section className="wrap door">
        <h2>It has to work at a real door</h2>
        <ul>
          <Question
            className="seeds" ask="How can a box sign?" more={<a href="#/seal">Try to fool it</a>}
            art={<Art of="close" alt="Mustard seeds under clear tape in a printed square" />}
          >
            With a pinch of mustard seeds under clear tape. A phone turns the way they fell into a key. Opening the box
            moves them, and a photo of them is flat.
          </Question>
          <Question ask="What if the buyer pays in cash?" more={<a href="#/play/courier-cash">See it happen</a>} art={<Notes />}>
            The courier keeps the notes, and the same amount leaves the courier's bond. So the seller does not have to
            wait for the cash.
          </Question>
          <Question ask="What if the courier has no money for a bond?" more={<a href="#/carriers">See who stands behind whom</a>} art={<Stack />}>
            People who trust them put it in, and earn for every second. If a parcel is lost, the courier's own money
            goes first.
          </Question>
          <Question ask="What if there is no internet?" art={<TwoPhones />}>
            The two phones show each other moving codes. Both keep the signed receipt, and the contract hears about it
            later.
          </Question>
          <Question ask="What if nobody has a wallet?" art={<div className="finger"><Icon of={FingerprintPattern} size={104} /><i /></div>}>
            A fingerprint or a face is enough. The phone keeps the key, and our relay pays the network's fee.
          </Question>
          <Question ask="What if somebody does not read English?" art={<Voices />}>
            The phones speak Telugu, Hindi and English, and read every step aloud.
          </Question>
        </ul>
      </section>

      <section className="field glow belt-call">
        <div className="wrap">
          <div className="text">
            <h2>It keeps up with a conveyor belt</h2>
            <p className="lead">
              Nobody in a warehouse takes out a phone for every box. So a camera over the belt reads each seal as it
              passes, and the scanners of both companies sign. Six boxes are waiting, and somebody has opened one of them.
            </p>
            <a className="go" href="#/warehouse">Run the belt<Icon of={ArrowRight} /></a>
          </div>
          <Art of="belt" alt="Sealed boxes on a conveyor belt. One of them stands under a camera with a ring of light." sizes="(max-width: 760px) 100vw, 60vw" />
        </div>
      </section>

      <section className="wrap asks">
        <div>
          <h2>{Math.round((COMPLAINTS.never + COMPLAINTS.wrong) / 365)} complaints a day, at one helpline alone</h2>
          <p>
            The parcel never came, or the wrong product was in it. That is how often people in India told the National
            Consumer Helpline so in 2025, and it is only one of the places where they can complain.
          </p>
          <p className="small"><a href={COMPLAINTS.source} target="_blank" rel="noreferrer">The government's answer in the Lok Sabha, 12 August 2026</a></p>
        </div>
        <dl>
          <div><dt>{COMPLAINTS.never.toLocaleString("en-IN")}</dt><dd>said that it never came</dd></div>
          <div><dt>{COMPLAINTS.wrong.toLocaleString("en-IN")}</dt><dd>got the wrong product</dd></div>
          <div><dt>{COMPLAINTS.refund.toLocaleString("en-IN")}</dt><dd>got no refund or replacement</dd></div>
          <div><dt>{COMPLAINTS.all.toLocaleString("en-IN")}</dt><dd>complaints about online shopping in all</dd></div>
        </dl>
      </section>

      <section className="wrap compare">
        <h2>The warehouse should not be the judge</h2>
        <table>
          <thead><tr><td /><th scope="col">On a marketplace today</th><th scope="col">With Baton</th></tr></thead>
          <tbody>
            <Versus what="Who holds the money" today="The platform">A contract nobody controls</Versus>
            <Versus what="Who keeps the records" today="The platform">Everyone who touched the parcel</Versus>
            <Versus what="Who decides who pays" today="The platform, even when its own warehouse is at fault">The signatures, or a panel both sides chose</Versus>
            <Versus what="When the seller is paid" today="Days or weeks after delivery">At delivery, for a fee of 2%</Versus>
            <Versus what="When a return is refunded" today="After someone checks it">At the door, when the courier signs</Versus>
          </tbody>
        </table>
      </section>

      <section className="field glow table-call">
        <div className="wrap">
          <Art of="kit" alt="A roll of clear tape, a printed label and a pinch of mustard seeds" />
          <div className="text">
            <h2>Hand over a real box</h2>
            <p className="lead">Print a label, take a pinch of mustard seeds and some clear tape. Then every phone in the room becomes the seller, the warehouse, the courier or the buyer.</p>
            <div className="row">
              <a className="go" href="#/phones">Try it with real phones</a>
              <a className="go quiet" href="#/label">Print the label</a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

const Versus = ({ what, today, children }: { what: string; today: string; children: ReactNode }) => (
  <tr><th scope="row">{what}</th><td><span><Icon of={Minus} />{today}</span></td><td><span><Icon of={Check} />{children}</span></td></tr>
);

const Question = ({ ask, art, more, className, children }: { ask: string; art: ReactNode; more?: ReactNode; className?: string; children: ReactNode }) => (
  <li className={className}><div className="show">{art}</div><h3>{ask}</h3><p>{children}</p>{more}</li>
);

/** Where ₹20,000 in banknotes goes. */
const Notes = () => (
  <dl className="ledger">
    <div><dt>Notes in the courier's hand</dt><dd>+₹20,000</dd></div>
    <div className="less"><dt>The courier's bond</dt><dd>−₹20,000</dd></div>
    <div className="more"><dt>For the seller, in the contract</dt><dd>+₹20,000</dd></div>
  </dl>
);

/** Whose money is behind a courier who has little of their own. The numbers are those of the story. */
const Stack = () => (
  <div className="stackart">
    <div><i style={{ flexGrow: 2.5 }} /><i style={{ flexGrow: 10 }} /><i style={{ flexGrow: 10 }} /></div>
    <dl>
      <div><dt>The courier</dt><dd>₹2,500, lost first</dd></div>
      <div><dt>First backer</dt><dd>₹10,000</dd></div>
      <div><dt>Second backer</dt><dd>₹10,000</dd></div>
    </dl>
  </div>
);

const TwoPhones = () => (
  <div className="twophones" aria-hidden="true">
    <div><Code text="Baton. I have it, in good condition." label="" /></div>
    <span><i /><i /><i /></span>
    <div><Code text="Baton. I gave it to the courier." label="" /></div>
  </div>
);

/** Telugu and Hindi letters are the biggest files of this page, so they come when somebody gets here. */
function Voices() {
  const [ref, near] = useNear<HTMLUListElement>();
  return <ul className="voices" ref={ref}>{LANGS.map(([l]) => <li key={l} lang={l}>{near || l === "en" ? tell(l, "You are responsible") : "…"}</li>)}</ul>;
}
