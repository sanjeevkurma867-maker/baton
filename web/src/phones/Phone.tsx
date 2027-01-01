import { AppWindow, ScanQrCode, Unlink, Volume2, VolumeX, WifiOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Hex } from "viem";
import type { Chain } from "../../../shared/chain.ts";
import { sendWith } from "../api.ts";
import { BatonArt, Mark } from "../marks.tsx";
import { PLACES } from "../scene.tsx";
import type { Place } from "../story/world.ts";
import { Icon, Notice } from "../ui.tsx";
import { Tongues, useWords } from "../useWords.tsx";
import { LANGS, type Lang } from "../words.ts";
import { Codes } from "./Codes.tsx";
import {
  keepKey, loadKeys, loadPhotos, loadSaved, save, saveKeys, savePhotos, type Keys, type Own,
} from "./device.ts";
import { Join, ROLE } from "./Join.tsx";
import { Act, GoAlone } from "./parts.tsx";
import { isLate, Player, todo } from "./player.ts";
import { ROLES, type Room } from "./room.ts";
import { CaseNote, Facts, Task } from "./tasks.tsx";
import { openRoom, useRoom, useSeconds } from "./useRoom.ts";
import { fromWallet, hasWallet } from "./wallet.ts";
import { accountOf, selfOf } from "./ways.tsx";

/** The person on this phone who signs with this key. Null when their wallet is not here. */
function playerOf(room: Room, role: Place, own: Own): Player | null {
  const [me, self] = [accountOf(room.net, own), selfOf(room.net, own)];
  return me && self && new Player(room, role, me, own.way !== "key", own.rent === undefined ? undefined : { self, rent: own.rent });
}

