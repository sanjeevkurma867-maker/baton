// What lies over the pictures: the spoken words, the pointer, the name of the part, and short notes.
import { Clock3 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { BAR, place, type Pane } from "./paint.ts";
import type { Script } from "./parts.tsx";
import { rows, TITLES, type Said, type Story } from "./story.ts";
import { clamp, land, LEAD, mix, pop, soft, TAIL, there } from "./time.ts";

export type Spot = { x: number; y: number; scale?: number; turn?: number; show?: number; className?: string; style?: CSSProperties; children?: ReactNode };
/** Puts something into the picture, with its middle at this place. */
export const At = ({ x, y, scale = 1, turn = 0, show = 1, className = "", style, children }: Spot) => (show <= 0.002 ? null : (
  <div className={`at ${className}`} style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`, opacity: show < 0.998 ? show : undefined, ...style }}>{children}</div>
));
export const BatonMark = ({ width }: { width: number }) => (
  <svg viewBox="0 0 120 34" width={width} style={{ overflow: "visible", display: "block" }}><rect width="120" height="34" rx="17" fill="#f6c217" /><path d="M44 0h32v34H44z" fill="#fff" /></svg>
);

/** A word that comes up from below an edge that nobody sees. Once it is there, the edge is gone too. */
export const Rise = ({ k, color, children }: { k: number; color?: string; children: ReactNode }) => (
  <span style={k < 1 ? undefined : { overflow: "visible" }}><i style={{ transform: k < 1 ? `translateY(${(1 - k) * 110}%)` : undefined, color }}>{children}</i></span>
);

const known = new Map<Said, [number, number][]>();

/** The sentence that is spoken. The word of the moment lights up. */
function Captions({ film, script, t }: { film: Story; script: Script; t: number }) {
  const { says } = film.reel, k = says.findLastIndex((s) => s.at - 0.12 <= t), s = says[k];
  if (!s || t > s.at + s.seconds + 0.3 || script.big?.includes(s.line)) return null;
  if (!known.has(s)) known.set(s, rows(s));
  const all = known.get(s)!, now = t - s.at, row = Math.max(0, all.findLastIndex(([a]) => s.words[a].from - 0.12 <= now)), [a, b] = all[row];
  const begin = Math.max(0, s.words[a].from) - 0.12, come = land(now, begin, 0.22), go = row === all.length - 1 ? 1 - soft(now, s.seconds + 0.08, s.seconds + 0.3) : 1;
  return (
    <p className="caption" style={{ opacity: come * go, transform: `translateY(${(1 - come) * 12}px)` }}>
      {s.words.slice(a, b).map((w, n) => {
        const lit = soft(now, w.from - 0.05, w.from + 0.03) * (1 - soft(now, w.to - 0.05, w.to + 0.07)), said = soft(now, w.from - 0.05, w.from + 0.05);
        return <span key={a + n} style={{ color: `rgb(${mix(mix(176, 255, said), 246, lit)} ${mix(mix(203, 255, said), 194, lit)} ${mix(mix(191, 255, said), 23, lit)})` }}>{w.text} </span>;
      })}
    </p>
  );
}

const ARROW = "M3 1.6v19.2l5.1-4.9 3.2 7.4 3.7-1.6-3.2-7.3h7.2z";
function Pointer({ film, t, pane }: { film: Story; t: number; pane: Pane }) {
  const p = film.pointer(t);
  if (!p || p.show <= 0) return null;
  const at = place(pane, p.x, p.y + BAR), wave = clamp(p.since / 0.55), size = 40 * (pane.scale / film.base) ** 0.45;
  return (
    <svg className="whole" style={{ opacity: p.show * clamp(pane.alpha ?? 1) }}>
      {wave < 1 && <>
        <circle cx={at.x} cy={at.y} r={10 + 44 * (1 - (1 - wave) ** 3)} fill="none" stroke="#f6c217" strokeWidth={6 * (1 - wave)} />
        <circle cx={at.x} cy={at.y} r={24 * (1 - wave * 0.4)} fill="#f6c217" opacity={0.45 * (1 - wave)} />
      </>}
      <g transform={`translate(${at.x} ${at.y}) scale(${(size / 24) * (1 - 0.16 * p.down)}) translate(-3 -1.6)`}>
        <path d={ARROW} fill="#04150f" opacity="0.28" transform="translate(1.1 1.7)" stroke="#04150f" strokeWidth="2.4" strokeLinejoin="round" />
        <path d={ARROW} fill="#10211a" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** A finger on one of several screens. */
function Finger({ film, t, panes }: { film: Story; t: number; panes: Pane[] }) {
  return <svg className="whole">{film.acts("tap").map((a, k) => {
    const since = t - a.at, pane = panes[a.k ?? 0];
    if (since < -0.16 || since > 0.75 || !pane) return null;
    const at = place(pane, a.x + 11, a.y + 11), come = land(t, a.at - 0.16, 0.3), wave = clamp((since - 0.24) / 0.5), s = pane.scale;
    return (
      <g key={k} opacity={come * (1 - soft(since, 0.5, 0.75))}>
        <circle cx={at.x} cy={at.y} r={s * (20 + 40 * (1 - (1 - wave) ** 3))} fill="none" stroke="#f6c217" strokeWidth={6 * (1 - wave)} />
        <circle cx={at.x} cy={at.y} r={s * 21 * (1.5 - 0.5 * come)} fill="#f6c217" fillOpacity="0.72" stroke="#0a3a2d" strokeWidth="3" />
      </g>
    );
  })}</svg>;
}

/** Three stripes, as on a baton, that wipe over the picture. `k` goes from 0, still outside, to 1, all the way through. */
const LEAN = 230, STRIPES: [number, number, string][] = [[0, 150, "#f6c217"], [150, 245, "#fff"], [245, 395, "#f6c217"]];
const edgeAt = (k: number) => mix(-LEAN - 420, 1920 + LEAN + 30, k);
function Stripes({ k }: { k: number }) {
  if (k <= 0 || k >= 1) return null;
  const x = edgeAt(k);
  return <svg className="whole">{STRIPES.map(([a, b, c]) => <path key={a} d={`M${x + a + LEAN} 0H${x + b + LEAN + 1}L${x + b - LEAN + 1} 1080H${x + a - LEAN}z`} fill={c} />)}</svg>;
}

/** The number of a part, as an outline. Inside it has the colors of the wall behind it, which hide the lines where the strokes of a digit cross. */
const Outline = ({ n, x }: { n: number; x: number }) => (
  <svg className="whole">
    <radialGradient id="wall" gradientUnits="userSpaceOnUse" cx="537.6" cy="259.2" r="1100" gradientTransform="matrix(1 0 0 0.6909 0 80.1)"><stop stopColor="#135240" /><stop offset="0.7" stopColor="#0a3a2d" /><stop offset="1" stopColor="#07291f" /></radialGradient>
    <text className="number" x={x} y="933">{n}</text>
  </svg>
);

/** The name of a part. It covers the picture first, and then the stripes wipe it away. At the end of a part they bring it back. */
function Chapter({ film, script, t }: { film: Story; script: Script; t: number }) {
  const { part, seconds } = film.reel, opens = part === 1 ? 0 : soft(t, LEAD - 0.5, LEAD + 0.12), closes = script.last ? 0 : soft(t, seconds - TAIL, seconds + 0.02);
  const card = (clip: string, name: boolean) => (
    <div className="chapter" style={{ clipPath: clip }}>
      {name && <>
        <Outline n={part} x={1926 + mix(60, 0, land(t, 0, 0.9)) - t * 14} />
        <div className="name">
          <div style={{ transform: `translateX(${mix(-300, 0, land(t, 0.02, 0.5))}px)`, opacity: soft(t, 0, 0.2) }}><BatonMark width={150} /></div>
          <h1>{TITLES[part].split(" ").map((w, k) => <Rise key={k} k={land(t, 0.04 + k * 0.05, 0.5)}>{w}&nbsp;</Rise>)}</h1>
        </div>
      </>}
    </div>
  );
  const x = (k: number) => edgeAt(k) + 200;
  return <>
    {part > 1 && opens < 1 && card(`polygon(${x(opens) + LEAN}px 0, 2200px 0, 2200px 1080px, ${x(opens) - LEAN}px 1080px)`, true)}
    {closes > 0 && card(`polygon(-500px 0, ${x(closes) + LEAN}px 0, ${x(closes) - LEAN}px 1080px, -500px 1080px)`, false)}
    <Stripes k={opens > 0 && opens < 1 ? opens : closes} />
  </>;
}

/** Which part this is, in the corner, and what else people should know. */
function Corners({ film, script, t }: { film: Story; script: Script; t: number }) {
  const notes = film.acts("note"), k = notes.findLastIndex((n) => n.at <= t), note = script.note?.(t) || (k < 0 ? "" : notes[k].words);
  const show = film.reel.part === 1 ? 0 : soft(t, LEAD, LEAD + 0.5), from = k < 0 ? 0 : notes[k].at;
  const cut = film.acts("cut").findLast((c) => c.at - 0.1 <= t);
  return <>
    <p className="where" style={{ opacity: show * (script.corner?.(t) ?? 1) }}><b>{film.reel.part}</b>{TITLES[film.reel.part]}</p>
    {note && <p className="note" style={{ opacity: Math.max(script.note?.(t) ? 1 : 0, soft(t, Math.max(from, LEAD), Math.max(from, LEAD) + 0.4)) }}>{note}</p>}
    {cut && t < cut.at + 2 && <At className="skip" x={960} y={mix(40, 52, land(t, cut.at - 0.1, 0.4))} show={there(t, cut.at - 0.1, cut.at + 2, 0.3)}>
      <Clock3 size={24} strokeWidth={2.4} style={{ transform: `rotate(${360 * land(t, cut.at - 0.1, 1.2)}deg)` }} />The wait is cut out here
    </At>}
  </>;
}

/** A word that comes down hard. */
function Stamps({ film, script, t }: { film: Story; script: Script; t: number }) {
  return <>{film.acts("stamp").map((s, k) => {
    const since = t - s.at, hit = land(t, s.at - 0.07, 0.16), shake = since > 0.05 ? Math.exp(-(since - 0.05) * 16) * Math.sin(since * 90) * 5 : 0, [x, y] = script.stamp?.[k] ?? [1480, 300];
    return since < -0.07 || since > 1.5 ? null : (
      <At key={k} className="stamp" x={x + shake} y={y} turn={-9} scale={mix(2.3, 1, hit)} show={Math.min(hit * 1.4, 1) * (1 - soft(since, 1.15, 1.5))}>{s.words}</At>
    );
  })}</>;
}

export function Film({ film, script, t, panes }: { film: Story; script: Script; t: number; panes: Pane[] }) {
  const { Art } = script;
  return <>
    {Art && <Art t={t} />}
    {film.reel.tracks.length === 1 && panes[0] && <Pointer film={film} t={t} pane={panes[0]} />}
    {film.reel.tracks.length > 1 && <Finger film={film} t={t} panes={panes} />}
    <Stamps film={film} script={script} t={t} />
    <Corners film={film} script={script} t={t} />
    <Captions film={film} script={script} t={t} />
    <Chapter film={film} script={script} t={t} />
    {film.reel.part === 1 && t < 0.7 && <div className="black" style={{ opacity: 1 - pop(t, 0, 0.7) }} />}
  </>;
}
