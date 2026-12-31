import "@fontsource-variable/anek-latin/wght.css";
import "@fontsource-variable/anek-telugu/wght.css";
import "@fontsource-variable/anek-devanagari/wght.css";
// All styles come together and in this order, so a page looks the same whichever page somebody comes from.
import "./look/base.css";
import "./look/frame.css";
import "./look/home.css";
import "./look/stage.css";
import "./look/phones.css";
import "./look/carriers.css";
import "./look/seal.css";
import "./look/how.css";
import "./look/case.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

// A page that was opened before an update may ask for a file that the new version no longer has.
// Loading it again brings the new version, and doing that once is enough.
window.addEventListener("vite:preloadError", (e) => {
  const last = Number(sessionStorage.getItem("baton:again") ?? 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem("baton:again", String(Date.now()));
  e.preventDefault();
  location.reload();
});

// Without internet some pictures stay away. An empty place looks better than a broken one, and they come back later.
// The document has to listen, because browsers never tell the window that a picture has loaded.
const pictures = (gone: boolean) => ({ target }: Event) => {
  if (!(target instanceof HTMLImageElement)) return;
  target.classList.toggle("gone", gone);
  target.classList.toggle("here", !gone);
};
document.addEventListener("error", pictures(true), true);
document.addEventListener("load", pictures(false), true);
window.addEventListener("online", () => { for (const i of document.querySelectorAll<HTMLImageElement>("img.gone")) i.src = i.getAttribute("src")!; });

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// From the second visit on, the app opens without internet. It keeps a copy of itself for that, once the page that
// somebody is waiting for is complete. Only the finished build has this worker.
const began = Date.now();
const keepCopy = () => {
  const busy = [...document.images].some((i) => i.loading !== "lazy" && !i.complete);
  if (Date.now() - began < (busy ? 20_000 : 2_000)) setTimeout(keepCopy, 500);
  else navigator.serviceWorker.register("/sw.js").catch(() => {});
};
if (import.meta.env.PROD && "serviceWorker" in navigator) keepCopy();
