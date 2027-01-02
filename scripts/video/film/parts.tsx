// What the film shows in each part, apart from the site itself: the 3D shots, and the drawings that explain them.
// Everything hangs on the words. If a sentence is spoken faster, its drawing is faster too.
import { Banknote, Check, CodeXml, Coins, Equal, Gavel, Globe, KeyRound, Link2, LockKeyhole, Scale, ScrollText, ShieldCheck, Smartphone, Store, Wallet, X, type LucideIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import type { Line } from "../lines.ts";
import { At, BatonMark, Rise } from "./Film.tsx";
import { EDGE, place, type Pane, type Ring, type Shot } from "./paint.ts";
import { FLIGHT, flights, type Story } from "./story.ts";
import { chance, clamp, glide, land, LEAD, mix, pop, RATE, soft, there } from "./time.ts";

export type Script = {
  last?: boolean;
  /** Sentences that stand in the picture in big letters. They need no small ones below. */
  big?: Line[];
  shots?: (t: number) => Shot[];
  /** How much of the site is there: 0 away, 1 there. */
  site?: (t: number) => number;
  panes?: (t: number) => Pane[];
  Art?: (p: { t: number }) => ReactNode;
  note?: (t: number) => string;
  corner?: (t: number) => number;
  /** How dark the picture gets at the top and at the bottom, where the words are. */
  edges?: (t: number) => number;
  stamp?: [x: number, y: number][];
};

/** One picture of a 3D shot, and after its end the last one. */
const shot = (film: Story, name: string, seconds: number, how: Partial<Shot> = {}): Shot =>
  ({ file: `/moves/${name}/${String(clamp(Math.round(seconds * RATE), 0, film.facts.frames[name] - 1)).padStart(4, "0")}.jpg`, ...how });
const DRAWN = "3D picture, drawn by a computer";

/** Words that come one by one, each when it is spoken. Some are yellow, and with some a new line begins. */
function Big({ film, t, line, from = 0, to, lit = [], rows = [], className = "" }: { film: Story; t: number; line: Line; from?: number; to?: number; lit?: number[]; rows?: number[]; className?: string }) {
  const { at, words } = film.said(line);
  return (
    <h2 className={`big ${className}`}>{words.slice(from, to).map((w, k) => {
      return <Fragment key={k}>{rows.includes(from + k) && <br />}<Rise k={land(t, at + w.from - 0.1, 0.4)} color={lit.includes(from + k) ? "#f6c217" : undefined}>{w.text}</Rise> </Fragment>;
    })}</h2>
  );
}
/** A line that draws itself. */
const Draw = ({ d, k, color = "#fff", wide = 4, dash }: { d: string; k: number; color?: string; wide?: number; dash?: boolean }) => (k <= 0 ? null : (
  <path d={d} pathLength={1} fill="none" stroke={color} strokeWidth={wide} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash ? undefined : "1 2"} strokeDashoffset={dash ? undefined : 1 - clamp(k)} opacity={dash ? clamp(k) : 1} />
));
const Round = ({ of: Of, size = 76, color = "#0a3a2d", ground = "#f6c217" }: { of: LucideIcon; size?: number; color?: string; ground?: string }) => (
  <i className="round" style={{ width: size, height: size, background: ground, color }}><Of size={size * 0.54} strokeWidth={2.1} /></i>
);
const PLACES: [file: string, name: string][] = [["shop", "The seller"], ["warehouse", "The warehouse"], ["van", "The courier"], ["house", "The buyer"]];
const Art = ({ name, width }: { name: string; width: number }) => <img src={`/art/${name}.webp`} width={width} alt="" />;

