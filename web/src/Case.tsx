import { ArrowRight, CircleAlert, CircleCheckBig, ExternalLink, FileImage, Hourglass } from "lucide-react";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { explain, lineOf, type Chain } from "../../shared/chain.ts";
import { loadPhoto } from "./phones/device.ts";
import { AddressTag, Bones, Icon } from "./ui.tsx";
import { useWords } from "./useWords.tsx";
import { readCase, type Loaded } from "./verdict.ts";
import type { Sentence } from "./words.ts";

/** Everything the blockchain knows about one order. */
export function CasePage({ chain, id, block }: { chain: Chain; id?: string; block: number }) {
  const { t, line, known } = useWords();
  const [data, setData] = useState<Loaded | null>(null);
  /** Why it could not be read, and whether that was only the line. */
  const [failed, setFailed] = useState<{ why: string; line: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  const real = /^0x[0-9a-f]{64}$/.test(id ?? "");

  // It reads the case again until the order is finished, so a new receipt or a lost connection needs no reload.
  useEffect(() => {
    if (!real) return setFailed({ why: "That is not an order number." satisfies Sentence, line: false });
    let [live, timer] = [true, 0];
    const read = async () => {
      if (!document.hidden) {
        try {
          const now = await readCase(chain, id as Hex, block);
          if (!live) return;
          setFailed(null);
          setData(now);
          if (now.state === "Closed") return;
        } catch (e) {
          if (!live) return;
          setFailed({ why: explain(e), line: !!lineOf(e) });
        }
      }
      timer = setTimeout(read, 6_000) as unknown as number;
    };
    void read();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [chain, id, real, block, tries]);

  const { explorer, name } = chain.net;
  if (failed && !data) {
    return (
      <section className="notice">
        <span className="sad"><Icon of={CircleAlert} size={28} /></span>
        <h1>{t("We could not read that case")}</h1>
        <p>{known(failed.why)}</p>
        {failed.line && <p className="small" role="status">{t("This page tries again by itself.")}</p>}
        <div className="row">
          {failed.line && <button className="go" onClick={() => { setFailed(null); setTries(tries + 1); }}>{t("Try again")}</button>}
          <a className={failed.line ? "go quiet" : "go"} href="#/">{t("Play a story")}</a>
        </div>
      </section>
    );
  }
  const open = data?.state !== "Closed";
  return (
    <section className="case" aria-busy={!data}>
      <div className="banner field glow">
        <div className="wrap">
          <div className="text">
            {data ? (
              <>
                <p className={open ? "pill" : "pill done"}><Icon of={open ? Hourglass : CircleCheckBig} />{t(data.status)}</p>
                <h1>{line(data.verdict)}</h1>
                <p className="lead">{line(data.detail)}</p>
              </>
            ) : <h1 className="reading">{t("Reading the case from {name}", { name })}</h1>}
            {id && <AddressTag at={id} full />}
          </div>
        </div>
      </div>
      <div className="wrap overlap record-grid">
        <div className="label">
          <h2>{t("What the contract recorded")}</h2>
          {!data ? <Bones of={8} /> : (
            <ol className="history">
              {data.rows.map((r) => (
                <li key={r.n} className={r.strong ? "strong" : undefined}>
                  <time>{r.time}</time>
                  <p>{r.text.map(line).join(" ")}</p>
                  {explorer
                    ? <a href={`${explorer}/tx/${r.hash}`} target="_blank" rel="noreferrer">{t("See the transaction")}<Icon of={ExternalLink} size={15} /></a>
                    : <code>{r.hash.slice(0, 18)}…</code>}
                  {r.evidence && <Evidence hash={r.evidence} />}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="seen">
          <h2>{t("Everything public about this order")}</h2>
          {!data ? <Bones of={8} /> : (
            <dl>
              {data.facts.map(([k, v, who]) => {
                const said = typeof v === "string" ? known(v) : line(v);
                return <div key={k}><dt>{t(k)}</dt><dd>{who ? <a href={`#/carriers/${who}`}>{said}<Icon of={ArrowRight} size={15} /></a> : said}</dd></div>;
              })}
            </dl>
          )}
          <p className="small">
            {t("Your browser read this page from {name} itself. There are no names, home addresses, product details or photos here, because none were ever put on the chain.", { name })}
          </p>
        </div>
      </div>
    </section>
  );
}

/** The chain only holds a hash. Whoever kept the photo can prove it is the same one. */
function Evidence({ hash }: { hash: Hex }) {
  const { t } = useWords();
  const [photo] = useState(() => loadPhoto(hash));
  const start = `${hash.slice(0, 10)}…`;
  return photo ? (
    <figure className="evidence">
      <img className="shot" src={photo} alt={t("The photo you took")} />
      <figcaption>{t("This device kept the photo. Its hash is the one on the chain, {hash}", { hash: start })}</figcaption>
    </figure>
  ) : <p className="small proof"><Icon of={FileImage} size={17} />{t("Hash of a photo or note: {hash}", { hash: start })}</p>;
}
