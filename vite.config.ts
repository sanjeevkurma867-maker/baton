import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Writes the worker that keeps the app on the phone, with the name of every file it has to keep. */
const offline = (): Plugin => ({
  name: "offline",
  enforce: "post",
  apply: "build",
  generateBundle(_, bundle) {
    const hash = createHash("sha256");
    for (const file of Object.values(bundle)) hash.update(file.fileName).update(file.type === "chunk" ? file.code : file.source);
    const worker = readFileSync("web/src/sw.js", "utf8");
    const files = ["/", ...Object.keys(bundle).filter((f) => !f.endsWith(".html")), ...readdirSync("web/public").filter((f) => f[0] !== ".")];
    this.emitFile({
      type: "asset", fileName: "sw.js",
      source: worker.replace("__FILES__", JSON.stringify(files.map((f) => (f === "/" ? f : `/${f}`))))
        .replace("__VERSION__", JSON.stringify(hash.update(worker).digest("hex").slice(0, 12))),
    });
  },
});

export default defineConfig({
  root: "web",
  plugins: [react(), offline()],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022" },
  server: {
    port: 4601,
    proxy: { "/api": "http://127.0.0.1:4600", "/rpc": "http://127.0.0.1:4600" },
  },
});