// ── 1. Who swapped the phone? ──
const problem = (film: Story): Script => {
  const named = ["seller", "warehouse", "courier", "buyer"].map((n) => film.word("1.2", n));
  const [who, places, count, market, lost, baton] = [film.word("1.2", "Who"), named[0] - 0.5, film.word("1.3", "In", 0) - 0.3, film.word("1.4", "Today") - 0.25, film.word("1.5", "So") - 0.15, film.word("1.6", "Baton") - 0.45];
  const [judge, twice] = [film.word("1.5", "it"), film.word("1.5", "judges")];
  return {
    note: (t) => (t < count ? DRAWN : ""),
    shots: (t) => (t > count + 0.5 ? [] : [shot(film, "opening", t, { blur: 15 * soft(t, places - 0.25, places + 0.35), dark: 0.66 * soft(t, places - 0.25, places + 0.35) + 0.42 * there(t, who - 0.2, places + 0.35, 0.3), zoom: 1 + 0.1 * soft(t, places - 0.3, count), alpha: 1 - soft(t, count, count + 0.5) })]),
    Art: ({ t }) => {
      const number = Math.round(425 * soft(t, count + 0.5, film.word("1.3", "425") + 0.12)), four = there(t, places, count + 0.25), tree = soft(t, market, market + 0.3) * (1 - soft(t, lost + 0.1, lost + 0.5)), split = soft(t, twice - 0.15, twice + 0.5);
      return <>
        {t < count + 0.3 && <At x={960} y={mix(480, 205, soft(t, places - 0.1, places + 0.45))} scale={mix(1, 0.62, soft(t, places - 0.1, places + 0.45))} show={1 - soft(t, count - 0.1, count + 0.25)}>
          <Big film={film} t={t} line="1.2" to={3} className="huge" />
        </At>}
        {four > 0 && PLACES.map(([file, name], k) => {
          const x = 285 + k * 450, come = pop(t, named[k] - 0.22), not = pop(t, named[k] + 0.34, 0.32), out = soft(t, count - 0.15 + k * 0.03, count + 0.2 + k * 0.03);
          return <Fragment key={file}>
            <At x={x} y={590 + 70 * (1 - clamp(come)) + 120 * out} scale={0.55 + 0.45 * come} show={clamp(come) * (1 - out)}><Art name={file} width={390} /></At>
            <At x={x} y={806 + 120 * out} show={clamp(come) * (1 - out)} className="label">{name}</At>
            {t > named[k] + 0.3 && <At x={x + 92} y={392 + 120 * out} turn={3} scale={not} show={clamp(not * 2) * (1 - out)} className="bubble">Not me.</At>}
          </Fragment>;
        })}

        {t > count && t < market + 0.4 && <>
          {Array.from({ length: 425 }, (_, n) => {
            const [c, r] = [n % 25, Math.floor(n / 25)], come = n < number ? pop(number, n, 26) : 0, wave = there(t, film.word("1.3", "every") + c * 0.018, film.word("1.3", "every") + c * 0.018 + 0.4, 0.15), out = soft(t, market - 0.1 + chance(n) * 0.15, market + 0.2 + chance(n) * 0.15);
            return come > 0 && out < 1 && <At key={n} x={868 + c * 40.4} y={128 + r * 43.5 - 14 * wave + 60 * out} scale={come * (1 + 0.22 * wave)} show={1 - out}><img src="/art/parcel-closed-half.webp" width={39} alt="" /></At>;
          })}
          <At x={430} y={370} show={soft(t, count + 0.3, count + 0.5) * (1 - soft(t, market - 0.1, market + 0.2))} className="count">{number}</At>
          <At x={430} y={560} show={soft(t, film.word("1.3", "complaints") - 0.1, film.word("1.3", "complaints") + 0.2) * (1 - soft(t, market - 0.1, market + 0.2))} className="under">complaints <em>a day</em>, at one helpline</At>
          <At x={430} y={722} show={soft(t, film.word("1.3", "complaints") + 0.3, film.word("1.3", "complaints") + 0.7) * (1 - soft(t, market - 0.1, market + 0.2))} className="source">79,818 parcels that never came and 75,426 wrong products in 2025.<br />National Consumer Helpline. Source: Lok Sabha, question 4041</At>
        </>}

        {t > market && t < baton + 0.5 && (() => {
          const spots: [x: number, icon: ReactNode, text: string, at: number][] = [
            [400, <Art key="a" name="warehouse" width={190} />, "runs the warehouse", film.word("1.4", "runs")], [960, <Round key="b" of={Banknote} size={104} ground="#dff3e9" color="#0d7a55" />, "holds the money", film.word("1.4", "holds")],
            [1520, <Round key="c" of={ScrollText} size={104} ground="#dff3e9" color="#0d7a55" />, "keeps the records", film.word("1.4", "keeps")],
          ];
          // The marketplace is alone at first, so the camera is close. It goes back when there is more to see.
          const close = 1 - soft(t, spots[0][3] - 0.75, spots[0][3] + 0.15), zoom = 1 + 0.8 * close + 0.02 * (t - market) * close;
          const gone = soft(t, baton, baton + 0.35), fall = soft(t, film.word("1.5", "loses") - 0.1, film.word("1.5", "parcel") + 0.35), shake = there(t, film.word("1.5", "loses") - 0.1, film.word("1.5", "loses") + 0.5, 0.15) * Math.sin(t * 60) * 7, away = soft(t, judge - 0.25, judge + 0.15);
          return <div className="whole" style={{ transformOrigin: "0 0", transform: `translate(${960 - 960 * zoom}px, ${mix(350, 490, close) - 350 * zoom}px) scale(${zoom})` }}>
            <svg className="whole" opacity={tree}>{spots.map(([x, , , at]) => <Draw key={x} d={`M960 470C960 560 ${x} 520 ${x} 606`} k={soft(t, at - 0.2, at + 0.25)} color="#f6c217" wide={6} />)}</svg>
            {spots.map(([x, icon, text, at], k) => {
              const mine = k === 0, hold = mine ? 1 - away : 1 - soft(t, lost, lost + 0.4);
              return <At key={text} x={mine ? mix(x, 960, soft(t, lost, lost + 0.5)) + shake : x} y={mine ? mix(736, 690, soft(t, lost, lost + 0.5)) : 736} scale={(0.6 + 0.4 * pop(t, at - 0.05)) * (mine ? mix(1, 1.15, soft(t, lost, lost + 0.5)) : 1)} show={clamp(pop(t, at - 0.05) * 1.5) * hold} className="card small">{icon}<b>{mine && t > lost + 0.2 ? "its own warehouse" : text}</b></At>;
            })}
            {fall > 0 && away < 1 && <At x={960 + 250 * fall} y={700 + 210 * fall * fall - 120 * Math.sin(fall * 3.14)} turn={75 * fall} show={(1 - away) * (1 - soft(fall, 0.9, 1) * 0.4)}><Art name="parcel-closed" width={150} /></At>}
            {fall > 0.3 && <At x={1290} y={690} turn={-6} scale={pop(t, film.word("1.5", "parcel") - 0.1, 0.3)} show={1 - away} className="tag red">Lost</At>}
            {[-1, 1].map((side) => (side === 1 && split <= 0 ? null : (
              <At key={side} x={960 + side * 370 * split} y={mix(350, 470, soft(t, judge - 0.2, judge + 0.3)) - 60 * (1 - soft(t, market, market + 0.4))} scale={mix(0.9, 1, land(t, market, 0.5)) * mix(1, 1.12, split)} show={soft(t, market, market + 0.25) * (1 - gone)} className="card">
                <Round of={Store} size={104} /><b>The marketplace</b>
                <span style={{ opacity: soft(t, film.word("1.4", "decides") - 0.1, film.word("1.4", "decides") + 0.2) * (1 - soft(t, judge - 0.3, judge)) }}><Gavel size={30} /> decides who is right</span>
              </At>
            )))}
            {split > 0.4 && <>
              <At x={590} y={708} turn={-3} scale={pop(t, twice + 0.1, 0.35)} show={1 - gone} className="tag">The judge</At>
              <At x={1330} y={708} turn={3} scale={pop(t, film.word("1.5", "itself") - 0.05, 0.35)} show={1 - gone} className="tag red">The accused</At>
              <At x={960} y={470} scale={pop(t, film.word("1.5", "itself"), 0.35)} show={1 - gone}><Equal size={110} strokeWidth={3.4} color="#f6c217" /></At>
            </>}
          </div>;
        })()}

        {t > baton && <>
          <At x={mix(-700, 960, land(t, baton, 0.75))} y={265} turn={mix(-200, -14, land(t, baton, 0.95))}><BatonMark width={350} /></At>
          <At x={960} y={500} show={soft(t, baton + 0.35, baton + 0.5)} className="title"><Rise k={land(t, baton + 0.35, 0.6)}>Baton</Rise></At>
          <At x={960} y={700} className="line">
            <span style={{ opacity: soft(t, film.word("1.6", "smart") - 0.15, film.word("1.6", "smart") + 0.15) }}>A smart contract decides. </span>
            <em style={{ opacity: soft(t, film.word("1.6", "nobody") - 0.15, film.word("1.6", "nobody") + 0.15) }}>Nobody controls it.</em>
          </At>
        </>}
      </>;
    },
  };
};

