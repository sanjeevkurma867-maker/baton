// Everyone who puts money behind their word, straight from the contract.
import { useEffect, useRef, useState } from "react";
import { isAddress, type Address } from "viem";
import { explain, type Chain } from "../../../shared/chain.ts";
import { poolOf } from "../../../shared/passkey.ts";
import { showRupees } from "../../../shared/protocol.ts";
import { OWN_PART, RENT, stake } from "../backing.ts";
import { keepKey, loadLang, loadName, nameOf, ownFor, saveLang, saveName } from "../phones/device.ts";
import { Act } from "../phones/parts.tsx";
import { Bar } from "../phones/Phone.tsx";
import { newOwn, selfOf, useWays, Ways } from "../phones/ways.tsx";
import { Language, Tongues, usePageLang, useWords } from "../useWords.tsx";
import type { Lang } from "../words.ts";
import { CarrierPage } from "./Carrier.tsx";
import { settle, short } from "./use.ts";

/** `#/carriers`, `#/carriers/new`, `#/carriers/<address>`, and `#/back/<address>/<name>` for an invitation. */
export function Carriers({ chain, route: [page, at, name] }: { chain: Chain; route: string[] }) {
  const [lang, setLang] = useState(loadLang);
  const pick = (l: Lang) => {
    saveLang(l);
    setLang(l);
  };
  return (
    <Language value={lang}>
      {page === "back" ? <Invited chain={chain} at={at ?? ""} name={name} pick={pick} /> : (
        <Page pick={pick}>{at === "new" ? <Start chain={chain} /> : at ? <One key={at} chain={chain} at={at} name={name} /> : <List chain={chain} />}</Page>
      )}
    </Language>
  );
}

function Page({ pick, children }: { pick: (l: Lang) => void; children: React.ReactNode }) {
  const { lang } = useWords();
  usePageLang(lang);
  return <section className="wrap carriers"><div className="bar"><Tongues pick={pick} /></div>{children}</section>;
}

function One({ chain, at, name }: { chain: Chain; at: string; name?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const { t } = useWords();
  return (
    <>
      <a className="back" href="#/carriers">{t("All carriers")}</a>
      <CarrierPage chain={chain} at={at} given={name} asked={false} card={card} />
    </>
  );
}

/** What somebody sees who scanned a carrier's code. It fills a phone. */
function Invited({ chain, at, name, pick }: { chain: Chain; at: string; name?: string; pick: (l: Lang) => void }) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <section className="handset">
      <Bar pick={pick} card={card} reading={at} />
      <CarrierPage key={at} chain={chain} at={at} given={name} asked card={card} />
    </section>
  );
}

function List({ chain }: { chain: Chain }) {
  const { t, known } = useWords();
  const [found, setFound] = useState<Awaited<ReturnType<Chain["parties"]>> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    let live = true;
    const read = () => {
      if (!document.hidden) chain.parties().then((p) => { if (live) { setFound(p); setFailed(null); } }, (e) => live && setFailed(explain(e)));
    };
    read();
    const timer = setInterval(read, 5_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [chain]);
  const address = typed.trim();
  return (
    <>
      <div className="title">
        <h1>{t("Would you give them your parcel?")}</h1>
        <p className="lead">{t("The contract keeps a record of everyone who puts money behind their word. Nobody can delete a bad one, and no company can hide it from you.")}</p>
      </div>
      <form className="lookup" onSubmit={(e) => { e.preventDefault(); if (isAddress(address)) location.hash = `#/carriers/${address}`; }}>
        <label>{t("Look up an address")}<input value={typed} spellCheck={false} placeholder="0x…" onChange={(e) => setTyped(e.target.value)} /></label>
        <button className="go" disabled={!isAddress(address)}>{t("Look it up")}</button>
        <a className="go quiet" href="#/carriers/new">{t("Become a courier")}</a>
      </form>
      {failed && <p className="oops">{known(failed)}</p>}
      {!found ? !failed && <p>{t("Reading the record from {name}", { name: chain.net.name })}</p> : !found.total ? (
        <p>{t("Nobody has put up a bond yet.")}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr>
              <th scope="col">{t("Carrier or seller")}</th><th scope="col">{t("Money behind them")}</th><th scope="col">{t("Covering parcels right now")}</th>
              <th scope="col">{t("Parcels that arrived")}</th><th scope="col">{t("Times found responsible")}</th>
            </tr></thead>
            <tbody>
              {found.list.map(({ who, account: { bond, locked, carried, faults } }) => (
                <tr key={who}>
                  <th scope="row"><a href={`#/carriers/${who}`}>{nameOf(who) ?? short(who)}</a></th>
                  <td>{showRupees(bond)}</td><td>{showRupees(locked)}</td><td>{carried}</td><td className={faults ? "gap" : undefined}>{faults}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {found && found.total > found.list.length && <p className="small">{t("These are the newest {n} of {all}.", { n: found.list.length, all: found.total })}</p>}
      <p className="small">{t("A carrier can send parcels to themselves, or start again with an empty record. The money is harder to fake.")}</p>
    </>
  );
}

/** Somebody without the money for a bond starts as a courier. */
function Start({ chain }: { chain: Chain }) {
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
      <a className="back" href="#/carriers">{t("All carriers")}</a>
      <div className="title">
        <h1>{t("Carry parcels without the money for a bond")}</h1>
        <p className="lead">{t("Each parcel needs ₹20,000 behind it. You put in {own}, and people who trust you can add up to ten times as much. You pay them {rent}% a year for it.", { own: showRupees(OWN_PART), rent: RENT / 100 })}</p>
      </div>
      <div className="label narrow">
        <label>
          {t("Your name, if you want them to see it")}
          <input value={name} maxLength={24} autoComplete="given-name" onChange={(e) => { setName(e.target.value); saveName(e.target.value); }} />
        </label>
        {choice && <Ways choice={choice} />}
        <Act disabled={!choice} run={go}>{t("Put in {money}", { money: showRupees(OWN_PART) })}</Act>
        <p className="small">{t("This is play money on a test network.")}</p>
      </div>
    </>
  );
}
