// Six parcels leave a warehouse over a conveyor belt. The camera really reads the seals, in the pictures on the screen,
// and two scanners sign. Then two parcels go missing, and the contract finds out who pays.
import { ArrowRight, CircleAlert, FileText, RotateCw, Timer } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { explain, type Chain } from "../../../shared/chain.ts";
import type { Gray } from "../../../shared/seal/find.ts";
import { showRupees } from "../../../shared/protocol.ts";
import { relay } from "../api.ts";
import { Tick } from "../marks.tsx";
import { Trail } from "../scene.tsx";
import { paint } from "../seal/paint.ts";
import { BOND } from "../story/world.ts";
import { Icon } from "../ui.tsx";
import { LEAD, PITCH, type Look } from "./belt.ts";
import { Reel, SLOWER } from "./reel.ts";
import { GOODS, LOST, OPENED, Shift } from "./shift.ts";
import { DOTS, seenAt, SPRITES, type Spot } from "./view.ts";

/** What the camera has said about a box. */
type Mark = "waiting" | "again" | "signed" | "refused";
type Step = "packing" | "belt" | "left" | "stopped" | "asked" | "tried" | "over";
type Money = Awaited<ReturnType<Shift["money"]>>;

/** Where the refused box stands in the end, in centimetres from the camera. */
const ASIDE = [31, 21] as const;
/** So far the belt runs on, in millimetres, until the boxes that were signed for are out of sight. */
const AWAY = 1_150;
const CANVAS = [1440, 600] as const;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const price = (n: number) => showRupees(GOODS[n].price);

