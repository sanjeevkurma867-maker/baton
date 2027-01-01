import { CloudOff } from "lucide-react";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Chain } from "../../shared/chain.ts";
import type { Net } from "../../shared/protocol.ts";
import { getNet } from "./api.ts";
import { Foot, LostLine, TopBar } from "./Frame.tsx";
import { Front } from "./Front.tsx";
import { LiveChain } from "./live.tsx";
import { BatonArt } from "./marks.tsx";
import { arrive, settle } from "./places.ts";
import { Play } from "./Play.tsx";
import { Notice, Safety } from "./ui.tsx";
import { Language, loadLang, saveLang, usePageLang, useWords } from "./useWords.tsx";
import { tell, type Lang, type Sentence } from "./words.ts";

// The home page comes first, and every other page when somebody opens it.
const Carriers = lazy(() => import("./carriers/Carriers.tsx").then((m) => ({ default: m.Carriers })));
const CasePage = lazy(() => import("./Case.tsx").then((m) => ({ default: m.CasePage })));
const How = lazy(() => import("./How.tsx").then((m) => ({ default: m.How })));
const Phones = lazy(() => import("./phones/Phones.tsx").then((m) => ({ default: m.Phones })));
const TableTop = lazy(() => import("./phones/Phones.tsx").then((m) => ({ default: m.TableTop })));
const LabelSheet = lazy(() => import("./seal/Label.tsx").then((m) => ({ default: m.LabelSheet })));
const Warehouse = lazy(() => import("./warehouse/Warehouse.tsx").then((m) => ({ default: m.Warehouse })));
const SealPage = lazy(() => import("./seal/SealPage.tsx").then((m) => ({ default: m.SealPage })));

const readRoute = () => location.hash.replace(/^#\/?/, "").split("/");
const TITLES: Record<string, Sentence> = {
  phones: "Use real phones", p: "Your phone", carriers: "Carriers", back: "Stand behind a carrier", seal: "The seal", label: "Print the seal", warehouse: "Warehouse", how: "How it works", case: "A case",
};
/** People use these on their own phone, so they speak its language. The other pages explain Baton in English. */
const SPOKEN = ["p", "back", "carriers", "case"];

export function App() {
  const [route, setRoute] = useState(readRoute);
  const [net, setNet] = useState<Net | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [own, setOwn] = useState(loadLang);
  const [back, setBack] = useState(false);
  const page = Object.hasOwn(TITLES, route[0]) || route[0] === "play" ? route[0] : "";
  const lang: Lang = SPOKEN.includes(page) ? own : "en";
  const pick = (l: Lang) => {
    saveLang(l);
    setOwn(l);
  };
  usePageLang(lang);

  // It listens as soon as the links are there. Otherwise a quick press would change the address and nothing else.
  useLayoutEffect(() => {
    let last = readRoute()[0];
    const on = () => {
      const next = readRoute();
      const returned = arrive();
      setBack(last === "play" && !next[0] && !returned);
      last = next[0];
      setRoute(next);
      // Whoever uses the keyboard, or listens, goes on at the new page and not in the menu.
      document.querySelector("main")!.focus({ preventScroll: true });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useLayoutEffect(settle, [route]);
  useEffect(() => { document.title = TITLES[page] ? `${tell(lang, TITLES[page])} · Baton` : "Baton: who swapped the phone?"; }, [page, lang]);

  useEffect(() => {
    let timer = 0;
    getNet().then((n) => {
      // Whoever presses "Try again" twice gets two answers. Only the first one counts, because a story that is
      // running already would lose its chain with the second one.
      setNet((first) => first ?? n);
      setFailed(null);
    }, (e: Error) => {
      setFailed(e.message);
      // A server that just woke up needs a moment. Nobody has to press a button for that.
      timer = setTimeout(() => setTries((n) => n + 1), Math.min(12_000, 1_500 * 2 ** tries)) as unknown as number;
    });
    return () => clearTimeout(timer);
  }, [tries]);

  const chain = useMemo(() => (net ? new Chain(net, location.origin) : null), [net]);
  // A phone in the middle of a handover needs the whole screen.
  const bare = page === "p" || page === "back";
  const again = () => setTries((n) => n + 1);
  // Whoever only wants to read does not wait for this. The rest of the pages show it until the chain is there.
  const wait = failed ? <Unreachable why={failed} again={again} /> : <Waiting say="Connecting to the blockchain" />;

  return (
    <Language value={lang}><LiveChain chain={chain}>
      {!bare && <TopBar page={page} net={net} />}
      <main tabIndex={-1}>
        <Safety page={route.join("/")}>
          <Suspense fallback={<Waiting />}>
            {page === "seal" ? <SealPage /> : page === "label" ? <LabelSheet /> : page === "how" ? <How net={net} /> : page === "warehouse" ? <Warehouse chain={chain} /> : !page ? (
              <Front net={net} back={back} />
            ) : page === "phones" ? (
              <TableTop chain={chain} wait={wait} />
            ) : !chain ? wait : page === "case" ? (
              <CasePage key={route[1]} chain={chain} id={route[1]} block={Number(route[2]) || chain.net.deployBlock} />
            ) : page === "p" ? (
              <Phones chain={chain} route={route} pick={pick} />
            ) : page === "play" ? (
              <Play chain={chain} id={route[1]} />
            ) : (
              <Carriers chain={chain} route={route} pick={pick} />
            )}
          </Suspense>
        </Safety>
      </main>
      {!bare && page !== "label" && <Foot net={net} />}
      {!bare && <LostLine away={failed && !net ? again : undefined} />}
    </LiveChain></Language>
  );
}

function Waiting({ say }: { say?: Sentence }) {
  const { t } = useWords();
  return <div className="waiting" role="status"><BatonArt />{say && t(say)}</div>;
}

function Unreachable({ why, again }: { why: string; again: () => void }) {
  const { t, known } = useWords();
  return (
    <Notice of={CloudOff} away title={t("Baton is not reachable")}>
      <p>{known(why)}</p>
      <p className="small" role="status">{t("It tries again by itself. Your receipts are safe on your own phone.")}</p>
      <button className="go" onClick={again}>{t("Try again")}</button>
    </Notice>
  );
}