/** The whole app on one phone, for one or more of the four people. */
export function Phone({ chain, id, seed, pick }: { chain: Chain; id: string; seed?: string; pick: (l: Lang) => void }) {
  const { t, known } = useWords();
  const room = useMemo(() => openRoom(chain, id), [chain, id]);
  const version = useRoom(room);
  useSeconds();
  const [keys, setKeys] = useState<Keys>(() => loadKeys(id));
  const [chosen, setChosen] = useState<Place | null>(null);
  const [adding, setAdding] = useState(false);
  const [scanned, setScanned] = useState<Hex | null>(seed ? `0x${seed}` : null);
  const [asleep, setAsleep] = useState(false);

  useEffect(() => {
    let on = true;
    const saved = loadSaved(id);
    Object.assign(room.photos, loadPhotos());
    void Promise.resolve(saved && room.restore(saved)).catch(() => {}).then(() => { if (on) room.start(); });
    const lost = () => room.reach(false);
    window.addEventListener("offline", lost);
    if (!navigator.onLine) lost();
    return () => {
      on = false;
      room.stop();
      window.removeEventListener("offline", lost);
    };
  }, [room, id]);
  // The camera app opened this page with the seal in the address. Keep the seal, drop it from the address.
  useEffect(() => {
    if (!seed) return;
    setScanned(`0x${seed}`);
    location.replace(`#/p/${id}`);
  }, [seed, id]);
  // The camera app opens a new tab for each code. Only the latest one keeps the memory of this phone.
  useEffect(() => {
    const tabs = new BroadcastChannel(`baton:${id}`);
    tabs.postMessage("mine");
    tabs.onmessage = () => {
      room.stop();
      setAsleep(true);
    };
    return () => tabs.close();
  }, [room, id]);
  useEffect(() => {
    if (!asleep) return;
    const seen = () => { if (!document.hidden) location.reload(); };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [asleep]);
  // The receipts are this person's protection, so they stay on this phone and not only with the relay.
  const joined = Object.keys(keys).length > 0;
  const kept = room.stamp;
  useEffect(() => {
    if (asleep) return;
    const saved = joined && room.saved();
    if (saved) save(id, saved);
    savePhotos(room.photos);
  }, [kept, joined, asleep, room, id]);

  const mine = useMemo(() => ROLES.flatMap((r) => (keys[r] && playerOf(room, r, keys[r])) || []), [keys, room]);
  // If two phones asked for the same part at once, only one of them got it.
  const players = useMemo(() => mine.filter((p) => p.mine || !room.people[p.role]), [mine, room, version]); // eslint-disable-line
  const has = (...kinds: string[]) => players.find((p) => kinds.includes(todo(p).kind));
  const busy = has("give", "bond", "pool", "sell", "take", "pay", "undo", "receive", "collect", "prove");
  const signal = busy ? `${busy.role}${todo(busy).kind}` : "";
  // When someone on this phone has something to do, show them.
  useEffect(() => { if (signal) setChosen(null); }, [signal]);

  const sit = (role: Place, own: Own) => {
    const next = { ...keys, [role]: own };
    saveKeys(id, next);
    setKeys(next);
    setAdding(false);
  };
  const join = async (role: Place, own: Own) => {
    const player = playerOf(room, role, own)!;
    const other = room.roleOf(player.me.address);
    if (other) throw new Error(t("That account is already the {other}. Choose another one in your wallet.", { other }));
    await player.join();
    sit(role, own);
  };
  /** Changes over between a carrier's own money and the money of people who stand behind them. */
  const change = async (role: Place, rent?: number) => {
    const { rent: was, ...self } = keys[role]!;
    const own: Own = rent === undefined ? self : { ...self, rent };
    await playerOf(room, role, own)!.change(was);
    keepKey(role, own);
    sit(role, own);
    void room.refresh().catch(() => {});
  };

  const card = useRef<HTMLDivElement>(null);
  const goAlone = hasWallet() ? () => {
    room.auto = false;
    sendWith(fromWallet(chain.net));
  } : null;
  const screen = (children: ReactNode, reading = "", state?: ReactNode) => (
    <GoAlone value={goAlone}>
      <section className="handset">
        <div className="field"><Bar pick={pick} card={card} reading={reading} />{state}</div>
        <div className={state ? "inner" : "inner alone"}>{children}</div>
      </section>
    </GoAlone>
  );

  if (asleep) {
    return screen(
      <Notice of={AppWindow} calm title={t("This table is open in another tab")}>
        <button className="go" onClick={() => location.reload()}>{t("Use this one")}</button>
      </Notice>,
    );
  }
  const story = <a className="go quiet" href="#/">{t("Play a story")}</a>;
  if (!id.includes(".")) return screen(<Notice of={Unlink} title={t("This link is not complete")}><p>{t("Scan the code on the table again.")}</p>{story}</Notice>);
  if (room.closed && !(players.length && room.terms)) {
    return screen(<Notice of={ScanQrCode} calm title={t("This table has been cleared")}><p>{t("Ask for a new code to scan.")}</p>{story}</Notice>);
  }
  if (!players.length || adding) return screen(<Join room={room} join={join} back={adding ? () => setAdding(false) : undefined} />);

  const me = players.find((p) => p.role === chosen) ?? busy ?? has("keep") ?? players[0];
  const { order, due } = room;
  const inCase = order?.stage === "Baton";
  const blamed = inCase ? room.roleOf(order.holder) : room.closer;
  const resting = order?.state === "Closed" || order?.stage === "Panel" || (order?.state === "Delivered" && !room.wantsReturn);
  const owner = blamed ?? (room.terms && !resting ? room.holder : null);
  const kind = `${me.role} ${todo(me).kind}`;
  return screen(
    <>
      {(room.closed || room.alone) && (
        <div className="away"><Icon of={WifiOff} size={22} /><p>{t(room.closed ? "The relay has closed this table. Your receipts are still on this phone."
          : "No internet. You can still hand over the box, because the phones can read each other's codes.")}</p></div>
      )}
      {due && (room.alone || room.closed || room.trouble || !room.auto) && (
        <div className="away due">
          <p>{room.trouble ? <>{t("The contract did not accept the last receipt.")} {known(room.trouble)}</>
            : t("Both people signed. The contract does not know yet, and this phone tells it as soon as there is internet.")}</p>
          {goAlone && <Act className="go quiet" run={async () => { goAlone(); await room.record(due); }}>{t("Send it from my own wallet")}</Act>}
        </div>
      )}
      <div className="label" ref={card}>
        <Task key={kind} me={me} room={room} scanned={scanned} used={() => setScanned(null)} change={(rent) => change(me.role, rent)} />
        {room.refusal && room.holder === me.role && order?.state !== "Closed" && (
          <p className="oops">{t("The {who} did not sign: {why}.", { who: room.refusal.role, why: room.refusal.why })}</p>
        )}
        {inCase && blamed && blamed !== me.role && <CaseNote room={room} who={blamed} until={order.respondBy} />}
        {room.answer && <Act run={() => me.show()}>{t("Show the receipts on this phone")}</Act>}
        {isLate(room) && (
          <div className="extra">
            <p>{t(order!.state === "Open" ? "The time to deliver it has run out." : "The time to bring it back has run out.")}</p>
            <Act run={() => me.openCase()}>{t(me.role === "buyer" ? "It never came" : me.role === "seller" && room.goingBack ? "It never came back" : "Ask who has it")}</Act>
          </div>
        )}
      </div>
      <Codes me={me} room={room} />
      {room.terms && room.item && <Facts room={room} />}
    </>,
    kind,
    <>
      <div className="tabs">
        {players.map((p) => (
          <button key={p.role} aria-pressed={p.role === me.role} onClick={() => setChosen(p.role)}><Mark place={p.role} />{t(ROLE[p.role])}</button>
        ))}
        {!room.ready && <button onClick={() => setAdding(true)}>{t("Add another")}</button>}
      </div>
      {owner && (
        <div className={owner === me.role ? "holding mine" : "holding"}>
          <p><BatonArt />{owner === me.role ? t("You are responsible") : t("The {who} is responsible", { who: owner })}</p>
          <ol aria-hidden="true">{PLACES.map((p) => <li key={p} className={p === owner ? "here" : undefined}><Mark place={p} /></li>)}</ol>
        </div>
      )}
    </>,
  );
}

/** Pick a language, or let the phone read each screen aloud. */
export function Bar({ pick, card, reading }: { pick: (l: Lang) => void; card: RefObject<HTMLElement | null>; reading: string }) {
  const { lang, t } = useWords();
  const voice = useVoice(lang);
  const [aloud, setAloud] = useState(false);
  useEffect(() => {
    if (!aloud || !voice || !card.current) return;
    const words = [...card.current.querySelectorAll("h1, h2, p:not(.small), legend")].map((e) => e.textContent).join(". ");
    const speech = new SpeechSynthesisUtterance(words);
    speech.voice = voice;
    speech.lang = voice.lang;
    speechSynthesis.cancel();
    speechSynthesis.speak(speech);
    return () => speechSynthesis.cancel();
  }, [aloud, voice, reading, card]);
  return (
    <header className="bar">
      <span className="brand"><BatonArt />Baton</span>
      <Tongues pick={pick} />
      {voice && reading && (
        <button aria-pressed={aloud} aria-label={t(aloud ? "Stop reading" : "Read aloud")} title={t(aloud ? "Stop reading" : "Read aloud")} onClick={() => setAloud(!aloud)}>
          <Icon of={aloud ? VolumeX : Volume2} size={22} />
        </button>
      )}
    </header>
  );
}

/** A voice for this language, if the phone has one. Some browsers load their voices late. */
function useVoice(lang: Lang): SpeechSynthesisVoice | null {
  const read = () => ("speechSynthesis" in window ? speechSynthesis.getVoices() : []);
  const [voices, setVoices] = useState(read);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const on = () => setVoices(read());
    speechSynthesis.addEventListener("voiceschanged", on);
    return () => speechSynthesis.removeEventListener("voiceschanged", on);
  }, []);
  const code = LANGS.find(([l]) => l === lang)![2];
  const mine = voices.filter((v) => v.lang.slice(0, 2) === lang);
  // A voice on the phone works without internet and keeps what it reads to itself.
  return mine.find((v) => v.localService && v.lang.replace("_", "-") === code) ?? mine.find((v) => v.localService) ?? null;
}