export function Dock({ chain, again }: { chain: Chain | null; again: () => void }) {
  const reel = useRef<Reel>(null), shift = useRef<Shift>(null);
  const belt = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), title = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step>("packing");
  const [packed, setPacked] = useState(0);
  const [marks, setMarks] = useState<Mark[]>(() => GOODS.map(() => "waiting"));
  const [now, setNow] = useState<{ box: number; mark: Mark; phone?: boolean } | null>(null);
  const [receipts, setReceipts] = useState(0);
  const [took, setTook] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const [ends, setEnds] = useState(0);
  const [answer, setAnswer] = useState("");
  const [money, setMoney] = useState<Money | null>(null);

  useEffect(() => {
    const r = new Reel(GOODS.map((g) => g.size));
    reel.current = r;
    setPacked(0);
    r.pack(() => setPacked(r.seals.filter(Boolean).length)).catch((e: Error) => setFailed(e.message));
    return () => r.close();
  }, []);

  /** Puts every box where it is after the belt has moved so far. */
  const place = useCallback((s: number, refused: number | null) => {
    const on = belt.current;
    if (!on) return;
    on.style.setProperty("--run", ((s / 10) % 26).toFixed(3));
    on.querySelectorAll<HTMLElement>(".parcel").forEach((box, n) => {
      let x = (s - LEAD - n * PITCH) / 10, z = 0;
      // The refused one slides to the side, so the others can go on.
      if (n === refused) [x, z] = [Math.min(x, ASIDE[0]), ASIDE[1] * smooth((x - 20) / 12)];
      const [right, down] = seenAt([x, 0.2, z]);
      box.style.transform = `translate(calc(var(--k) * ${right.toFixed(3)}), calc(var(--k) * ${down.toFixed(3)}))`;
      box.style.zIndex = z ? "3" : "";
    });
  }, []);
  useLayoutEffect(() => place(0, null), [place]);

  const run = useCallback(async () => {
    const r = reel.current!, s = new Shift(chain!.net, chain!, relay), signing: Promise<unknown>[] = [];
    shift.current = s;
    s.status = setStatus;
    r.start(OPENED);
    await s.begin(r.seals.map((seal) => seal!.packed.sealed.key));
    setStep("belt");
    let refused: number | null = null, box = -1, before: Look | null = null, doubt: Look | null = null, [sum, count] = [0, 0];
    const said = GOODS.map((): Mark => "waiting");
    const say = (n: number, mark: Mark, phone = false) => {
      said[n] = mark;
      setMarks([...said]);
      setNow({ box: n, mark, phone });
    };
    const end = await r.play({
      frame: (look, at) => {
        place(at, refused);
        if (look === before) return;
        before = look;
        show(canvas.current, look, said[look.box]);
        if (look.took) [sum, count] = [sum + look.took, count + 1];
        if (look.box === box) return;
        box = look.box;
        setNow({ box, mark: "waiting" });
        if (count) setTook(Math.round(sum / count));
      },
      says: (look) => {
        const { box: n, says } = look;
        if (says === "again") return say(n, "again");
        if ("why" in says!) {
          [refused, doubt] = [n, look];
          return say(n, "refused");
        }
        say(n, "signed", says!.phone);
        signing.push(s.take(n, says!.key).then(() => setReceipts((k) => k + 1)));
      },
    });
    setTook(Math.round(sum / count));
    await Promise.all(signing);
    // It has never happened in our tests, but even the phone may be unsure about a good box, and then this is another story.
    if (said.some((mark, n) => mark !== (n === OPENED ? "refused" : "signed"))) throw new Error("The camera and the phone were not sure about one of the good boxes. Run the belt once more.");
    setNow(null);
    if (doubt) show(canvas.current, doubt, "refused"); // what the camera did not like stays on the screen
    await glide(900, (part) => place(end + AWAY * smooth(part), refused));
    setStep("left");
  }, [chain, place]);

  /** Every step has a new title, and whoever cannot see the page hears it. On a small phone the belt is below the edge of
   *  the screen, so the page moves up when it starts, but the title stays in sight. */
  useLayoutEffect(() => {
    if (step !== "packing") title.current?.focus({ preventScroll: true });
    if (step !== "belt" || !title.current || !belt.current) return;
    const [words, boxes] = [title.current.getBoundingClientRect(), belt.current.getBoundingClientRect()];
    const more = Math.min(boxes.bottom - innerHeight, words.top - document.querySelector(".top")!.clientHeight - 10);
    if (more > 0) window.scrollBy({ top: more });
  }, [step]);

  const next = useCallback(async () => {
    setBusy(true);
    setStatus("One moment");
    try {
      const s = shift.current;
      if (step === "packing") await run();
      if (step === "left") {
        await s!.stop();
        setStep("stopped");
      }
      if (step === "stopped") {
        await s!.ask(LOST, OPENED);
        const [{ respondBy }, time] = [await s!.holder(OPENED), await chain!.now()];
        setEnds(Date.now() + (respondBy - time) * 1000);
        setStep("asked");
      }
      const time = Date.now() < ends;
      if (step === "asked" && time) {
        const no = await s!.cheat(OPENED);
        setAnswer(no ?? "The contract would accept this.");
        setStep("tried");
      }
      if (step === "tried" || (step === "asked" && !time)) {
        await s!.settle(LOST, OPENED);
        setMoney(await s!.money());
        setStep("over");
      }
    } catch (e) {
      setFailed(explain(e));
    } finally {
      setBusy(false);
    }
  }, [step, run, chain, ends]);

  const ready = !!chain && packed === GOODS.length, still = busy || step === "over" || !!failed || !ready;
  // Presenters can use the arrow key or a clicker.
  useLayoutEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.key === "ArrowRight" || e.key === "PageDown") && !still && !(e.target instanceof HTMLInputElement)) void next(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [still, next]);

  const s = shift.current, running = step === "belt", tone = running && now ? now.mark : "";
  const go = (words: string) => (
    <button className="go" disabled={busy || !ready} aria-busy={busy || !ready} onClick={next}>
      {busy ? running && now ? `Box ${now.box + 1} of ${GOODS.length}` : status : !chain ? "Connecting to the blockchain" : !ready ? `Packing box ${packed + 1} of ${GOODS.length}` : <>{words}<Icon of={ArrowRight} /></>}
    </button>
  );
  const head = (words: string) => step === "packing" ? <h1>{words}</h1> : <h2 ref={title} tabIndex={-1}>{words}</h2>;
  return (
    <section className="dockside" aria-busy={busy}>
      <div className="field glow dock" data-step={step}>
        <div className="wrap">
          <div className="text" aria-live="polite">
            {failed ? (
              <>
                <span className="sad"><Icon of={CircleAlert} size={26} /></span>
                <h2>That did not go through</h2>
                <p>{failed}</p>
                <button className="go" onClick={again}><Icon of={RotateCw} />Start again</button>
              </>
            ) : step === "packing" ? (
              <>
                {head("The belt does not stop for a signature")}
                <p>
                  Nobody in a warehouse has time to take out a phone for every box. So a camera over the belt reads the
                  seals, and the scanners of both companies sign. Somebody here has opened one of these six boxes.
                </p>
                {go("Start the belt")}
              </>
            ) : running ? (
              <>
                {now?.mark === "again" ? (
                  <>{head(`The camera does not like box ${now.box + 1}`)}<p>Nobody is blamed after one look. So the belt runs back, and the camera looks at it once more.</p></>
                ) : now?.phone ? (
                  <>{head(`A person looks at box ${now.box + 1}`)}<p>The camera was not sure twice, so somebody held a phone over the seal. Every seed is where the seller left it, and the box goes on.</p></>
                ) : marks[OPENED] === "refused" && now && now.box <= OPENED + 1 ? (
                  <>{head(`The courier does not take box ${OPENED + 1}`)}<p>Some of its seeds are not where the seller left them, so somebody has opened it in here. The courier's scanner does not sign, and the warehouse still answers for it.</p></>
                ) : (
                  <>{head("Every box signs for itself")}<p>The camera turns the way the seeds lie into the key of the box, and the box signs first. Then the scanner of the warehouse signs, and the scanner of the courier. The blockchain hears nothing of it.</p></>
                )}
                {go("")}
              </>
            ) : step === "left" ? (
              <>
                {head("Five boxes left, and one stayed")}
                <p>Each of the five has a receipt with three signatures. None of it went to the blockchain, because nobody needs that while everything is fine. Now two things go wrong.</p>
                {go("A thief takes the courier's scanner")}
              </>
            ) : step === "stopped" ? (
              <>
                {head("One signature stops the stolen scanner")}
                <p>The contract believes nothing that it signs from now on. What it signed before still counts, so the courier cannot use the theft as an excuse for those five boxes.</p>
                {go("Two parcels never arrive")}
              </>
            ) : step === "asked" ? (
              <>
                {head("The receipts say who had them last")}
                <p>The courier's scanner signed for the phone. Nobody signed for the watch after the warehouse, because the camera refused it. Now somebody in the warehouse has found the stolen scanner.</p>
                <div className="onwards">{go("Sign with the stolen scanner")}{!busy && <Clock ends={ends} />}</div>
              </>
            ) : step === "tried" ? (
              <>
                {head("The contract refuses the stolen scanner")}
                <p><b>"{answer}"</b> The warehouse wanted to show that the courier had taken the watch after all. But the scanner was stopped before that, and nobody has a better receipt.</p>
                <div className="onwards">{go("Let the time run out")}{!busy && <Clock ends={ends} />}</div>
              </>
            ) : (
              <>
                {head("Each loss was paid by whoever signed last")}
                <p>
                  The courier's bond paid {price(LOST)} for the phone, and the warehouse's bond paid {price(OPENED)} for the
                  watch. On a marketplace today, the company that runs the warehouse would have judged its own mistake.
                </p>
                <div className="row">
                  <button className="go" onClick={again}><Icon of={RotateCw} />Run the belt again</button>
                  {s && <a className="go quiet" href={`#/case/${s.parcels[OPENED].id}/${s.block}`}><Icon of={FileText} />Read the watch's case</a>}
                </div>
              </>
            )}
          </div>
          <figure className="eye" data-says={tone}>
            {step === "packing" ? (
              <ol className="packs" aria-label="The seals">
                {GOODS.map(({ name }, n) => <li key={name} className={reel.current?.seals[n] ? "there" : undefined}><Portrait of={reel.current?.seals[n]?.small ?? null} /><span>{name}</span></li>)}
              </ol>
            ) : <canvas ref={canvas} width={CANVAS[0]} height={CANVAS[1]} role="img" aria-label="What the camera over the belt sees" />}
            <figcaption>
              {step === "packing" ? <><b>The seller's phone learns each seal</b><span>{packed} of {GOODS.length}</span></>
                : running ? <><b>{now ? now.phone ? `Box ${now.box + 1}: a phone looked, and it is whole` : SAYS[now.mark](now.box + 1) : receipts ? "All six boxes have passed" : "The camera waits for the first box"}</b><span>{SLOWER} times slower</span></>
                : <><b>Box {OPENED + 1}, which the camera refused</b>{took > 0 && <span>Read in {took} ms</span>}</>}
            </figcaption>
          </figure>
        </div>
        <Belt belt={belt} marks={marks} tone={tone} />
      </div>
      <div className="wrap desk">
        <Parcels marks={marks} step={step} reel={reel} packed={packed} />
        <aside>
          <Tally shift={s} receipts={receipts} took={took} />
        </aside>
        <aside>
          {s && s.txs.length > 0 ? <Trail explorer={s.net.explorer} txs={s.txs} receipts={receipts} /> : (
            <div className="seen"><h3>What goes to the blockchain</h3><p className="small">The orders and the bonds, once at the start. After that only a stopped scanner, or a parcel that is missing.</p></div>
          )}
          {money && <Paid money={money} />}
        </aside>
      </div>
    </section>
  );
}

