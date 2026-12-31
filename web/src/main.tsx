import "@fontsource-variable/anek-latin/wght.css";
import "@fontsource-variable/anek-telugu/wght.css";
import "@fontsource-variable/anek-devanagari/wght.css";
import "./look/base.css";
import "./look/frame.css";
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

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// From the second visit on, the app opens without internet. Only the finished build has this worker.
if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
