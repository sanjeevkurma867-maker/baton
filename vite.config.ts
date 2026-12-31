import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** The pictures that a phone shows at a door. The big ones on the other pages can wait for a signal. */
const PICTURES = ["shop", "warehouse", "van", "house", "parcel-closed"].map((name) => `art/${name}.webp`);
const KEEP = [...PICTURES, "icon.svg", "icon-192.png", "manifest.webmanifest"];

/** Writes the worker that keeps the app on the phone, with the name of every file it has to keep. */
const offline = (): Plugin => ({
  name: "offline",
  enforce: "post",
  apply: "build",
  generateBundle(_, bundle) {
    const hash = createHash("sha256");
    for (const file of Object.values(bundle)) hash.update(file.fileName).update(file.type === "chunk" ? file.code : file.source);
    const worker = readFileSync("web/src/sw.js", "utf8");
    for (const file of KEEP) hash.update(file).update(readFileSync(`web/public/${file}`));
    const files = ["/", ...Object.keys(bundle).filter((f) => !/\.(html|jpg)$/.test(f)), ...KEEP];
    this.emitFile({
      type: "asset", fileName: "sw.js",
      source: worker.replace("__FILES__", JSON.stringify(files.map((f) => (f === "/" ? f : `/${f}`))))
        .replace("__VERSION__", JSON.stringify(hash.update(worker).digest("hex").slice(0, 12))),
    });
  },
});

/** Asks for the letters together with the page, so the words do not change their shape a moment later. */
const letters = (): Plugin => ({
  name: "letters",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (_, { bundle = {} }) =>
    Object.keys(bundle).filter((f) => f.includes("anek-latin-latin-wght")).map((f) => ({
      tag: "link", injectTo: "head-prepend" as const, attrs: { rel: "preload", href: `/${f}`, as: "font", type: "font/woff2", crossorigin: "" },
    })) },
});

export default defineConfig({
  root: "web",
  plugins: [react(), offline(), letters()],
  // The server lets a page load files from itself only, so nothing may be packed into the styles.
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", assetsInlineLimit: 0 },
  server: {
    port: 4601,
    proxy: { "/api": "http://127.0.0.1:4600", "/rpc": "http://127.0.0.1:4600" },
  },
});
