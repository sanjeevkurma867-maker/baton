import type { ReactNode } from "react";
import every from "../../docs/every.json";
import gas from "../../docs/gas.json";
import type { Net } from "../../shared/protocol.ts";
import { Tick } from "./marks.tsx";
import { Parts } from "./Parts.tsx";

const count = (n: number) => n.toLocaleString("en-GB");
const total = (...names: (keyof typeof gas)[]) => count(names.reduce((sum, n) => sum + gas[n], 0));
const BUYS = "Buyer pays into the contract", GETS = "Buyer's signature is recorded", PAYS = "Final payout after the return window";

const cases: [string, string, string][] = [
  ["The box never arrives", "The last signature shows who had it", "That carrier, from its locked money"],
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

export function How({ net }: { net: Net }) {
  return (
    <>
      <section className="wrap anatomy">
        <div className="intro-text">
          <h1>Three signatures each time a box changes hands</h1>
          <p>A receipt counts only if all three signed it. So the last person on a receipt is the last person who had the box.</p>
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
        <dl className="lies">
          <Lie who="What if the seal lies?">
            It is a pinch of mustard seeds under clear tape. The way they fell is the key. Opening the box moves them, so
            the seal has to sign before that. A photo gives the same key, but it is flat, and the phone looks for that.
          </Lie>
          <Lie who="What if the receiver lies?">
            Signing for a bad box, or for a photo of a seal, makes it their problem. So they have every reason to look first.
          </Lie>
          <Lie who="What if the giver lies?">
            They cannot hand anything over alone. Without the receiver's signature they are still responsible.
          </Lie>
          <Lie who="What if two of them lie together?">
            Two carriers can only pass the blame to each other, and both have locked the full price. If a courier and a buyer
            swear that a good phone was a brick, the reviewers can name the courier.
          </Lie>
          <Lie who="What if the reviewers lie?">
            Everyone accepted the same three before any money moved, and two of them have to agree. They are people, so they
            can be wrong. That is why they are only asked when no signature can settle it.
          </Lie>
          <Lie who="What if this website lies?">
            It only pays the gas and carries locked messages. Each phone checks every signature, reads the blockchain
            itself and keeps its own receipts. Two phones can even sign with no internet, and any wallet can send the
            receipts later.
          </Lie>
        </dl>
      </section>

      <Parts net={net} />

      <section className="wrap compare">
        <h2>Who pays when something goes wrong</h2>
        <div className="scroll">
          <table className="who">
            <thead><tr><th scope="col">What happened</th><th scope="col">What the receipts show</th><th scope="col">Who pays</th></tr></thead>
            <tbody>{cases.map(([what, shows, who]) => <tr key={what}><th scope="row">{what}</th><td>{shows}</td><td>{who}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="wrap compare">
        <h2>Two trade-offs, and what we chose</h2>
        <dl className="lies">
          <Lie who="Fast money for the seller, and time for the buyer to return it">
            The same money cannot do both. So the buyer's payment waits in the contract until the time to return is over,
            and somebody else pays the seller at delivery, for a discount of 2%. If the item comes back, the contract
            refunds the buyer, and the seller's bond repays whoever paid early.
          </Lie>
          <Lie who="No company as the judge, and still an end to every case">
            Somebody has to decide the cases that no signature can settle, for example when a buyer opened the box alone.
            Here that is three reviewers. Everyone accepts the same three before any money moves, and two have to agree.
            They are asked for nothing else.
          </Lie>
        </dl>
      </section>

      <section className="ink">
        <div className="wrap why">
          <div>
            <h2>The company in the dispute should not run the court</h2>
            <p>
              Signed receipts could sit in an ordinary database. The trouble is who runs it. On a marketplace, the company
              that owns the warehouse also holds the money, keeps the records and judges the claim. When its own warehouse
              loses a parcel, it judges itself.
            </p>
            <p>
              The blockchain cannot look inside a box. People and seals do that, with their own money behind what they sign.
              What it can do is these four jobs, without belonging to anyone in the dispute.
            </p>
          </div>
          <dl>
            <div><dt>It holds the money</dt><dd>The contract has no owner, no pause button and no way to change its rules.</dd></div>
            <div><dt>It keeps the time</dt><dd>"Nobody showed a receipt" proves something only if everyone looks in the same place at the same clock.</dd></div>
            <div><dt>It makes the carrier pay</dt><dd>The full price is locked before the box moves. Nobody can quietly unlock it for a friend.</dd></div>
            <div><dt>It fixes the deal</dt><dd>The seller, every carrier and the buyer sign the same terms. Change one letter and it is a different order.</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap everybody">
        <div className="text">
          <h2>One honest person against everybody else</h2>
          <p>
            A computer played out every dispute it could find on the real contract. One person is honest, and all the others
            work together against them. They know the key of the seal, sign anything for each other with any date, and get
            their transactions in first. In every situation it tried everything they could do.
            That is {count(every.moves)} moves and {count(every.endings)} endings.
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
          <table>
            <thead><tr><th scope="col">What the others tried</th><th scope="col">Why it does not work</th></tr></thead>
            <tbody>{tried.map(([what, why]) => <tr key={what}><th scope="row">{what}</th><td>{why}</td></tr>)}</tbody>
          </table>
          <p className="small">
            It takes some things for granted. The honest person's phone notices a broken seal, their transactions arrive in
            time, and they have the ₹500. Two of the three reviewers answer in time and never blame an honest person. It
            covers routes with up to {every.longest} carriers, and up to 4 handovers with the honest person.
          </p>
        </div>
      </section>

      <section className="wrap facts">
        <div>
          <h2>What it costs</h2>
          <p>An honest order takes three transactions. Every handover in between is free, because the receipts stay on people's phones.</p>
          <table>
            <thead><tr><th scope="col">Step</th><th scope="col">Gas</th></tr></thead>
            <tbody>
              <tr><th scope="row">The buyer pays</th><td>{total(BUYS)}</td></tr>
              <tr><th scope="row">The delivery is recorded</th><td>{total(GETS)}</td></tr>
              <tr><th scope="row">The contract pays out</th><td>{total(PAYS)}</td></tr>
              <tr className="sum"><th scope="row">An honest order</th><td>{total(BUYS, GETS, PAYS)}</td></tr>
              <tr><th scope="row">The same order, paid in cash</th><td>{total(`${BUYS} (cash)`, `${GETS} (cash)`, `${PAYS} (cash)`)}</td></tr>
              <tr><th scope="row">Paying the seller early</th><td>+ {total("Seller is paid early")}</td></tr>
              <tr><th scope="row">A return, there and back</th><td>+ {total("Return is collected and refunded", "Seller signs for the return")}</td></tr>
              <tr><th scope="row">A whole dispute</th><td>+ {total("A case is opened", "Two receipts are shown", "The case is settled")}</td></tr>
              <tr><th scope="row">Each signature made with a fingerprint</th><td>+ {total("Each fingerprint in place of a key")}</td></tr>
              <tr><th scope="row">Putting money behind a carrier</th><td>{total("Somebody backs the carrier")}</td></tr>
            </tbody>
          </table>
          <p className="small">Measured by running the contract, not estimated. At the prices of 30 December 2026, an honest order on Base comes to about 30 paise, or 45 if everyone signs with a fingerprint. The relay pays it, so nobody needs gas to buy, sell or carry.</p>
        </div>
        <div>
          <h2>What is public</h2>
          <ul className="checks public">
            <li><Tick ok /><span>Price, weight, deadlines and who paid</span></li>
            <li><Tick ok /><span>What each seller and carrier has carried, and how often it was their fault</span></li>
            <li><Tick ok /><span>The buyer's address, which is a new one for every order</span></li>
            <li><Tick ok /><span>Hashes of the item, the photos and the terms, which nobody can turn back</span></li>
            <li><Tick ok={false} /><span>Never names, phone numbers or home addresses</span></li>
            <li><Tick ok={false} /><span>Never a fingerprint, because it stays inside the phone</span></li>
            <li><Tick ok={false} /><span>Never the product, its serial number or the photos</span></li>
            <li><Tick ok={false} /><span>Never the receipts in between, unless there is a dispute</span></li>
          </ul>
        </div>
      </section>

      <section className="wrap limits">
        <h2>What Baton cannot do</h2>
        <ul>
          <li><b>Stop a seller from packing a fake.</b> Open the box at the door, where two people see it. If you open it alone, only the panel can help you.</li>
          <li><b>See through a lie that two people sign.</b> Then three reviewers have to find out who it was. An honest person who calls them can lose the ₹500 fee, if the liar has no money here.</li>
          <li><b>Work without money behind it.</b> A carrier with 1,000 parcels a day at ₹800, three days on the road, has about ₹24 lakh locked. Other people can put in most of it. If they earn 12% a year, that adds about 80 paise to each parcel.</li>
          <li><b>Know that the cash is real.</b> The courier counts the notes before signing. The contract then takes the same amount from the courier's bond.</li>
          <li><b>Feel the seal for you.</b> A copy printed as high as real seeds can fool a camera. A finger notices, so the phone asks you to run one over it. A very careful cut that moves almost no seed can get past both.</li>
          <li><b>Force a carrier to collect a return.</b> If nobody comes, the contract has nothing to judge.</li>
          <li><b>Wait for ever.</b> Someone has to show the receipt in time. Any copy will do, and the relay shows the ones it has. A receipt signed with no internet has to get online before the deadline too.</li>
        </ul>
      </section>

      <section className="wrap contracts">
        <h2>The contracts on {net.name}</h2>
        <dl>
          <Address net={net} name="Baton" at={net.baton}>Holds the money and decides who pays</Address>
          <Address net={net} name="Pools" at={net.pools}>Lets people put money behind a carrier</Address>
          <Address net={net} name="Passkeys" at={net.passkeys}>Makes wallets that open with a fingerprint</Address>
          <Address net={net} name="Test rupee" at={net.token}>Play money that anyone can make</Address>
          <Address net={net} name="Batch" at={net.batch}>Sends several signed actions as one transaction</Address>
        </dl>
      </section>
    </>
  );
}

const Lie = ({ who, children }: { who: string; children: ReactNode }) => <div><dt>{who}</dt><dd>{children}</dd></div>;

const Address = ({ net, name, at, children }: { net: Net; name: string; at: string; children: ReactNode }) => (
  <div>
    <dt>{name}<span>{children}</span></dt>
    <dd>{net.explorer ? <a href={`${net.explorer}/address/${at}`} target="_blank" rel="noreferrer"><code>{at}</code></a> : <code>{at}</code>}</dd>
  </div>
);
