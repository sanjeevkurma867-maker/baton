import {
  ArrowRight, Banknote, CodeXml, Eye, EyeOff, FileSignature, Gavel, Globe, HandCoins, Hourglass, PackageCheck, PackageOpen, Play, Scale, Sprout, Timer, Users, Vault,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import every from "../../docs/every.json";
import gas from "../../docs/gas.json";
import live from "../../docs/live.json";
import type { Net } from "../../shared/protocol.ts";
import { CODE, VIDEO } from "./links.ts";
import { Tick } from "./marks.tsx";
import { Parts } from "./Parts.tsx";
import { AddressTag, Icon, named } from "./ui.tsx";

const count = (n: number) => n.toLocaleString("en-GB");
const sum = (...names: (keyof typeof gas)[]) => names.reduce((all, n) => all + gas[n], 0);
const BUYS = "Buyer pays into the contract", GETS = "Buyer's signature is recorded", PAYS = "Final payout after the return window";

const cases: [string, string, string][] = [
  ["The box never arrives", "The last signature shows who had it", "That carrier, from its bond"],
  ["Someone opens it on the way", "The next phone sees that the seeds have moved, so nobody signs for the box", "Whoever has it"],
  ["The seal is whole but the item is wrong", "The buyer and the courier both sign for what they saw", "The seller, who closed the box"],
  ["The buyer says it never came", "The buyer's own signature", "Nobody. The seller keeps the money"],
  ["The courier keeps the buyer's cash", "The courier signed for the notes", "The courier. The same amount left its bond at that moment"],
  ["The buyer returns a brick", "The courier looks first, and does not sign", "The buyer, who gets no refund"],
  ["A good return is swapped on the way", "The courier signed for the right item", "The courier"],
  ["A carrier loses a parcel with other people's money behind it", "The last signature, as always", "First the carrier's own part, then its backers"],
  ["Nobody takes the box", "It goes back the way it came, signed for at every step", "Nobody. The seller gets the item, the buyer gets the money"],
  ["The buyer opened it alone and says it is wrong", "Nothing, because only one person saw it", "Three reviewers decide"],
  ["A courier and a buyer swear that a good phone was a brick", "Both signatures, so three reviewers have to look", "Whoever they name, and that can be the courier"],
];

const tried: [string, string][] = [
  ["Show an old receipt again", "Only a newer one counts"],
  ["Make up a handover among themselves", "One of them is then the last to sign, and that one pays"],
  ["Empty their bonds in the middle", "The price stays locked until the box has arrived"],
  ["Pass the blame round in circles", "Everyone has one clock for the whole order, and it runs out"],
  ["Hide the receipts", "The honest person's phone has a copy of each one it signed"],
];

const HONEST = sum(BUYS, GETS, PAYS);
/** Each step, its gas, and whether that comes on top of an order. */
const costs: [string, number, "part" | "sum" | "whole" | "more"][] = [
  ["The buyer pays", sum(BUYS), "part"],
  ["The delivery is recorded", sum(GETS), "part"],
  ["The contract pays out", sum(PAYS), "part"],
  ["An honest order", HONEST, "sum"],
  ["The same order, paid in cash", sum(`${BUYS} (cash)`, `${GETS} (cash)`, `${PAYS} (cash)`), "whole"],
  ["Paying the seller early", sum("Seller is paid early"), "more"],
  ["A return, there and back", sum("Return is collected and refunded", "Seller signs for the return"), "more"],
  ["A whole dispute", sum("A case is opened", "Two receipts are shown", "The case is settled"), "more"],
  ["Each signature made with a fingerprint", sum("Each fingerprint in place of a key"), "more"],
  ["Putting money behind a carrier", sum("Somebody backs the carrier"), "whole"],
];
const dearest = Math.max(...costs.map(([, gas]) => gas));

/** How much gas fits into a day on Base: 40 million in a block, and a block every two seconds. Read on 31 December 2026. */
const ROOM = 40_000_000 * 43_200;
const crowds: [string, number][] = [["A hundred thousand orders a day", 100_000], ["A million orders a day", 1_000_000]];

const PAGE: [string, string][] = [
  ["lies", "Who could lie"], ["parts", "The parts"], ["pays", "Who pays"], ["court", "Why a blockchain"], ["everybody", "Attacks"], ["facts", "Cost and privacy"],
  ["limits", "Limits"], ["contracts", "Contracts"],
];

/** The parts of this long page, and where you are in it. */
function Jump() {
  const [at, setAt] = useState("");
  useEffect(() => {
    // Whatever crosses a line in the upper part of the screen is what people are reading.
    const eye = new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) if (isIntersecting) setAt(target.id);
    }, { rootMargin: "-30% 0px -68% 0px" });
    // The top of the page has no name, so there no part is marked.
    eye.observe(document.querySelector(".how > .banner")!);
    for (const [id] of PAGE) eye.observe(document.getElementById(id)!);
    return () => eye.disconnect();
  }, []);
  useEffect(() => {
    const chip = document.querySelector<HTMLElement>(".jump [aria-current]");
    // It moves sideways on a small screen, and only sideways.
    document.querySelector(".jump > .wrap")!.scrollTo({ left: chip ? chip.offsetLeft - 24 : 0, behavior: "smooth" });
  }, [at]);
  return (
    <nav className="jump" aria-label="On this page">
      <div className="wrap">
        {PAGE.map(([id, name]) => <button key={id} aria-current={at === id || undefined} onClick={() => document.getElementById(id)!.scrollIntoView()}>{name}</button>)}
      </div>
    </nav>
  );
}

