// What stands around every page: the bar on top with the state of the network, and the end of the page.
import { CircleCheck, CodeXml, Menu, Play, WifiOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Net } from "../../shared/protocol.ts";
import { CODE, VIDEO } from "./links.ts";
import { useLive, type Live } from "./live.tsx";
import { BatonArt } from "./marks.tsx";
import { AddressTag, Icon, named } from "./ui.tsx";
import { useWords } from "./useWords.tsx";
import type { Sentence } from "./words.ts";

const PAGES: [Sentence, string, string[]][] = [
  ["Play", "#/", ["", "play"]], ["Use real phones", "#/phones", ["phones"]], ["Warehouse", "#/warehouse", ["warehouse"]], ["Carriers", "#/carriers", ["carriers"]],
  ["The seal", "#/seal", ["seal", "label"]], ["How it works", "#/how", ["how"]],
];
const count = (n: number) => n.toLocaleString("en-IN");

export function TopBar({ page, net }: { page: string; net: Net | null }) {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [page]);
  // Behind an open menu the page should stay where it is.
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    const shut = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", shut);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", shut);
    };
  }, [open]);
  return (
    <header className={open ? "top open" : "top"}>
      <button className="skip" onClick={() => document.querySelector("main")!.focus()}>{t("Skip the menu")}</button>
      <div>
        <a className="brand" href="#/" onClick={() => setOpen(false)}><BatonArt />Baton</a>
        <nav aria-label={t("Pages")}>
          {PAGES.map(([name, to, all]) => <a key={to} href={to} aria-current={all.includes(page) ? "page" : undefined} onClick={() => setOpen(false)}>{t(name)}</a>)}
        </nav>
        {net && <Network net={net} />}
        <button className="burger" aria-expanded={open} aria-label={t(open ? "Close the menu" : "Open the menu")} onClick={() => setOpen(!open)}><Icon of={open ? X : Menu} size={26} /></button>
      </div>
    </header>
  );
}

const SAYS: Record<Live["state"], Sentence> = {
  asking: "Asking the network", live: "The network answers", slow: "The network is slow", lost: "The network does not answer",
};

/** The newest block, seen by this browser itself, and where the contract is. */
function Network({ net }: { net: Net }) {
  const { t, known } = useWords();
  const { state, block } = useLive();
  const name = known(net.name);
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { if (box.current?.open && !box.current.contains(e.target as Node)) box.current.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && box.current) box.current.open = false; };
    document.addEventListener("pointerdown", shut);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", shut);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <details className="net" ref={box}>
      <summary aria-label={`${name}. ${t(SAYS[state])}`}>
        <i className={`light ${state}`} /><span className="name">{name}</span>{block !== null && <b>{count(block)}</b>}
      </summary>
      <div>
        <p className="now">{t(SAYS[state])}</p>
        <dl>
          <div><dt>{t("Network")}</dt><dd>{name}</dd></div>
          <div><dt>{t("Newest block")}</dt><dd>{block === null ? "…" : count(block)}</dd></div>
          <div><dt>{t("The contract")}</dt><dd><AddressTag at={net.baton} explorer={net.explorer} what={t("The contract")} /></dd></div>
        </dl>
        <p className="small">{t("This browser asks the blockchain itself. All money here is play money.")}</p>
      </div>
    </details>
  );
}

/** Says when the network is gone, keeps trying, and says when it is back. `away` asks for Baton itself once more. */
export function LostLine({ away }: { away?: () => void }) {
  const { t } = useWords();
  const { state, heard, again } = useLive();
  const [was, setWas] = useState(false);
  const [fine, setFine] = useState(false);
  useEffect(() => {
    if (state === "lost" || away) setWas(true);
    if (state !== "live" || !was) return;
    setWas(false);
    setFine(true);
  }, [state, was, away]);
  useEffect(() => {
    if (!fine) return;
    const timer = setTimeout(() => setFine(false), 2_600);
    return () => clearTimeout(timer);
  }, [fine]);
  if (state === "lost" || away) {
    return (
      <div className="lostline" role="status">
        <Icon of={WifiOff} />
        <span>{t(away ? "Baton is not reachable" : heard ? "The connection is gone. What you see is the last we heard." : "The blockchain does not answer yet.")}</span>
        <button onClick={away ?? again}>{t("Try now")}</button>
      </div>
    );
  }
  return fine ? <div className="lostline fine" role="status"><Icon of={CircleCheck} /><span>{t("Connected again")}</span></div> : null;
}

export function Foot({ net }: { net: Net | null }) {
  const { t } = useWords();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="cols">
          <div>
            <a className="brand" href="#/"><BatonArt />Baton</a>
            <p>{t("You are responsible for a parcel until the next person signs for it. A contract that belongs to nobody holds the money and decides who pays.")}</p>
            <ul className="out">
              <li><a href={VIDEO} target="_blank" rel="noreferrer"><Icon of={Play} />{t("Watch the video")}</a></li>
              <li><a href={CODE} target="_blank" rel="noreferrer"><Icon of={CodeXml} />{t("Read the code")}</a></li>
            </ul>
          </div>
          <div>
            <h2>{t("Pages")}</h2>
            <ul>{PAGES.map(([name, to]) => <li key={to}><a href={to}>{t(name)}</a></li>)}</ul>
          </div>
          {net && (
            <div>
              <h2>{t("Contracts on {name}", { name: named(net) })}</h2>
              <dl>
                {([["Baton", net.baton], [t("Pools"), net.pools], [t("Passkeys"), net.passkeys], [t("Test rupee"), net.token]] as const).map(([name, at]) => (
                  <div key={name}><dt>{name}</dt><dd><AddressTag at={at} explorer={net.explorer} what={name} /></dd></div>
                ))}
              </dl>
            </div>
          )}
        </div>
        <div className="last">
          <span>{t("Play money on a test network. Nothing here can be bought or sold.")}</span>
          <span>{t("The pictures of the box, the seal and the places are drawn by a computer.")}</span>
        </div>
      </div>
    </footer>
  );
}
