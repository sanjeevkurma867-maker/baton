import { ArrowRight, CircleAlert, CircleCheckBig, ExternalLink, FileImage, Hourglass } from "lucide-react";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import type { Chain } from "../../shared/chain.ts";
import "./look/case.css";
import { loadPhoto } from "./phones/device.ts";
import { AddressTag, Bones, Icon } from "./ui.tsx";
import { useWords } from "./useWords.tsx";
import { readCase, type Loaded } from "./verdict.ts";
import type { Sentence } from "./words.ts";

/** Everything the blockchain knows about one order. */
export function CasePage({ chain, id, block }: { chain: Chain; id?: string; block: number }) {
  const { t, line, known } = useWords();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !/^0x[0-9a-f]{64}$/.test(id)) return setFailed("That is not an order number." satisfies Sentence);
    let live = true;
    readCase(chain, id as Hex, block).then((d) => live && setData(d), (e: Error) => live && setFailed(e.message));
    return () => { live = false; };
  }, [chain, id, block]);

  const { explorer, name } = chain.net;
  if (failed) {
    return (
      <section className="notice">
        <span className="sad"><Icon of={CircleAlert} size={28} /></span>
        <h1>{t("We could not read that case")}</h1>
        <p>{known(failed)}</p>
        <a className="go" href="#/">{t("Play a story")}</a>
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