const SAYS: Record<Mark, (box: number) => string> = {
  waiting: (n) => `Box ${n}: looking for its seeds`, again: (n) => `Box ${n}: not sure, so once more`,
  signed: (n) => `Box ${n}: whole, and its key is found`, refused: (n) => `Box ${n}: some seeds have moved`,
};

/** Calls `draw` for every picture of the screen, with a number that grows from 0 to 1. */
const glide = (ms: number, draw: (part: number) => void) => new Promise<void>((done) => {
  const began = performance.now();
  const tick = (now: number) => {
    const part = Math.min(1, (now - began) / ms);
    draw(part);
    if (part < 1) requestAnimationFrame(tick);
    else done();
  };
  requestAnimationFrame(tick);
});

/** The camera's picture, and over it the printed square and every seed that the camera looks for. */
function show(canvas: HTMLCanvasElement | null, { img, corners, dots }: Look, mark: Mark) {
  const on = canvas?.getContext("2d");
  if (!on) return;
  off ??= Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  paint(off, img);
  const k = canvas!.width / img.width;
  on.drawImage(off, 0, 0, canvas!.width, canvas!.height);
  if (!corners) return;
  on.lineWidth = mark === "waiting" ? 4 : 7;
  on.lineJoin = "round";
  on.strokeStyle = mark === "signed" ? "#3ddc97" : mark === "waiting" ? "#fff" : mark === "again" ? "#f6c217" : "#ff5a4d";
  on.beginPath();
  for (const { x, y } of corners) on.lineTo(x * k, y * k);
  on.closePath();
  on.stroke();
  for (const { x, y, ok } of dots) {
    on.beginPath();
    on.arc(x * k, y * k, ok ? 4.6 : 8, 0, 7);
    on.fillStyle = ok ? "#f6c217" : "#ff5a4d";
    on.fill();
    on.lineWidth = ok ? 1.4 : 2;
    on.strokeStyle = ok ? "#0a3a2d" : "#fff";
    on.stroke();
  }
}
let off: HTMLCanvasElement | undefined;