export function How({ net }: { net: Net | null }) {
  return (
    <div className="how">
      <section className="banner field glow">
        <div className="wrap">
          <div className="text">
            <h1>Three signatures each time a box changes hands</h1>
            <p className="lead">A receipt counts only if all three signed it. So the last person on a receipt is the last person who had the box.</p>
            <div className="row">
              <a className="go" href={VIDEO} target="_blank" rel="noreferrer"><Icon of={Play} />Watch the video</a>
              <a className="go quiet" href={CODE} target="_blank" rel="noreferrer"><Icon of={CodeXml} />Read the code</a>
            </div>
          </div>
          <div className="slip" role="img" aria-label="A receipt with the signatures of the seal, the courier and the warehouse">
            <p className="slip-head">Receipt</p>
            <dl>
              <div><dt>From</dt><dd>Warehouse</dd></div>
              <div><dt>To</dt><dd>Courier</dd></div>
              <div><dt>Weight</dt><dd>412 g</dd></div>
              <div><dt>Inside</dt><dd>Not opened</dd></div>
              <div><dt>Photo</dt><dd>0x7be1…c40a</dd></div>
            </dl>
            <ul>
              <li><Tick ok /><div><b>The seal signs first</b><span>I belong to this order, and I was here.</span></div></li>
              <li><Tick ok /><div><b>Then the courier</b><span>I have it, in good condition.</span></div></li>
              <li><Tick ok /><div><b>Then the warehouse</b><span>I gave it to the courier.</span></div></li>
            </ul>
          </div>
        </div>
      </section>
      <Jump />

      <section className="wrap" id="lies">
        <h2>What if one of them lies?</h2>
        <dl className="lies">
          <Lie icon={Sprout} who="What if the seal lies?">
            It is a pinch of mustard seeds under clear tape. The way they fell is the key. Opening the box moves them, so
            the seal has to sign before that. A photo gives the same key, but it is flat, and the phone looks for that.
          </Lie>
          <Lie icon={PackageCheck} who="What if the receiver lies?">
            Signing for a bad box, or for a photo of a seal, makes it their problem. So they have every reason to look first.
          </Lie>
          <Lie icon={PackageOpen} who="What if the giver lies?">
            They cannot hand anything over alone. Without the receiver's signature they are still responsible.
          </Lie>
          <Lie icon={Users} who="What if two of them lie together?">
            Two carriers can only pass the blame to each other, and both have locked the full price. If a courier and a buyer
            swear that a good phone was a brick, the reviewers can name the courier.
          </Lie>
          <Lie icon={Gavel} who="What if the reviewers lie?">
            Everyone accepted the same three before any money moved, and two of them have to agree. They are people, so they
            can be wrong. That is why they are only asked when no signature can settle it.
          </Lie>
          <Lie icon={Globe} who="What if this website lies?">
            It only pays the gas and carries locked messages. Each phone checks every signature, reads the blockchain
            itself and keeps its own receipts. Two phones can even sign with no internet, and any wallet can send the
            receipts later.
          </Lie>
        </dl>
      </section>

      <Parts net={net} />

      <section className="wrap" id="pays">
        <h2>Who pays when something goes wrong</h2>
        <table className="card who">
          <thead><tr><th scope="col">What happened</th><th scope="col">What the receipts show</th><th scope="col">Who pays</th></tr></thead>
          <tbody>{cases.map(([what, shows, who]) => <tr key={what}><th scope="row">{what}</th><td data-name="What the receipts show">{shows}</td><td data-name="Who pays">{who}</td></tr>)}</tbody>
        </table>
        <h2 className="next">Two trade-offs, and what we chose</h2>
        <dl className="lies two">
          <Lie icon={Hourglass} who="Fast money for the seller, and time for the buyer to return it">
            The same money cannot do both. So the buyer's payment waits in the contract until the time to return is over,
            and somebody else pays the seller at delivery, for a discount of 2%. If the item comes back, the contract
            refunds the buyer, and the seller's bond repays whoever paid early.
          </Lie>
          <Lie icon={Scale} who="No company as the judge, and still an end to every case">
            Somebody has to decide the cases that no signature can settle, for example when a buyer opened the box alone.
            Here that is three reviewers. Everyone accepts the same three before any money moves, and two have to agree.
            They are asked for nothing else.
          </Lie>
        </dl>
      </section>

      <section className="field glow court" id="court">
        <div className="wrap">
          <div>
            <h2>The company in the dispute should not run the court</h2>
            <p>
              Signed receipts could sit in an ordinary database. The trouble is who runs it. On a marketplace, the company
              that runs the warehouse also holds the money, keeps the records and judges the claim. When its own warehouse
              loses a parcel, it judges itself.
            </p>
            <p>
              The blockchain cannot look inside a box. People and seals do that, with their own money behind what they sign.
              What it can do is these four jobs, without belonging to anyone in the dispute.
            </p>
          </div>
          <dl>
            <div><Icon of={Vault} size={26} /><dt>It holds the money</dt><dd>The contract has no owner, no pause button and no way to change its rules.</dd></div>
            <div><Icon of={Timer} size={26} /><dt>It keeps the time</dt><dd>"Nobody showed a receipt" proves something only if everyone looks in the same place and at the same clock.</dd></div>
            <div><Icon of={HandCoins} size={26} /><dt>It makes the carrier pay</dt><dd>The full price is locked before the box moves. Nobody can quietly unlock it for a friend.</dd></div>
            <div><Icon of={FileSignature} size={26} /><dt>It fixes the deal</dt><dd>The seller, every carrier and the buyer sign the same terms. Change one letter and it is a different order.</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap everybody" id="everybody">
        <div className="text">
          <h2>One honest person against everybody else</h2>
          <dl className="numbers">
            <div><dt>{count(every.moves)}</dt><dd>moves tried</dd></div>
            <div><dt>{count(every.endings)}</dt><dd>endings reached</dd></div>
            <div><dt>₹500</dt><dd>the most it ever cost</dd></div>
          </dl>
          <p>
            A computer played out every dispute it could find on the real contract. One person is honest, and all the others
            work together against them. They know the key of the seal, sign anything for each other with any date, and get
            their transactions in first. In every situation it tried everything they could do.
          </p>
          <p>
            The honest person never lost the phone or its price. The most it cost them was ₹500, when they had to call the
            reviewers and the person who was named had no money here.
          </p>
          <p>
            It also found a real hole, in six moves. A courier and a buyer swore that a good phone was a brick, and the
            reviewers could only name the seller. Now they can name the courier. <a href="#/play/two-liars">See it happen</a>
          </p>
        </div>
        <div>
          <h3>What the others tried, and why it does not work</h3>
          <ul className="tried">
            {tried.map(([what, why]) => <li key={what}><Tick ok={false} /><b>{what}</b><p>{why}</p></li>)}
          </ul>
          <p className="small">
            It takes some things for granted. The honest person's phone notices a broken seal, their transactions arrive in
            time, and they have the ₹500. Two of the three reviewers answer in time and never blame an honest person. It
            covers routes with up to {every.longest} carriers, and up to 4 handovers with the honest person.
          </p>
        </div>
      </section>

      <section className="wrap facts" id="facts">
        <div>
          <h2>What it costs</h2>
          <p>An honest order takes three transactions. Every handover in between is free, because the receipts stay on people's phones.</p>
          <p className="price"><Icon of={Banknote} size={30} /><span><b>About 30 paise</b> for an honest order on Base, at the prices of 30 December 2026. The relay pays it.</span></p>
          <table>
            <thead><tr><th scope="col">Step</th><th scope="col">Gas</th></tr></thead>
            <tbody>
              {costs.map(([step, gas, kind]) => (
                <tr key={step} className={kind}>
                  <th scope="row">{step}<i aria-hidden="true"><em style={{ width: `${(100 * gas) / dearest}%` }} /></i></th>
                  <td>{kind === "more" && "+ "}{count(gas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small">Measured by running the contract, not estimated. If everyone signs with a fingerprint, an honest order comes to about 45 paise. Nobody needs gas to buy, sell or carry.</p>
        </div>
        <div>
          <h2>What is public</h2>
          <div className="card seenby">
            <h3><Icon of={Eye} size={22} />Anyone can see</h3>
            <ul>
              <li>Price, weight, deadlines and who paid</li>
              <li>What each seller and carrier has carried, and how often it was their fault</li>
              <li>The buyer's address, which is a new one for every order</li>
              <li>Hashes of the item, the photos and the terms, which nobody can turn back</li>
            </ul>
          </div>
          <div className="card seenby never">
            <h3><Icon of={EyeOff} size={22} />Not on the blockchain</h3>
            <ul>
              <li>Names, phone numbers or home addresses</li>
              <li>A fingerprint, because it stays inside the phone</li>
              <li>The product, its serial number or the photos</li>
              <li>The receipts in between, unless there is a dispute</li>
            </ul>
          </div>
          <h2 className="next">How many orders fit</h2>
          <div className="card seenby room">
            <ul>
              {crowds.map(([name, orders]) => {
                const share = Number(((100 * orders * HONEST) / ROOM).toPrecision(2));
                return <li key={name}><span>{name}</span><b>{share}% of Base</b><i aria-hidden="true"><em style={{ width: `${share}%` }} /></i></li>;
              })}
            </ul>
            <p className="small">With the gas limit of 31 December 2026. Beyond that, Baton would need its own chain or more batching.</p>
          </div>
        </div>
      </section>

      <section className="wrap limits" id="limits">
        <h2>What Baton cannot do</h2>
        <ul>
          <li><b>Stop a seller from packing a fake.</b> Open the box at the door, where two people see it. If you open it alone, only the panel can help you.</li>
          <li><b>See through a lie that two people sign.</b> Then three reviewers have to find out who it was. An honest person who calls them can lose the ₹500 fee, if the liar has no money here.</li>
          <li><b>Work without money behind it.</b> A carrier with 1,000 parcels a day at ₹800, three days on the road, has about ₹24 lakh locked. Other people can put in most of it. If they earn 12% a year, that adds about 80 paise to each parcel.</li>
          <li><b>Know that the cash is real.</b> The courier counts the notes before signing. The contract then takes the same amount from the courier's bond.</li>
          <li><b>Feel the seal for you.</b> A copy printed as high as real seeds can fool a camera. A finger notices, so the phone asks you to run one over it. A very careful cut that moves almost no seed can get past both.</li>
          <li><b>Force a carrier to collect a return.</b> If nobody comes, the contract has nothing to judge.</li>
          <li><b>Wait forever.</b> Someone has to show the receipt in time. Any copy will do, and the relay shows the ones it has. A receipt signed with no internet has to get online before the deadline too.</li>
          <li><b>Pay in real rupees yet.</b> The demo uses play money. Which rupee token could be used in India, and under which rules, is an open question.</li>
        </ul>
      </section>

      <section className="wrap contracts" id="contracts">
        <h2>{net ? `The contracts on ${named(net)}` : "The contracts"}</h2>
        <dl className="card">
          <Address net={net} name="Baton" at={net?.baton}>Holds the money and decides who pays</Address>
          <Address net={net} name="Pools" at={net?.pools}>Lets people put money behind a carrier</Address>
          <Address net={net} name="Passkeys" at={net?.passkeys}>Makes wallets that open with a fingerprint</Address>
          <Address net={net} name="Test rupee" at={net?.token}>Play money that anyone can make</Address>
          <Address net={net} name="Batch" at={net?.batch}>Sends several signed actions as one transaction</Address>
        </dl>
        {net && net.chainId === live.chainId && net.baton.toLowerCase() === live.baton.toLowerCase() && <Decided />}
      </section>

      <section className="field glow last">
        <div className="wrap"><h2>The quickest way to understand it is to break it</h2><a className="go" href="#/">Choose who cheats<Icon of={ArrowRight} /></a></div>
      </section>
    </div>
  );
}

/** Cases that the contract on this network has decided, for everybody who would rather read one than play one. */
const Decided = () => (
  <div className="decided">
    <h3>Cases this contract has decided</h3>
    <p>
      On {new Date(live.played).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })} a
      computer played every story on {live.network}. It also took one order to the door and back on the pages of four
      phones, and sent six parcels over the belt of the warehouse. Open a case to read what the contract recorded, with a
      link to every transaction.
    </p>
    <ul>
      {[...live.stories, ...live.more].map((c) => (
        <li key={c.id}><a className="lit" href={c.case}><b>{c.title}</b><span>{c.end}</span><Icon of={ArrowRight} /></a></li>
      ))}
    </ul>
  </div>
);

const Lie = ({ icon, who, children }: { icon: LucideIcon; who: string; children: ReactNode }) => (
  <div><Icon of={icon} size={26} /><dt>{who}</dt><dd>{children}</dd></div>
);

const Address = ({ net, name, at, children }: { net: Net | null; name: string; at?: string; children: ReactNode }) => (
  <div><dt>{name}<span>{children}</span></dt><dd>{at ? <AddressTag at={at} explorer={net?.explorer} what={name} full /> : "…"}</dd></div>
);