// ── 2. The seal ──
const seal = (film: Story): Script => {
  const begin = film.said("2.1").at - 0.35, nobody = film.word("2.1", "Nobody"), turns = film.word("2.2", "turns"), come = film.word("2.2", "There") - 0.42;
  const marks = film.facts.marks.seeds, last = marks[marks.length - 1];
  // Each seed and its three neighbours.
  const pairs = new Map<string, [number, number]>();
  for (const [a, p] of last.entries()) {
    const near = last.map((q, b) => [Math.hypot(p[0] - q[0], p[1] - q[1]), b] as const).sort((x, y) => x[0] - y[0]).slice(1, 4);
    for (const [, b] of near) pairs.set([a, b].sort((x, y) => x - y).join(), [a, b]);
  }
  const key = film.facts.key, glyph = (n: number) => [1250 + (n % 14) * 37.5, 462 + Math.floor(n / 14) * 62] as const;
  return {
    note: (t) => (t > LEAD && t < come ? DRAWN : ""),
    shots: (t) => (t > come + 0.6 ? [] : [shot(film, "seeds", t - begin, { alpha: 1 - soft(t, come, come + 0.55), zoom: 1 + 0.12 * soft(t, come, come + 0.6) })]),
    site: (t) => soft(t, come + 0.05, come + 0.75),
    Art: ({ t }) => {
      const at = marks[clamp(Math.round((t - begin) * RATE), 0, marks.length - 1)], out = soft(t, come - 0.05, come + 0.25), fly = soft(t, turns - 0.1, turns + 0.5);
      if (t < nobody - 0.2 || out >= 1) return null;
      return <>
        <svg className="whole" opacity={1 - out}>
          {[...pairs.values()].map(([a, b], k) => <Draw key={k} d={`M${at[a]}L${at[b]}`} k={soft(t, nobody + chance(k) * 1.3, nobody + 0.45 + chance(k) * 1.3)} color="#f6a800" wide={3.4} />)}
          {at.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={13 * pop(t, nobody + chance(k + 900) * 1.2, 0.3)} fill="none" stroke="#f6a800" strokeWidth="3.4" />)}
        </svg>
        {t > turns - 0.2 && <At x={1494} y={490 + 60 * (1 - land(t, turns - 0.15, 0.5))} show={land(t, turns - 0.15, 0.4) * (1 - out)} className="card key"><p><KeyRound size={38} />This box signs as</p><div /></At>}
        {fly > 0 && [...key].map((c, n) => {
          const from = at[(n * 29 + 7) % at.length], [x, y] = glyph(n), k = soft(t, turns + n * 0.012, turns + 0.62 + n * 0.012), lift = Math.sin(k * Math.PI) * (60 + 90 * chance(n));
          return <At key={n} x={mix(from[0], x, k)} y={mix(from[1], y, k) - lift} scale={mix(0.5, 1, k)} show={clamp(k * 6) * (1 - out)} className="glyph" style={{ color: k > 0.97 ? "#0f1f19" : "#f6a800" }}>{c}</At>;
        })}
      </>;
    },
    stamp: [[356, 640]],
  };
};

