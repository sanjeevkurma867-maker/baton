import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { Chain } from "../../../shared/chain.ts";
import type { Signer } from "../../../shared/passkey.ts";
import type { Net } from "../../../shared/protocol.ts";
import { sendWith } from "../api.ts";
import { BatonArt, Mark } from "../marks.tsx";
import type { Place } from "../story/world.ts";
import { Language, usePageLang, useWords } from "../useWords.ts";
import { LANGS, type Lang } from "../words.ts";
import { Codes } from "./Codes.tsx";
import {
  loadKeys, loadLang, loadPhotos, loadSaved, save, saveKeys, saveLang, savePhotos, type Keys, type Own,
} from "./device.ts";
import { fingerAccount } from "./finger.ts";
import { Join, ROLE } from "./Join.tsx";
import { Act, GoAlone } from "./parts.tsx";
import { isLate, Player, todo } from "./player.ts";
import { ROLES } from "./room.ts";
import { CaseNote, Facts, Task } from "./tasks.tsx";
import { openRoom, useRoom, useSeconds } from "./useRoom.ts";
import { fromWallet, hasWallet, walletAccount } from "./wallet.ts";

const accountOf = (net: Net, own: Own): Signer | null =>
  own.way === "key" ? privateKeyToAccount(own.secret)
    : own.way === "finger" ? fingerAccount(net.passkeys, own)
      : hasWallet() ? walletAccount(net, own.address) : null;

export function Phone({ chain, id, seed }: { chain: Chain; id: string; seed?: string }) {
  const [lang, setLang] = useState(loadLang);
  return (
    <Language value={lang}>
      <Handset chain={chain} id={id} seed={seed} pick={(l) => { saveLang(l); setLang(l); }} />
    </Language>
  );
}

function Handset({ chain, id, seed, pick }: { chain: Chain; id: string; seed?: string; pick: (l: Lang) => void }) {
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

  const accounts = useMemo(() => ROLES.flatMap((r): [Place, Signer, boolean][] => {
    const own = keys[r];
    const account = own && accountOf(chain.net, own);
    return account ? [[r, account, own.way !== "key"]] : [];
  }), [keys, chain]);
  // If two phones asked for the same part at once, only one of them got it.
  const players = useMemo(
    () => accounts.map(([r, account, asks]) => new Player(room, r, account, asks)).filter((p) => p.mine || !room.people[p.role]),
    [accounts, room, version], // eslint-disable-line
  );
  const has = (...kinds: string[]) => players.find((p) => kinds.includes(todo(p).kind));
  const busy = has("give", "bond", "sell", "take", "pay", "undo", "receive", "collect", "prove");
  const signal = busy ? `${busy.role}${todo(busy).kind}` : "";
  // When someone on this phone has something to do, show them.
  useEffect(() => { if (signal) setChosen(null); }, [signal]);

  const join = async (role: Place, own: Own) => {
    const account = accountOf(chain.net, own)!;
    const other = room.roleOf(account.address);
    if (other) throw new Error(t("That account is already the {other}. Choose another one in your wallet.", { other }));
    await new Player(room, role, account).join();
    const next = { ...keys, [role]: own };
    saveKeys(id, next);
    setKeys(next);
    setAdding(false);
  };

  const card = useRef<HTMLDivElement>(null);
  const goAlone = hasWallet() ? () => {
    room.auto = false;
    sendWith(fromWallet(chain.net));
  } : null;
  const screen = (children: ReactNode, reading = "") => (
    <GoAlone value={goAlone}>
      <section className="handset">
        <Bar pick={pick} card={card} reading={reading} />
        {children}
      </section>
    </GoAlone>
  );

  if (asleep) {
    return screen(<><h1>{t("This table is open in another tab")}</h1><button className="go" onClick={() => location.reload()}>{t("Use this one")}</button></>);
  }
  if (!id.includes(".")) return screen(<><h1>{t("This link is not complete")}</h1><p>{t("Scan the code on the table again.")}</p></>);
  if (room.closed && !(players.length && room.terms)) {
    return screen(<><h1>{t("This table has been cleared")}</h1><p>{t("Ask for a new code to scan.")}</p></>);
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
      <div className="tabs">
        {players.map((p) => (
          <button key={p.role} aria-pressed={p.role === me.role} onClick={() => setChosen(p.role)}><Mark place={p.role} />{t(ROLE[p.role])}</button>
        ))}
        {!room.ready && <button onClick={() => setAdding(true)}>{t("Add another")}</button>}
      </div>
      {(room.closed || room.alone) && (
        <p className="away">{t(room.closed ? "The relay has closed this table. Your receipts are still on this phone."
          : "No internet. You can still hand over the box, because the phones can read each other's codes.")}</p>
      )}
      {due && (room.alone || room.closed || room.trouble || !room.auto) && (
        <div className="away">
          <p>{room.trouble ? <>{t("The contract did not accept the last receipt.")} {known(room.trouble)}</>
            : t("Both people signed. The contract does not know yet, and this phone tells it as soon as there is internet.")}</p>
          {goAlone && <Act className="go quiet" run={async () => { goAlone(); await room.record(due); }}>{t("Send it from my own wallet")}</Act>}
        </div>
      )}
      {owner && (
        <p className={owner === me.role ? "holding mine" : "holding"}>
          <BatonArt />{owner === me.role ? t("You are responsible") : t("The {who} is responsible", { who: owner })}
        </p>
      )}
      <div className="label" ref={card}>
        <Task key={kind} me={me} room={room} scanned={scanned} used={() => setScanned(null)} />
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
  );
}

/** Pick a language, or let the phone read each screen aloud. */
function Bar({ pick, card, reading }: { pick: (l: Lang) => void; card: RefObject<HTMLElement | null>; reading: string }) {
  const { lang, t } = useWords();
  const voice = useVoice(lang);
  const [aloud, setAloud] = useState(false);
  usePageLang(lang);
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
    <div className="bar">
      <div role="group" aria-label={t("Language")}>
        {LANGS.map(([code, name]) => <button key={code} lang={code} aria-pressed={code === lang} onClick={() => pick(code)}>{name}</button>)}
      </div>
      {voice && reading && <button aria-pressed={aloud} onClick={() => setAloud(!aloud)}>{t(aloud ? "Stop reading" : "Read aloud")}</button>}
    </div>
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
