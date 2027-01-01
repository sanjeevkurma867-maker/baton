// One carrier: the record nobody can edit, whose money is behind them, and a way to add some.
import { ArrowRight, FileText, Timer, Unlink } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { getAddress, isAddress } from "viem";
import type { Chain } from "../../../shared/chain.ts";
import type { Signer } from "../../../shared/passkey.ts";
import { showRupees } from "../../../shared/protocol.ts";
import { back, CHOICES, leave, OWN_PART, perDay, room, spare, stake, takeOut, unstake, whole } from "../backing.ts";
import { Tick } from "../marks.tsx";
import { backerKey, keepKey, keptKeys, learnName, loadPut, nameOf, savePut, type Own } from "../phones/device.ts";
import { Act, useSpan } from "../phones/parts.tsx";
import { useSeconds } from "../phones/useRoom.ts";
import { newOwn, selfOf, useWays, Ways } from "../phones/ways.tsx";
import { AddressTag, Bones, Icon, Notice, named } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import { Face, Growing, Invite, Pile } from "./pieces.tsx";
import { ADDRESS, settle, short, timeOf, useCarrier, type Carrier } from "./use.ts";

const same = (a: string, b?: string) => a.toLowerCase() === b?.toLowerCase();
/** A link can be broken in ways that make a browser throw. */
const plain = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return "";
  }
};

export function CarrierPage({ chain, at, given, asked, card, top }: {
  chain: Chain; at: string; given?: string;
  /** Puts the title where this page wants it. */
  top: (title: ReactNode) => ReactNode;
  /** True when somebody opened an invitation, and the page is about joining in. */
  asked: boolean; card: RefObject<HTMLDivElement | null>;
}) {
  const { t, line, known } = useWords();
  const { net } = chain;
  const [own, setOwn] = useState(backerKey);
  const me = useMemo(() => own && selfOf(net, own), [net, own]);
  const { carrier, again, lost } = useCarrier(chain, at, me?.address);
  // A name travels in the link, from person to person. The chain never sees it.
  const name = useMemo(() => {
    if (!isAddress(at)) return null;
    if (given && plain(given).trim()) learnName(at, plain(given));
    return nameOf(at);
  }, [at, given]);

  if (!isAddress(at)) {
    const all = <a className="go" href="#/carriers">{t("See all carriers")}</a>;
    return asked ? <Notice of={Unlink} title={t("This link is not complete")}><p>{t("Ask them to send it again.")}</p>{all}</Notice>
      : top(<><h1>{t("That is not an address")}</h1><p className="lead">{line(ADDRESS)}</p>{all}</>);
  }
  if (!carrier) {
    return (
      <>
        {top(lost
          ? <><h1>{t("We could not read the record")}</h1><p className="lead">{known(lost)} {t("This page tries again by itself.")}</p></>
          : <h1 className="reading">{t("Reading the record from {name}", { name: named(net) })}</h1>)}
        <div className={asked ? "cards" : "wrap overlap cards"}><div className="label"><Bones of={6} /></div><div className="seen"><Bones of={4} /></div></div>
      </>
    );
  }
  const { pool, account } = carrier;
  const mine = pool && keptKeys().map((o) => selfOf(net, o)).find((s) => s && same(s.address, pool.carrier));
  const who = name ?? short(getAddress(at));
  return (
    <>
      {top(<>
        <h1>{!asked && <Face of={at} />}{!asked ? who : name ? t("Stand behind {name}", { name }) : t("Stand behind a carrier")}</h1>
        <p className="lead">{t(!pool && !account.bond && !account.carried && !account.faults ? "This address has no bond and no record yet."
          : !pool ? "All the money behind this carrier is their own."
          : asked ? "This carrier needs money behind each parcel. Put in some of yours, and they pay you for it every second."
            : "Other people's money stands behind this carrier too, and the carrier pays them for it every second.")}</p>
        {!asked && <AddressTag at={getAddress(at)} explorer={net.explorer} what={who} full />}
      </>)}
      <div className={asked ? "cards" : "wrap overlap cards"}>
        <div className="label" ref={card}>
          <h2>{t("Money behind this carrier")}</h2>
          <Pile account={account} pool={pool} />
          {pool && !mine && <Backing chain={chain} carrier={carrier} own={own} set={setOwn} me={me} again={again} />}
        </div>
        <div className="stack">
          {mine && pool && <Mine chain={chain} carrier={carrier} self={mine} again={again} />}
          <Marks chain={chain} carrier={carrier} />
        </div>
      </div>
    </>
  );
}