// ── 3. One rule ──
const SIGN = ["M0 34C18 4 34 0 38 14S22 48 30 46 58 8 66 12 54 44 64 42 92 12 100 18 90 42 102 40 132 16 150 22", "M0 20C10 50 26 46 30 26S44 -2 50 12 40 50 54 44 76 6 86 10 78 46 92 42 118 10 126 20 122 40 150 30", "M0 40C20 30 24 2 34 4S24 46 40 44 60 20 70 18 66 42 78 40 92 14 104 12 98 44 112 40 130 24 150 26"];
const rule = (film: Story): Script => {
  const [you, answers, signs, next] = [film.word("3.1", "You"), film.word("3.1", "responsible"), film.word("3.1", "signs"), film.word("3.2", "At") - 0.35];
  const steps = [you, signs + 0.05, signs + 0.55, signs + 1.0], spot = (k: number) => 300 + k * 440;
  const walk = glide([{ at: 0, to: [0] }, ...steps.slice(1).map((at, k) => ({ at, to: [k + 1] }))], film.reel.seconds + 1, 0.07, 0.2);
  const rows: [name: string, what: string, at: number, done: number][] = [
    ["The seal", "I belong to this order.", film.word("3.2", "seal"), film.word("3.2", "signs", 0)], ["Who takes it", "I have it, in good condition.", film.word("3.2", "takes"), film.word("3.2", "signs", 1)],
    ["Who gives it", "I gave it away.", film.word("3.2", "gives"), film.word("3.2", "signs", 2)],
  ];
  const all = rows[2][3] + 0.45;
  return {
    big: ["3.1"],
    Art: ({ t }) => {
      const out = soft(t, next, next + 0.4), [at] = walk(t), hand = soft(t, all, all + 0.6);
      return <>
        {out < 1 && <>
          <At x={960} y={440 - 120 * soft(t, you - 0.35, you)} show={1 - soft(t, you - 0.35, you - 0.05)} className="rule"><Big film={film} t={t} line="3.1" to={5} lit={[3]} className="first" /></At>
          {t > you - 0.15 && <At x={960} y={315 - 90 * out} show={1 - out} className="rule"><Big film={film} t={t} line="3.1" from={5} to={11} lit={[7]} /><Big film={film} t={t} line="3.1" from={11} lit={[15]} /></At>}
          <svg className="whole" opacity={(1 - out) * soft(t, you - 0.4, you)}><path d={`M${spot(0)} 800H${spot(3)}`} stroke="#24604d" strokeWidth="8" strokeLinecap="round" /><path d={`M${spot(0)} 800H${spot(at)}`} stroke="#f6c217" strokeWidth="8" strokeLinecap="round" /></svg>
          {PLACES.map(([file, name], k) => {
            const come = pop(t, you - 0.4 + k * 0.07), has = clamp(1 - Math.abs(at - k) * 1.6) * soft(t, answers - 0.15, answers + 0.1);
            return <Fragment key={file}>
              <At x={spot(k)} y={672} scale={(0.5 + 0.5 * come) * (1 + 0.14 * has)} show={clamp(come) * (1 - out) * (0.45 + 0.55 * has)}><Art name={file} width={250} /></At>
              <At x={spot(k)} y={862} show={clamp(come) * (1 - out)} className={has > 0.5 ? "label lit" : "label"}>{has > 0.5 ? "responsible" : name}</At>
            </Fragment>;
          })}
          <At x={spot(at)} y={800 - 34 * Math.sin((at % 1) * Math.PI)} turn={-12 + 360 * at} scale={pop(t, you - 0.15)} show={1 - out}><BatonMark width={104} /></At>
        </>}
        {t > next && <>
          {[["warehouse", 320, "Warehouse"], ["van", 860, "Courier"]].map(([file, x, name], k) => {
            const has = k ? hand : 1 - hand;
            return <Fragment key={file}>
              <At x={Number(x)} y={450} scale={(0.7 + 0.3 * land(t, next + k * 0.1, 0.5)) * (1 + 0.08 * has)} show={soft(t, next + k * 0.1, next + 0.3 + k * 0.1)}><Art name={String(file)} width={360} /></At>
              <At x={Number(x)} y={660} show={soft(t, next + 0.2, next + 0.5)} className="label">{name}</At>
              <At x={Number(x)} y={726} scale={pop(t, k ? all + 0.35 : next + 0.3, 0.35)} show={has} className="tag">responsible</At>
            </Fragment>;
          })}
          <At x={mix(440, 745, hand)} y={500 - 150 * Math.sin(hand * Math.PI)} turn={-12 + 360 * hand} show={soft(t, next + 0.3, next + 0.6)}><BatonMark width={130} /></At>
          <At x={1455 + 120 * (1 - land(t, next + 0.1, 0.55))} y={462} turn={mix(5, 1.2, land(t, next + 0.1, 0.55))} show={soft(t, next + 0.1, next + 0.35)} className="receipt">
            <h3>Receipt<small>Warehouse to courier</small></h3>
            {rows.map(([name, what, from, done], k) => (
              <section key={name} style={{ opacity: mix(0.34, 1, soft(t, from - 0.2, from + 0.1)) }}>
                <i style={{ transform: `scale(${pop(t, done + 0.12, 0.34)})` }}><Check size={34} strokeWidth={3.6} /></i>
                <div><b>{name}</b><span>{what}</span></div>
                <svg viewBox="-6 -6 162 62" width="190">{k ? <Draw d={SIGN[k]} k={soft(t, from, done + 0.35)} color="#0a3a2d" wide={4.4} />
                  : Array.from({ length: 34 }, (_, n) => <circle key={n} cx={8 + chance(n) * 138} cy={4 + chance(n + 50) * 44} r={3.9 * pop(t, from + chance(n + 99) * 0.5, 0.25)} fill="#7a4a25" />)}</svg>
              </section>
            ))}
            <footer style={{ opacity: soft(t, all - 0.1, all + 0.2) }}>All three, or it does not count</footer>
          </At>
        </>}
      </>;
    },
  };
};

