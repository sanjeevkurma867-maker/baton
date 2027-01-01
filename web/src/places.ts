// Where somebody was on each page they opened. Going back leads to the same place, as on any good website, even if
// the page first has to ask the blockchain what to show.
import type { MouseEvent } from "react";

const KEY = "baton:places";
/** What people do when they want to move by themselves. */
const MOVES = ["wheel", "touchstart", "pointerdown", "keydown"];
/** What we write into an entry of the browser's history: its name, and the page whose link led here. */
type Entry = { place?: string; from?: string } | null;
const entry = () => history.state as Entry;

let places: Record<string, number> = {};
try { places = JSON.parse(sessionStorage.getItem(KEY) ?? "{}"); } catch { /* Somebody blocked the storage. */ }
let here = "";
let page: string | undefined;
/** Where to go on the page that is just opening, or null if somebody is there. */
let goal: number | null = 0;
let stop = () => {};
/** Somebody leaves. Until they have been led to their place, the old one stays. */
const leave = () => { if (goal === null) places[here] = Math.round(scrollY); };

/** Another page opens. Says whether somebody came back to it. */
export function arrive(): boolean {
  leave();
  stop();
  history.scrollRestoration = "manual"; // Safari forgets it with every new page.
  const known = entry()?.place;
  here = known ?? `${Date.now()}.${Math.random()}`;
  if (!known) history.replaceState({ place: here, from: page } satisfies Entry, "");
  page = location.hash || "#/";
  // A story starts again from the beginning.
  goal = (!page.startsWith("#/play/") && places[here]) || null;
  if (!goal) window.scrollTo({ top: 0, behavior: "instant" });
  return !!known;
}

/** The page is on the screen. If somebody came back, it goes to their place as soon as it is long enough, unless they
 *  move first. */
export function settle() {
  if (goal === null) return;
  const to = goal, end = performance.now() + 6_000;
  let frame = 0;
  stop = () => {
    goal = null;
    cancelAnimationFrame(frame);
    for (const m of MOVES) removeEventListener(m, stop);
    stop = () => {};
  };
  for (const m of MOVES) addEventListener(m, stop, { passive: true });
  const go = () => {
    if (document.documentElement.scrollHeight - innerHeight >= to - 1) window.scrollTo({ top: to, behavior: "instant" });
    else if (performance.now() < end) return void (frame = requestAnimationFrame(go));
    stop();
  };
  go();
}

/** The page whose link led here. */
export const cameFrom = () => entry()?.from;
/** For a link that says "back": the page before, just as it was, if that is the page the link leads to. */
export const backTo = (e: MouseEvent<HTMLAnchorElement>) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || entry()?.from !== e.currentTarget.hash) return;
  e.preventDefault();
  history.back();
};

// A phone may end a page that is out of sight, without another word.
for (const end of ["pagehide", "visibilitychange"]) addEventListener(end, () => {
  leave();
  try { sessionStorage.setItem(KEY, JSON.stringify(places)); } catch { /* Then a page that loads again begins at its top. */ }
});
arrive();