/** The seal of one box, from above. */
const Portrait = memo(function Portrait({ of }: { of: Gray | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => paint(canvas.current, of), [of]);
  return <canvas ref={canvas} width={168} height={168} aria-hidden="true" />;
});

const spot = (at: Spot) => { const [x, y] = seenAt(at); return { "--x": x.toFixed(3), "--y": y.toFixed(3) } as CSSProperties; };
const sized = (name: keyof typeof SPRITES, at: Spot = [0, 0, 0]) => {
  const { size, to } = SPRITES[name];
  return { ...spot([to[0] + at[0], to[1] + at[1], to[2] + at[2]]), "--w": size[0] / DOTS, "--h": size[1] / DOTS } as CSSProperties;
};
const Sprite = ({ of, at }: { of: keyof typeof SPRITES; at?: Spot }) => {
  const [w, h] = SPRITES[of].size;
  return <img className={`sprite ${of}`} src={`/art/${of}.webp`} srcSet={`/art/${of}-half.webp ${w / 2}w, /art/${of}.webp ${w}w`} sizes={`${Math.round((w / DOTS) * 8)}px`} width={w} height={h} style={sized(of, at)} alt="" decoding="async" />;
};

/** The belt with everything on it. Its boxes are moved by hand, sixty times a second, so React draws them only once. */
const Belt = memo(function Belt({ belt, marks, tone }: { belt: RefObject<HTMLDivElement | null>; marks: Mark[]; tone: string }) {
  return (
    <div className="belt" data-says={tone} ref={belt} aria-hidden="true">
      <Sprite of="dock-camera" />
      <div className="strip frame" style={sized("dock-bed")} />
      <div className="strip rolls" style={sized("dock-belt")}><i /></div>
      <div className="beam" />
      <Sprite of="dock-tray" at={[ASIDE[0], 0, ASIDE[1]]} />
      {GOODS.map(({ name, size }, n) => (
        <div key={name} className={`parcel ${size}`}>
          <Sprite of={`dock-${size}`} />
          {marks[n] !== "waiting" && (
            <span key={marks[n]} className="sign" data-says={marks[n]}>{marks[n] === "again" ? <Icon of={RotateCw} size={17} /> : <Tick ok={marks[n] === "signed"} />}{marks[n] === "signed" ? "Signed" : marks[n] === "again" ? "Once more" : "Not signed"}</span>
          )}
        </div>
      ))}
    </div>
  );
});

