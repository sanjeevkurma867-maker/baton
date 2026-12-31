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
const pictures = (gone: boolean) => (e: Event) => { if (e.target instanceof HTMLImageElement) e.target.classList.toggle("gone", gone); };
window.addEventListener("error", pictures(true), true);
window.addEventListener("load", pictures(false), true);
window.addEventListener("online", () => { for (const i of document.querySelectorAll<HTMLImageElement>("img.gone")) i.src = i.getAttribute("src")!; });

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// From the second visit on, the app opens without internet. Only the finished build has this worker.
if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