// ───────────────────────────── The record ─────────────────────────────

function Marks({ chain, carrier: { who, account } }: { chain: Chain; carrier: Carrier }) {
  const { t } = useWords();
  const [cases, setCases] = useState<Awaited<ReturnType<Chain["faults"]>>>([]);
  const { carried, faults } = account;
  useEffect(() => {
    let live = true;
    chain.faults(who, faults).then((c) => live && setCases(c), () => {});
    return () => { live = false; };
  }, [chain, who, faults]);
  return (
    <div className="seen marks">
      <h2>{t("Public record")}</h2>
      <dl>
        <div className={carried ? "fine" : undefined}><dt>{t("Parcels that arrived")}</dt><dd>{carried}</dd></div>
        <div className={faults ? "gap" : undefined}><dt>{t("Times found responsible")}</dt><dd>{faults}</dd></div>
      </dl>
      {cases.map(({ id, block }) => <a key={id} className="caselink" href={`#/case/${id}/${block}`}><Icon of={FileText} />{t("Read case {id}", { id: short(id) })}<Icon of={ArrowRight} /></a>)}
      <p className="small">{t("The contract writes this record itself. Nobody can delete a line of it, and that includes us.")}</p>
      <p className="small">{t("A carrier can send parcels to themselves, or start again with an empty record. The money is harder to fake.")}</p>
    </div>
  );
}

// ───────────────────────────── Standing behind somebody ─────────────────────────────

type Props = { chain: Chain; carrier: Carrier; again: () => Promise<void> };

function Backing({ own, set, me, ...props }: Props & { own: Own | null; set: (own: Own) => void; me: Signer | null }) {
  const { t } = useWords();
  const value = props.carrier.part?.value ?? 0n;
  return value && me ? (
    <>
      <Part {...props} me={me} />
      <details><summary>{t("Put in more")}</summary><Stand {...props} own={own} set={set} /></details>
    </>
  ) : <Stand {...props} own={own} set={set} />;
}

function Stand({ chain, carrier, own, set, again }: Props & { own: Own | null; set: (own: Own) => void }) {
  const { t } = useWords();
  const span = useSpan();
  const choice = useWays();
  const [picked, setPicked] = useState<bigint | null>(null);
  const pool = carrier.pool!;
  const fits = CHOICES.filter((c) => c <= room(pool));
  const amount = picked && fits.includes(picked) ? picked : fits.at(-1);
  if (!amount) return <p className="extra">{t("Nobody else can join right now. The carrier has to put in more of their own first.")}</p>;

  const go = async () => {
    const mine = own ?? (await newOwn(chain.net, choice!.way, "backer"));
    // Keep the key before any money moves, so it can never be lost with the money in it.
    keepKey("backer", mine);
    set(mine);
    await settle(chain, await back(chain.net, selfOf(chain.net, mine)!, pool.at, amount));
    savePut(pool.at, loadPut(pool.at) + amount);
    await again();
  };
  return (
    <div className="extra">
      <fieldset>
        <legend>{t("How much do you put in?")}</legend>
        {CHOICES.map((c) => (
          <label key={c} className="pick two">
            <input type="radio" name="amount" disabled={!fits.includes(c)} checked={c === amount} onChange={() => setPicked(c)} />
            <span><b>{showRupees(c)}</b>{fits.includes(c) ? t("You earn {money} a day", { money: showRupees(perDay(c, pool.rent)) }) : t("More than the carrier's own part allows")}</span>
          </label>
        ))}
      </fieldset>
      {!own && choice && <Ways choice={choice} />}
      <Act disabled={!own && !choice} run={go}>{t("Put in {money}", { money: showRupees(amount) })}</Act>
      <p className="small">{t("This is play money. You can lose it if the carrier loses a parcel, and you can take it out {span} after you ask.", { span: span(pool.notice) })}</p>
    </div>
  );
}

