// Everyone who puts money behind their word, straight from the contract.
import { ArrowDown, ArrowLeft, CloudOff, Search, ShieldCheck, TriangleAlert, Truck } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { isAddress, type Address } from "viem";
import { explain, lineOf, type Chain } from "../../../shared/chain.ts";
import { poolOf } from "../../../shared/passkey.ts";
import { showRupees } from "../../../shared/protocol.ts";
import { OWN_PART, RENT, stake } from "../backing.ts";
import { Mark } from "../marks.tsx";
import { keepKey, loadName, nameOf, ownFor, saveName } from "../phones/device.ts";
import { Act } from "../phones/parts.tsx";
import { Bar } from "../phones/Phone.tsx";
import { backTo } from "../places.ts";
import { newOwn, selfOf, useWays, Ways } from "../phones/ways.tsx";
import { Bones, Icon, Notice, named } from "../ui.tsx";
import { Tongues, useWords } from "../useWords.tsx";
import type { Lang, Sentence } from "../words.ts";
import { CarrierPage } from "./Carrier.tsx";
import { Face } from "./pieces.tsx";
import { ADDRESS, settle, short } from "./use.ts";

/** `#/carriers`, `#/carriers/new`, `#/carriers/<address>`, and `#/back/<address>/<name>` for an invitation. */
export function Carriers({ chain, route: [page, at, name], pick }: Pick & { chain: Chain; route: string[] }) {
  if (page === "back") return <Invited chain={chain} at={at ?? ""} name={name} pick={pick} />;
  return (
    <section className="carriers">
      {at === "new" ? <Start chain={chain} pick={pick} /> : at ? <One key={at} chain={chain} at={at} name={name} pick={pick} /> : <List chain={chain} pick={pick} />}
    </section>
  );
}

type Pick = { pick: (l: Lang) => void };

/** The green top of these pages, with the way back and the languages above it. */
function Top({ pick, back = false, art = true, children }: Pick & { back?: boolean; art?: boolean; children: ReactNode }) {
  const { t } = useWords();
  return (
    <div className="banner field glow">
      <div className="wrap">
        <div className="bar">{back && <a className="back" href="#/carriers" onClick={backTo}><Icon of={ArrowLeft} />{t("All carriers")}</a>}<Tongues pick={pick} /></div>
        <div className="text">{children}</div>
        {art && <div className="art"><Mark place="courier" sizes="430px" /></div>}
      </div>
    </div>
  );
}

function One({ chain, at, name, pick }: Pick & { chain: Chain; at: string; name?: string }) {
  const card = useRef<HTMLDivElement>(null);
  return <CarrierPage chain={chain} at={at} given={name} asked={false} card={card} top={(title) => <Top pick={pick} back art={false}>{title}</Top>} />;
}

/** What somebody sees who scanned a carrier's code. It fills a phone. */
function Invited({ chain, at, name, pick }: { chain: Chain; at: string; name?: string; pick: (l: Lang) => void }) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <section className="handset">
      <div className="field"><Bar pick={pick} card={card} reading={at} /></div>
      <div className="inner alone"><CarrierPage key={at} chain={chain} at={at} given={name} asked card={card} top={(title) => <div className="title">{title}</div>} /></div>
    </section>
  );
}

type Found = Awaited<ReturnType<Chain["parties"]>>;
type Column = "bond" | "locked" | "carried" | "faults";
const COLUMNS: [Column, Sentence][] = [
  ["bond", "Money behind them"], ["locked", "Covering parcels right now"], ["carried", "Parcels that arrived"], ["faults", "Times found responsible"],
];
/** So many at first. The list can be long, and people should find what comes after it. */
const FIRST = 8;
/** Somebody asked for everyone. It stays so when they come back from one of them. */
let asked = false;

