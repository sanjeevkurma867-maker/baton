// Small parts that many pages use.
import { Check, CircleAlert, Copy, ExternalLink, type LucideIcon } from "lucide-react";
import { Component, useEffect, useRef, useState, type ContextType, type CSSProperties, type ReactNode } from "react";
import type { Net } from "../../shared/protocol.ts";
import { Language, useWords } from "./useWords.tsx";
import { tell, type Sentence } from "./words.ts";

export const Icon = ({ of: Of, size = 20 }: { of: LucideIcon; size?: number }) => <Of className="icon" size={size} aria-hidden="true" />;

/** The first and the last few letters, because nobody reads the ones between. */
export const brief = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** The name of the network in the middle of a sentence. */
export const named = (net: Net) => (net.name === "Local test chain" ? "the local test chain" : net.name);

/** An address, a button that copies it, and the way to the explorer. */
export function AddressTag({ at, explorer, full = false, what }: { at: string; explorer?: string | null; full?: boolean; what?: string }) {
  const { t } = useWords();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1_600);
    return () => clearTimeout(timer);
  }, [copied]);
  const about = (s: Sentence) => (what ? `${what}: ${t(s)}` : t(s));
  const copy = () => navigator.clipboard?.writeText(at).then(() => setCopied(true), () => {});
  return (
    <span className="address">
      <code title={at}>{full ? at : brief(at)}</code>
      {"clipboard" in navigator && (
        <button type="button" onClick={copy} aria-label={about(copied ? "Copied" : "Copy this")} title={t(copied ? "Copied" : "Copy this")}>
          <Icon of={copied ? Check : Copy} />
        </button>
      )}
      {explorer && <a href={`${explorer}/address/${at}`} target="_blank" rel="noreferrer" aria-label={about("See it on the explorer")} title={t("See it on the explorer")}><Icon of={ExternalLink} /></a>}
    </span>
  );
}

/** True from the moment this comes near the screen. Until then a slow phone has less to load. */
export function useNear<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) setNear(true); }, { rootMargin: "600px" });
    eye.observe(ref.current!);
    return () => eye.disconnect();
  }, []);
  return [ref, near] as const;
}

/** Grey bars where words will be in a moment. */
export const Bones = ({ of = 4, wide }: { of?: number; wide?: number }) => (
  <div className="bones" aria-hidden="true">
    {Array.from({ length: of }, (_, k) => <div key={k} className="bone" style={{ width: `${wide ?? [92, 68, 80, 54, 74][k % 5]}%` } as CSSProperties} />)}
  </div>
);

/** A picture from the studio. Small screens get the small one. */
export const Art = ({ of, alt = "", className, half = true, eager = false, sizes = "(max-width: 760px) 90vw, 50vw" }: {
  of: keyof typeof SIZES; alt?: string; className?: string; half?: boolean; eager?: boolean; sizes?: string;
}) => {
  const [w, h] = SIZES[of];
  return (
    <img
      className={className} src={`/art/${of}.webp`} width={w} height={h} alt={alt} decoding="async" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined}
      srcSet={half ? `/art/${of}-half.webp ${w / 2}w, /art/${of}.webp ${w}w` : undefined} sizes={half ? sizes : undefined}
    />
  );
};
const SIZES = { opened: [1840, 1510], sealed: [1700, 1700], close: [1700, 1200], kit: [1600, 1200], aim: [720, 720], belt: [1840, 1240] } as const;

/** What stands where a page cannot be shown: what happened, what is being done about it, and a way on. */
export const Notice = ({ of = CircleAlert, title, calm = false, sub = false, away = false, alert = false, children }: {
  of?: LucideIcon; title: string;
  /** Nothing went wrong, it is only over. */
  calm?: boolean;
  /** There is a title above it already. */
  sub?: boolean;
  /** It says that Baton cannot be reached, so nothing else on the page has to. */
  away?: boolean; alert?: boolean; children?: ReactNode;
}) => (
  <section className={away ? "notice away" : "notice"} role={alert ? "alert" : undefined}>
    <span className={calm ? "sad calm" : "sad"}><Icon of={of} size={28} /></span>
    {sub ? <h2>{title}</h2> : <h1>{title}</h1>}
    {children}
  </section>
);

/** If a page breaks, people see a way on and not a white screen. */
export class Safety extends Component<{ children: ReactNode; page: string }, { broke: Error | null }> {
  state = { broke: null as Error | null };
  static getDerivedStateFromError = (broke: Error) => ({ broke });
  static contextType = Language;
  declare context: ContextType<typeof Language>;
  componentDidUpdate(before: { page: string }) {
    if (before.page !== this.props.page && this.state.broke) this.setState({ broke: null });
  }
  render() {
    const { broke } = this.state;
    if (!broke) return this.props.children;
    const t = (s: Sentence) => tell(this.context, s);
    return (
      <Notice alert title={t("Something on this page broke")}>
        <p>{t("Your parcel and your money are fine. The blockchain keeps the record, and not this page.")}</p>
        <p className="small">{broke.message}</p>
        <div className="row">
          <button className="go" onClick={() => location.reload()}>{t("Load the page again")}</button>
          <a className="go quiet" href="#/">{t("Go to the start")}</a>
        </div>
      </Notice>
    );
  }
}