// ── 4. At the door ──
const door = (film: Story): Script => {
  const { tracks } = film.reel, looks = film.acts("look");
  // Everybody can be seen at first. Then one screen after the other comes to the front.
  const WIDEVIEW = [[420, 498, 1.06, 20], [905, 498, 1.06, 4], [1450, 498, 1.16, -16]];
  const close = (k: number) => tracks.map((_, n) => (n === k ? [k === 2 ? 1030 : 900, 496, k === 2 ? 1.5 : 1.14, 0] : n < k ? [360 - (k - n - 1) * 470, 510, 0.92, 26] : [(k === 0 ? 1410 : 1490) + (n - k - 1) * 560, 510, 0.92, -26]));
  const goals = [{ at: 0, to: WIDEVIEW.flat() }, ...looks.map((l) => ({ at: l.at, to: (l.k === undefined ? WIDEVIEW : close(l.k)).flat() }))];
  // Row by row, the table on the third screen shows where the money goes.
  const money = flights(film), row = (n: number) => ({ x: 30, y: 125 + n * 34, width: 460, height: 30 });
  const rings = (t: number): Ring[] => money.flatMap(({ from, to, at, go, end }) => [[from, at], [to, go + FLIGHT - 0.15]].map(([n, begin]) => (
    { box: row(n), strength: soft(t, begin - 0.1, begin + 0.3) * (1 - soft(t, end - 0.1, end + 0.25)), drawn: land(t, begin - 0.05, 0.75) }
  ))).filter((r) => r.strength > 0);
  const way = glide(goals, film.reel.seconds + 1, 0.12, 0.42), lit = glide([{ at: 0, to: tracks.map(() => 1) }, ...looks.map((l) => ({ at: l.at, to: tracks.map((_, k) => (l.k === undefined || l.k === k ? 1 : 0)) }))], film.reel.seconds + 1, 0.1, 0.3);
  const panes = (t: number): Pane[] => {
    const at = way(t), light = lit(t);
    return tracks.map((track, k) => {
      const [x, y, scale, turn] = at.slice(k * 4, k * 4 + 4), come = land(t, LEAD - 0.35 + k * 0.12, 0.9);
      return { ...film.seen(k, t), phone: true, width: track.width, height: track.height, x: x + 500 * (1 - come), y, scale, turn: turn - 40 * (1 - come), tilt: 2 * (1 - light[k]), alpha: clamp(come * 1.5), dark: 0.5 * (1 - light[k]), rings: k === 2 ? rings(t) : [], dim: 0.42 };
    });
  };
  return {
    panes,
    Art: ({ t }) => {
      const light = lit(t), all = panes(t);
      return <>
        {all.map((p, k) => <At key={k} x={p.x} y={p.y - (p.height / 2 + 11) * p.scale - 30} show={(p.alpha ?? 1) * (0.35 + 0.65 * light[k]) * (p.y - (p.height / 2) * p.scale > 60 ? 1 : 0)} className="screen">{tracks[k].title}</At>)}
        {money.map(({ from, to, sum, words, go, end }) => {
          const [a, b] = [from, to].map((n) => place(all[2], EDGE + 497, EDGE + row(n).y + 15)), out = 1 - soft(t, end - 0.1, end + 0.25), k = soft(t, go, go + FLIGHT), wide = 250;
          if (k <= 0 || out <= 0) return null;
          // The arrow goes out of the one row, around, and into the other. The sum flies ahead of it.
          const on = (p: number, q: number, r: number, s: number) => (1 - k) ** 3 * p + 3 * (1 - k) ** 2 * k * q + 3 * (1 - k) * k * k * r + k ** 3 * s;
          return <Fragment key={sum}>
            <svg className="whole" opacity={out}>
              <Draw d={`M${a.x} ${a.y}C${a.x + wide} ${a.y} ${b.x + wide} ${b.y} ${b.x + 8} ${b.y}`} k={k} color="#f6c217" wide={7} />
              <Draw d={`M${b.x + 30} ${b.y - 19}L${b.x + 8} ${b.y}l22 19`} k={land(t, go + FLIGHT - 0.12, 0.25)} color="#f6c217" wide={7} />
            </svg>
            <At x={on(a.x, a.x + wide, b.x + wide, b.x)} y={on(a.y, a.y, b.y, b.y)} scale={0.7 + 0.3 * Math.sin(Math.PI * k)} show={clamp(k * 12) * (1 - soft(t, go + FLIGHT - 0.14, go + FLIGHT + 0.06)) * out} className="sum"><Banknote size={34} />{sum}</At>
            <div className="flight" style={{ left: a.x + wide * 0.75 + 30, top: (a.y + b.y) / 2, opacity: soft(t, go + 0.4, go + 0.75) * out, transform: `translate(${24 * (1 - land(t, go + 0.4, 0.6))}px, -50%)` }}><b>{sum}</b><p>{words}</p></div>
          </Fragment>;
        })}
      </>;
    },
  };
};

