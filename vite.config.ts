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

export default defineConfig({
  base: "./", // works at username.github.io/anything and on a custom domain
  plugins: [react(), policy],
  build: { target: "es2022", chunkSizeWarningLimit: 2500 },
});
