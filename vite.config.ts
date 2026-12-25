import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/* The published page may only talk to its own address. That is what makes "nothing is sent anywhere"
   something the browser enforces rather than a promise. */
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const policy: Plugin = {
  name: "content-policy",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }],
};

/* Pages worth finding. Add new ones here so they reach the sitemap. The address is only known when
   publishing, so local builds skip the file. */
const PAGES = ["", "example/"];
const sitemap: Plugin = {
  name: "sitemap",
  apply: "build",
  generateBundle() {
    const site = process.env.SITE_URL?.replace(/\/*$/, "/");
    if (!site) return;
    const urls = PAGES.map((p) => `  <url><loc>${site}${p}</loc></url>`).join("\n");
    this.emitFile({ type: "asset", fileName: "sitemap.xml", source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
  },
};

export default defineConfig({
  base: "./", // works at username.github.io/anything and on a custom domain
  plugins: [react(), policy, sitemap],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2500,
    rollupOptions: { input: ["index.html", "example/index.html"] },
  },
});