// ── 5. Catch the thief ──
const thief = (film: Story): Script => {
  const begin = film.said("5.4").at, [from, to] = [begin + 0.34, film.word("5.4", "Some") + 0.24];
  const on = (t: number) => soft(t, from, from + 0.42) * (1 - soft(t, to, to + 0.45));
  return {
    note: (t) => (on(t) > 0.5 ? "3D picture. Only you can look through this window" : ""),
    shots: (t) => (on(t) > 0 ? [shot(film, "swap", t - begin, { alpha: on(t), zoom: mix(1.22, 1, soft(t, from, from + 0.5)) + 0.12 * soft(t, to, to + 0.45) })] : []),
    site: (t) => soft(t, LEAD - 0.5, LEAD + 0.35) * (1 - 0.999 * soft(t, from + 0.1, from + 0.45) * (1 - soft(t, to, to + 0.5))),
    stamp: [[1490, 520], [1490, 520]],
  };
};

const back = (): Script => ({ site: (t) => soft(t, LEAD - 0.5, LEAD + 0.35) });

// ── 7. On the belt ──
const belt = (film: Story): Script => {
  const begin = film.said("7.1").at - 0.35, come = film.end("7.1") - 0.1, marks = film.facts.marks.belt;
  return {
    note: (t) => (t > LEAD && t < come ? DRAWN : ""),
    shots: (t) => (t > come + 0.6 ? [] : [shot(film, "belt", t - begin, { alpha: 1 - soft(t, come, come + 0.5), zoom: 1 + 0.12 * soft(t, come, come + 0.6) })]),
    site: (t) => soft(t, come, come + 0.7),
    Art: ({ t }) => {
      const s = t - begin, out = soft(t, come - 0.1, come + 0.2), at = marks[clamp(Math.round(s * RATE), 0, marks.length - 1)];
      if (t < LEAD - 0.5 || out >= 1) return null;
      // The film starts with the first box on its way to the camera, and the others follow it or have gone before.
      return <>{[0, 27.5, 54, 82, -27, -53].map((x, k) => {
        const since = s - (2.05 - x / 15), [px, py] = at[k], ok = pop(since, 0.12, 0.35);
        return since < 0 || px < 120 || px > 1900 || py < 90 ? null : <At key={k} x={px + 4} y={py - 92} scale={ok} show={(1 - out) * clamp(ok) * (1 - soft(px, 1690, 1860))} className="signed"><Check size={30} strokeWidth={3.6} />Signed</At>;
      })}</>;
    },
  };
};

// ── 8. The architecture ──
const KEYWORDS = /\b(function|calldata|private|view|if|revert|bytes32|address|return|storage|bool|uint256)\b/;
const Code = ({ text }: { text: string }) => <>{text.split(/(\/\/.*$|"[^"]*"|\b(?:function|calldata|private|view|if|revert|bytes32|address|return|storage|bool|uint256)\b|\b\w+(?=\())/).map((piece, k) =>
  <i key={k} className={piece.startsWith("//") ? "c" : piece.startsWith('"') ? "s" : KEYWORDS.test(piece) ? "k" : k % 2 ? "f" : ""}>{piece}</i>)}</>;
