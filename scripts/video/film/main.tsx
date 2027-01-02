import "@fontsource-variable/anek-latin/wght.css";
import "./film.css";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Film } from "./Film.tsx";
import { Painter, type Picture } from "./paint.ts";
import { scripts } from "./parts.tsx";
import { Story, type Facts, type Reel } from "./story.ts";
import { clamp } from "./time.ts";

const part = Number(new URLSearchParams(location.search).get("part"));
const json = async <T,>(file: string) => (await fetch(file)).json() as Promise<T>;
const [reel, facts] = await Promise.all([json<Reel>(`/reels/${part}/reel.json`), json<Facts>("/facts.json")]);
const film = new Story(reel, facts), script = scripts[part](film);
const painter = new Painter(document.querySelector("canvas")!), root = createRoot(document.getElementById("top")!);
// Letters and pictures have to be there before the first picture is taken.
await Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 40px "Anek Latin Variable"`)));
const art = ["shop", "warehouse", "van", "house", "parcel-closed", "parcel-closed-half"].map((name) => Object.assign(new Image(), { src: `/art/${name}.webp` }));
await Promise.all(art.map((i) => i.decode()));

/** Shows one moment of the film. It is complete when this is done. */
const seek = async (t: number) => {
  const there = script.site?.(t) ?? 0, panes = script.panes?.(t) ?? (there > 0.002 ? [film.window(t, there)] : []);
  const picture: Picture = { t, shots: script.shots?.(t) ?? [], panes, top: clamp(t * 2) * (script.edges?.(t) ?? 1), bottom: script.edges?.(t) ?? 1 };
  await painter.load(picture);
  flushSync(() => root.render(<Film film={film} script={script} t={t} panes={panes} />));
  painter.paint(picture);
  await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode())));
};
Object.assign(window, { seek, seconds: reel.seconds });
await seek(0);
document.documentElement.dataset.ready = "yes";