function List({ chain, pick }: Pick & { chain: Chain }) {
  const { t, line, known } = useWords();
  const [found, setFound] = useState<Found | null>(null);
  const [by, setBy] = useState<Column | null>(null);
  const [all, setAll] = useState(asked);
  const showAll = () => {
    asked = true;
    flushSync(() => setAll(true));
    // The button is gone now, so the keyboard goes on at the first new one.
    document.querySelectorAll<HTMLElement>(".record tbody a")[FIRST].focus({ preventScroll: true });
  };
  /** Why it could not be read, and whether that was only the line. */
  const [failed, setFailed] = useState<{ why: string; line: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () => {
      if (!document.hidden) chain.parties().then((p) => { if (live) { setFound(p); setFailed(null); } }, (e) => live && setFailed({ why: explain(e), line: !!lineOf(e) }));
    };
    read();
    const timer = setInterval(read, 5_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [chain, tries]);
  const address = typed.trim();
  // The newest come first, until somebody presses the top of a column.
  const list = useMemo(() => {
    const everybody = found?.list ?? [];
    return by ? [...everybody].sort((a, b) => Number(BigInt(b.account[by]) - BigInt(a.account[by]))) : everybody;
  }, [found, by]);
  const most = list.reduce((m, { account: { bond } }) => (bond > m ? bond : m), 1n);
  const share = (n: bigint) => `${Number((n * 1_000n) / most) / 10}%`;
  return (
    <>
      <Top pick={pick}>
        <h1>{t("Would you give them your parcel?")}</h1>
        <p className="lead">{t("The contract keeps a record of everyone who puts money behind their word. Nobody can delete a bad one, and no company can hide it from you.")}</p>
        <form
          className="lookup" onSubmit={(e) => {
            e.preventDefault();
            if (isAddress(address)) location.hash = `#/carriers/${address}`;
            else setWrong(true);
          }}
        >
          <label>
            <span className="unseen">{t("Look up an address")}</span><Icon of={Search} />
            <input
              value={typed} spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="none" enterKeyHint="search" placeholder={`${t("Look up an address")}: 0x…`} aria-invalid={wrong || undefined}
              onChange={(e) => { setTyped(e.target.value); setWrong(false); }}
            />
          </label>
          <button className="go" disabled={!address}>{t("Look it up")}</button>
        </form>
        {wrong && <p className="oops" role="alert">{line(ADDRESS)}</p>}
      </Top>
      <div className="wrap record">
        {failed && found && !failed.line && <p className="oops" role="alert">{known(failed.why)}</p>}
        {!found ? failed ? (
          <Notice sub of={failed.line ? CloudOff : undefined} title={t("We could not read the record")}>
            <p>{known(failed.why)}</p>
            <p className="small" role="status">{t("This page tries again by itself.")}</p>
            <button className="go" onClick={() => { setFailed(null); setTries(tries + 1); }}>{t("Try again")}</button>
          </Notice>
        ) : (
          <div className="card reading"><p role="status">{t("Reading the record from {name}", { name: named(chain.net) })}</p><Bones of={6} /></div>
        ) : !found.total ? (
          <div className="card nobody">
            <div className="ghosts"><Mark place="warehouse" /><Mark place="courier" /></div>
            <h2>{t("Nobody has put up a bond yet.")}</h2>
            <p>{t("The warehouse and the courier of each story appear here.")}</p>
            <a className="go" href="#/">{t("Play a story")}</a>
          </div>
        ) : (
          <>
            <dl className="totals">
              {COLUMNS.map(([c, name]) => {
                const sum = found.list.reduce((n, { account }) => n + BigInt(account[c]), 0n);
                return <div key={c}><dt>{t(name)}</dt><dd>{c === "bond" || c === "locked" ? showRupees(sum) : sum.toLocaleString("en-IN")}</dd></div>;
              })}
            </dl>
            <table className="card">
              <thead><tr>
                <th scope="col">{t("Carrier or seller")}</th>
                {COLUMNS.map(([c, name]) => (
                  <th key={c} scope="col" className={c === "locked" ? "covering" : undefined} aria-sort={by === c ? "descending" : undefined}>
                    <button onClick={() => setBy(by === c ? null : c)}>{t(name)}<Icon of={ArrowDown} size={16} /></button>
                  </th>
                ))}
              </tr></thead>
              <tbody>
                {(all ? list : list.slice(0, FIRST)).map(({ who, account: { bond, locked, carried, faults } }) => (
                  <tr key={who}>
                    <th scope="row"><a href={`#/carriers/${who}`}><Face of={who} />{nameOf(who) ?? short(who)}</a></th>
                    <td data-name={t("Money behind them")}><b>{showRupees(bond)}</b><i className="share" aria-hidden="true"><em style={{ width: share(bond) }}><u style={{ width: bond ? `${Number((locked * 1_000n) / bond) / 10}%` : 0 }} /></em></i></td>
                    <td className="covering" data-name={t("Covering parcels right now")}>{showRupees(locked)}</td>
                    <td data-name={t("Parcels that arrived")}>{carried}</td>
                    <td data-name={t("Times found responsible")}><span className={faults ? "pill bad" : "pill good"}><Icon of={faults ? TriangleAlert : ShieldCheck} />{faults}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!all && list.length > FIRST && <button className="go quiet more" onClick={showAll}>{t("Show {n} more", { n: list.length - FIRST })}</button>}
          </>
        )}
        {found && all && found.total > found.list.length && <p className="small">{t("These are the newest {n} of {all}.", { n: found.list.length, all: found.total })}</p>}
        {found && <div className="after">
          <p className="small">{t("A carrier can send parcels to themselves, or start again with an empty record. The money is harder to fake.")}</p>
          <a className="go" href="#/carriers/new"><Icon of={Truck} />{t("Become a courier")}</a>
        </div>}
      </div>
    </>
  );
}

/** Somebody without the money for a bond starts as a courier. */
function Start({ chain, pick }: Pick & { chain: Chain }) {
  const { t } = useWords();
  const choice = useWays();
  const [name, setName] = useState(loadName);
  const { net } = chain;
  const go = async () => {
    const own = await ownFor("courier", choice!.way, () => newOwn(net, choice!.way, "courier"));
    const self = selfOf(net, own)!;
    const at: Address = poolOf(net.pools, self.address, RENT);
    if (!(await chain.account(at)).bond) await settle(chain, await stake(net, self, RENT, OWN_PART));
    keepKey("courier", { ...own, rent: RENT });
    location.hash = `#/carriers/${at}${name.trim() ? `/${encodeURIComponent(name.trim())}` : ""}`;
  };
  return (
    <>
      <Top pick={pick} back>
        <h1>{t("Carry parcels without the money for a bond")}</h1>
        <p className="lead">{t("Each parcel needs ₹20,000 behind it. You put in {own}, and people who trust you can add up to ten times as much. You pay them {rent}% a year for it.", { own: showRupees(OWN_PART), rent: RENT / 100 })}</p>
      </Top>
      <div className="wrap overlap"><div className="label narrow fields">
        <label>
          {t("Your name, if you want them to see it")}
          <input value={name} maxLength={24} autoComplete="given-name" onChange={(e) => { setName(e.target.value); saveName(e.target.value); }} />
        </label>
        {choice && <Ways choice={choice} />}
        <Act disabled={!choice} run={go}>{t("Put in {money}", { money: showRupees(OWN_PART) })}</Act>
        <p className="small">{t("This is play money on a test network.")}</p>
      </div></div>
    </>
  );
}