const inside = (film: Story): Script => {
  const { facts } = film, w = (l: Line, s: string, n = 0) => film.word(l, s, n);
  const [chain, code, site, sums, moves, back] = [film.said("8.2").at - 0.2, film.said("8.3").at - 0.25, film.said("8.4").at - 0.3, film.said("8.6").at - 0.3, film.said("8.7").at - 0.3, film.end("8.7") + 0.1];
  const spot = (k: number) => 330 + k * 420;
  const jobs: [LucideIcon, string, number][] = [[LockKeyhole, "holds the money", w("8.2", "holds")], [ScrollText, "checks every receipt", w("8.2", "checks")], [Scale, "decides who pays", w("8.2", "decides")]];
  const checks: [string, number, number[]][] = [["The seal", w("8.3", "seal"), [676, 677]], ["The giver", w("8.3", "giver"), [679]], ["The receiver", w("8.3", "receiver"), [680]]];
  const without = w("8.3", "Without");
  const three: [string, number][] = [["The buyer pays", w("8.6", "honest")], ["The delivery is recorded", w("8.6", "three")], ["The contract pays out", w("8.6", "transactions")]];
  return {
    site: (t) => soft(t, site, site + 0.6) * (1 - soft(t, sums - 0.1, sums + 0.3) * (1 - soft(t, back, back + 0.6))),
    Art: ({ t }) => {
      const sign = (k: number) => w("8.1", "sign") + 0.15 + k * 0.42, map = 1 - soft(t, code - 0.15, code + 0.2), low = soft(t, chain, chain + 0.5), free = w("8.1", "normal"), show = soft(t, LEAD - 0.6, LEAD - 0.2), count = soft(t, w("8.7", "tried"), w("8.7", "million") + 0.5);
      return <>
        {map > 0 && <div className="whole" style={{ opacity: map * show }}>
          <At x={960} y={118} className="floor" show={1 - 0.6 * low}><Smartphone size={28} />On the phones: receipts, off the chain</At>
          <svg className="whole" opacity={1 - 0.6 * low}>
            {[0, 1, 2].map((k) => <path key={k} d={`M${spot(k) + 118} 300H${spot(k + 1) - 118}`} stroke="#2c6d58" strokeWidth="6" strokeDasharray="2 16" strokeLinecap="round" />)}
          </svg>
          {PLACES.map(([file, name], k) => <Fragment key={file}>
            <At x={spot(k)} y={290} scale={0.6 + 0.4 * pop(t, LEAD - 0.35 + k * 0.08)} show={1 - 0.6 * low}><Art name={file} width={220} /></At>
            <At x={spot(k)} y={430} show={1 - 0.6 * low} className="label small">{name}</At>
          </Fragment>)}
          {[0, 1, 2].map((k) => <At key={k} x={spot(k) + 210} y={292} scale={pop(t, sign(k) - 0.3)} show={1 - 0.6 * low} className="slip">{[0, 1, 2].map((n) => <b key={n}><u /><Check size={20} strokeWidth={4.4} style={{ transform: `scale(${pop(t, sign(k) + n * 0.1, 0.28)})` }} /></b>)}</At>)}
          {t > free - 0.1 && <At x={960} y={528} scale={pop(t, free - 0.05)} show={1 - low} className="tag">No transaction needed</At>}
          <svg className="whole">
            <Draw d="M960 566V640" k={low} color="#f6c217" wide={6} />
            {low > 0.9 && [0, 1, 2].map((k) => { const p = (t * 0.9 + k / 3) % 1; return <circle key={k} cx={960} cy={mix(470, 640, p)} r="8" fill="#ffd44d" opacity={Math.sin(p * Math.PI)} />; })}
          </svg>
          <At x={mix(960, 960, low)} y={mix(790, 760, low)} scale={mix(0.94, 1, low)} show={mix(0.5, 1, low)} className="chain">
            <h3><Link2 size={34} />The contract, on Base<small><CodeXml size={24} />Solidity</small></h3>
            <div>{jobs.map(([Of, text, at]) => { const on = soft(t, at - 0.12, at + 0.15); return <section key={text} style={{ background: `rgb(246 194 23 / ${on})`, color: on > 0.5 ? "#0a3a2d" : "#b9d0c5", transform: `scale(${1 + 0.05 * there(t, at - 0.1, at + 0.5, 0.2)})` }}><Of size={44} strokeWidth={2.1} /><b>{text}</b></section>; })}</div>
          </At>
        </div>}

        {t > code && t < site + 0.4 && (() => {
          const come = land(t, code, 0.6), out = soft(t, site, site + 0.35), bad = soft(t, without - 0.05, without + 0.25);
          return <>
            <At x={690 - 200 * (1 - come)} y={470} show={clamp(come * 1.5) * (1 - out)} className="code">
              <p>contracts/src/Baton.sol</p>
              <pre>{facts.lines.map(([n, text]) => {
                const k = checks.findIndex(([, , ls]) => ls.includes(n)), on = k < 0 ? 0 : soft(t, checks[k][1] - 0.15, checks[k][1] + 0.1), no = bad * (/BadSignature/.test(text) ? 1 : 0);
                return <span key={n} style={{ background: `rgb(${mix(20, 120, no)} ${mix(88, 36, no)} ${mix(68, 30, no)} / ${Math.max(on * (1 - bad * 0.4), no)})`, opacity: mix(1, k < 0 ? 0.42 : 1, soft(t, checks[0][1] - 0.2, checks[0][1] + 0.1)), boxShadow: on > 0.5 ? `inset 6px 0 ${no > 0.5 ? "#ff8a7d" : "#f6c217"}` : undefined }}><u>{n}</u><Code text={text} /></span>;
              })}</pre>
            </At>
            {checks.map(([name, at], k) => {
              const no = k === 2 ? bad : 0;
              return <At key={name} x={1620 + 160 * (1 - come)} y={300 + k * 128} show={clamp(come * 1.5) * (1 - out)} className="check"><i style={{ background: no > 0.5 ? "#c2322c" : `rgb(13 122 85 / ${mix(0.25, 1, soft(t, at - 0.1, at + 0.1))})`, transform: `scale(${0.8 + 0.2 * pop(t, no > 0.5 ? without + 0.1 : at - 0.05)})` }}>{no > 0.5 ? <X size={38} strokeWidth={3.6} /> : t > at - 0.05 && <Check size={38} strokeWidth={3.6} />}</i>{name}</At>;
            })}
            {bad > 0 && <At x={1600} y={706} turn={-4} scale={mix(1.8, 1, land(t, w("8.3", "worth") - 0.1, 0.2))} show={soft(t, w("8.3", "worth") - 0.1, w("8.3", "worth") + 0.05) * (1 - out)} className="tag red">Worth nothing</At>}
          </>;
        })()}

        {t > sums && t < moves + 0.4 && (() => {
          const out = soft(t, moves, moves + 0.3);
          return <>
            <svg className="whole" opacity={1 - out}>{[0, 1].map((k) => <Draw key={k} d={`M${610 + k * 560} 340H${750 + k * 560}`} k={soft(t, three[k + 1][1] - 0.2, three[k + 1][1] + 0.1)} color="#f6c217" wide={7} />)}</svg>
            {three.map(([name, at], k) => <At key={name} x={400 + k * 560} y={340} scale={0.6 + 0.4 * pop(t, at - 0.15)} show={clamp(pop(t, at - 0.15) * 1.5) * (1 - out)} className="card step"><em>{k + 1}</em><b>{name}</b><small>{facts.gas[k][1].toLocaleString("en-GB")} gas</small></At>)}
            <At x={960} y={680} scale={0.7 + 0.3 * pop(t, w("8.6", "30") - 0.1)} show={soft(t, w("8.6", "about") - 0.1, w("8.6", "about") + 0.2) * (1 - out)} className="paise"><Coins size={110} strokeWidth={1.7} /><b>30 paise</b><span>for an honest order on Base</span></At>
          </>;
        })()}

        {t > moves && t < back + 0.4 && (() => {
          const out = soft(t, back, back + 0.3), [cx, cy] = [1390, 480], began = w("8.7", "tried") - 0.3;
          return <>
            <svg className="whole" opacity={soft(t, moves, moves + 0.3) * (1 - out)}>
              {Array.from({ length: 150 }, (_, n) => {
                // Each move comes from somewhere, meets the shield, and falls off it.
                const from = began + chance(n) * 5.4, s = (t - from) / 0.62, a = chance(n + 300) * 6.283, b = a + (chance(n + 600) - 0.5) * 1.5;
                if (s < 0 || s > 1.5) return null;
                const r = s < 1 ? mix(620, 212, s) : 212 + (s - 1) * 260, [dx, dy] = s < 1 ? [Math.cos(a), Math.sin(a)] : [mix(Math.cos(a), Math.cos(b), (s - 1) * 2), mix(Math.sin(a), Math.sin(b), (s - 1) * 2)], long = s < 1 ? 54 : 24;
                return <path key={n} d={`M${cx + dx * r} ${cy + dy * r}L${cx + dx * (r + long)} ${cy + dy * (r + long)}`} stroke="#ff8a7d" strokeWidth="5" strokeLinecap="round" opacity={(s < 1 ? clamp(s * 4) : 1 - (s - 1) * 2) * 0.9} />;
              })}
              <circle cx={cx} cy={cy} r={196 + 5 * Math.sin(t * 19) * there(t, began + 0.5, back, 0.3)} fill="#0d7a55" fillOpacity="0.28" stroke="#58c795" strokeWidth="5" />
            </svg>
            <At x={cx} y={cy - 14} scale={pop(t, moves + 0.15)} show={1 - out}><ShieldCheck size={180} strokeWidth={1.5} color="#fff" /></At>
            <At x={cx} y={cy + 120} show={soft(t, moves + 0.3, moves + 0.6) * (1 - out)} className="label small">One honest person</At>
            <At x={500} y={400} show={soft(t, moves + 0.1, moves + 0.35) * (1 - out)} className="count wide">{count < 1 ? Math.round(4_400_000 * count ** 1.7).toLocaleString("en-GB") : "4.4 million"}</At>
            <At x={500} y={520} show={soft(t, w("8.7", "moves") - 0.1, w("8.7", "moves") + 0.2) * (1 - out)} className="under">moves, tried by a computer</At>
            <At x={500} y={660} scale={pop(t, w("8.7", "lost") - 0.1, 0.35)} show={1 - out} className="tag">Never lost the item or its price</At>
          </>;
        })()}
      </>;
    },
  };
};