/** Where each parcel is, and who answers for it. */
function Parcels({ marks, step, reel, packed }: { marks: Mark[]; step: Step; reel: RefObject<Reel | null>; packed: number }) {
  const says = (n: number): [string, string] => {
    if (step === "packing") return reel.current?.seals[n] ? ["Sealed by the seller", ""] : ["Not packed yet", ""];
    const last = n === LOST ? "courier" : n === OPENED ? "warehouse" : null;
    if (step === "over" && last) return [`Paid by the ${last}`, "paid"];
    if ((step === "asked" || step === "tried") && last) return [`Missing. The ${last} answers for it`, "lost"];
    if (marks[n] === "signed") return ["With the courier", "good"];
    return [marks[n] === "refused" ? "Still with the warehouse" : marks[n] === "again" ? "Under the camera again" : "In the warehouse", marks[n] === "refused" ? "lost" : ""];
  };
  return (
    <div className="label parcels">
      <h2>Who answers for each parcel</h2>
      <ol data-packed={packed}>
        {GOODS.map(({ name }, n) => {
          const [words, look] = says(n);
          return (
            <li key={name}>
              <Portrait of={reel.current?.seals[n]?.small ?? null} />
              <p><b>{name}</b><span>{price(n)}</span></p>
              <em data-look={look || undefined}>{words}</em>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** What the handovers on the belt have cost, and what stands on the newest receipt. */
function Tally({ shift, receipts, took }: { shift: Shift | null; receipts: number; took: number }) {
  const newest = shift?.parcels.flatMap((p, n) => p.receipts.slice(1).map((r) => ({ n, r }))).sort((a, b) => a.n - b.n).at(-1);
  return (
    <div className="seen tally">
      <h3>Handovers on the belt</h3>
      <dl className="count">
        <div><dt>{receipts}</dt><dd>{receipts === 1 ? "receipt" : "receipts"} signed</dd></div>
        <div><dt>0</dt><dd>transactions</dd></div>
        <div><dt>₹0</dt><dd>gas</dd></div>
      </dl>
      {newest ? (
        <dl className="newest">
          <div><dt>Newest receipt</dt><dd>{GOODS[newest.n].name}</dd></div>
          <div><dt>From, to</dt><dd>Warehouse, courier</dd></div>
          <div><dt>Weight</dt><dd>{newest.r.h.weight} g</dd></div>
          <div><dt>Time</dt><dd>{new Date(newest.r.h.at * 1000).toLocaleTimeString("en-IN", { hour12: false })}</dd></div>
          <div><dt>Signed by</dt><dd>Seal, two scanners</dd></div>
          {took > 0 && <div><dt>Reading a picture</dt><dd>{took} ms on this device</dd></div>}
        </dl>
      ) : <p className="small">The scanners keep the receipts. They are sent to the contract only if a parcel goes missing.</p>}
    </div>
  );
}

/** How much everybody has won or lost since the morning, as the contract tells it. */
function Paid({ money }: { money: Money }) {
  const rows: [string, bigint][] = [["Seller", money.seller], ["Courier", money.courier - BOND], ["Warehouse", money.warehouse - BOND]];
  const most = Number(money.seller);
  return (
    <div className="moves">
      <h3>Who paid whom</h3>
      <ul>
        {rows.map(([name, change]) => (
          <li key={name} className={change > 0n ? "up" : "down"}>
            <span>{name}</span><i aria-hidden="true"><em style={{ width: `${(50 * Math.abs(Number(change))) / most}%` }} /></i><b>{change > 0n && "+"}{showRupees(change)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** How long both companies still have to show a newer signature. */
function Clock({ ends }: { ends: number }) {
  const [left, setLeft] = useState(() => Math.ceil((ends - Date.now()) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((ends - Date.now()) / 1000))), 250);
    return () => clearInterval(timer);
  }, [ends]);
  return <p className="left"><Icon of={Timer} size={22} />{left > 0 ? `${left} s left to answer` : "Time is up"}</p>;
}