/** What somebody has behind this carrier, growing every second, and the way out. */
function Part({ chain, carrier, me, again }: Props & { me: Signer }) {
  const { t } = useWords();
  const span = useSpan();
  useSeconds();
  const [gone, setGone] = useState<bigint | null>(null);
  const pool = carrier.pool!;
  const { value, leavingAt, asked } = carrier.part!;
  const put = loadPut(pool.at);
  const healthy = pool.own > 0n;
  const now = timeOf(carrier);
  const [wait, late] = [leavingAt - now, leavingAt > 0 && now > leavingAt + pool.notice];
  const covering = value > pool.own + pool.theirs - carrier.account.locked;
  if (gone) return <p className="got"><Tick ok />{t("{money} is back in your own account.", { money: showRupees(gone) })}</p>;
  return (
    <div className="extra yours">
      <h2>{t("Your part")}</h2>
      <Growing value={value} rent={healthy ? pool.rent : 0} read={carrier.read} />
      {put > value ? <p className="oops">{t("You put in {money}. The rest paid for a lost parcel.", { money: showRupees(put) })}</p>
        : <p>{t("You earn {money} a day", { money: showRupees(perDay(value, pool.rent)) })}</p>}
      {leavingAt === 0 || late ? (
        <>
          {late && <p>{t("You had {span} to take it out, and that is over. You can ask again.", { span: span(pool.notice) })}</p>}
          <Act className="go quiet" run={async () => { await settle(chain, await leave(chain.net, me, pool.at, asked)); await again(); }}>{t("I want my money back")}</Act>
        </>
      ) : wait > -1 ? <p className="clock"><Icon of={Timer} size={24} /><span><b>{span(wait + 1)}</b> {t("until you can take it out")}</span></p>
        : covering ? <p>{t("Your money is covering a parcel. You can take it out as soon as that is delivered.")}</p> : (
          <Act run={async () => {
            await settle(chain, takeOut(me.address, pool.at));
            savePut(pool.at, 0n);
            setGone(value);
          }}>{t("Take it out")}</Act>
        )}
    </div>
  );
}

// ───────────────────────────── The carrier's own view ─────────────────────────────

function Mine({ chain, carrier, self, again }: Props & { self: Signer }) {
  const { t } = useWords();
  const pool = carrier.pool!;
  const loose = pool.own + pool.theirs - carrier.account.locked;
  const most = whole(spare(pool) < loose ? spare(pool) : loose);
  return (
    <div className="label">
      <h2>{t("Ask people to stand behind you")}</h2>
      {room(pool) >= CHOICES[0] ? <Invite pool={pool.at} /> : (
        <>
          <p>{t("More people can join when you put in more of your own.")}</p>
          <Act className="go quiet" run={async () => { await settle(chain, await stake(chain.net, self, pool.rent, OWN_PART)); await again(); }}>
            {t("Put in {money}", { money: showRupees(OWN_PART) })}
          </Act>
        </>
      )}
      <p className="small">{t("To carry with this money, join a table as the courier in this same browser.")}</p>
      {most > 0n && (
        <div className="extra">
          <p>{t("{money} of your own part is not needed right now.", { money: showRupees(most) })}</p>
          <Act className="go quiet" run={async () => {
            const { asked } = await chain.part(pool.at, self.address);
            await settle(chain, await unstake(chain.net, self, pool.at, most, asked));
            await again();
          }}>{t("Take it out")}</Act>
        </div>
      )}
    </div>
  );
}