// ── 9. The limits, and the end ──
const limits = (film: Story): Script => {
  const begin = film.said("9.2").at - 0.4, baton = film.word("9.2", "That", 1) - 0.1;
  const iconOf = (link: string) => (link.startsWith("0x") ? Wallet : link.startsWith("github") ? CodeXml : Globe);
  return {
    last: true,
    big: ["9.2"],
    corner: (t) => 1 - soft(t, begin, begin + 0.3),
    edges: (t) => 1 - soft(t, begin, begin + 0.55),
    shots: (t) => (t < begin ? [] : [shot(film, "end", t - begin, { alpha: soft(t, begin, begin + 0.55) })]),
    site: (t) => soft(t, LEAD - 0.5, LEAD + 0.35) * (1 - soft(t, begin - 0.05, begin + 0.45)),
    Art: ({ t }) => {
      const up = soft(t, baton - 0.25, baton + 0.3);
      return t < begin ? null : <div className="last">
        <div style={{ opacity: 1 - up, transform: `translateY(${-70 * up}px)` }}><Big film={film} t={t} line="9.2" to={15} lit={[11, 12]} rows={[3, 6, 10]} /></div>
        {t > baton - 0.3 && <div className="sign">
          <div style={{ transform: `translateX(${mix(-600, 0, land(t, baton - 0.2, 0.7))}px) rotate(${mix(-120, -14, land(t, baton - 0.2, 0.9))}deg)` }}><BatonMark width={230} /></div>
          <h1><Rise k={land(t, baton + 0.1, 0.55)}>Baton</Rise></h1>
          {film.facts.links.map((l, k) => { const Of = iconOf(l), come = land(t, baton + 0.75 + k * 0.16, 0.5); return <p key={l} style={{ opacity: come, transform: `translateX(${(1 - come) * -40}px)` }}><Of size={32} />{l}</p>; })}
        </div>}
        <p className="note" style={{ opacity: soft(t, begin + 0.3, begin + 0.7) }}>{DRAWN}</p>
      </div>;
    },
  };
};

export const scripts: Record<number, (film: Story) => Script> = { 1: problem, 2: seal, 3: rule, 4: door, 5: thief, 6: back, 7: belt, 8: inside, 9: limits };
