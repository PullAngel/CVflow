/**
 * App build and dev-server configuration only. Test configuration lives in
 * `vitest.config.ts`, deliberately kept as a separate file.
 *
 * The two were merged into one file at first, using `test` inside this same
 * `defineConfig`. That requires either importing `defineConfig` from
 * "vitest/config" (which pulls in whatever copy of `vite`'s types vitest
 * resolves internally — sometimes a distinct nested copy from this
 * project's own `vite`, which TypeScript then treats as an incompatible
 * type) or a triple-slash type reference to augment `UserConfig` with a
 * `test` field (whose target — "vitest" vs "vitest/config" — changed
 * between Vitest 2 and 3, so the "correct" one depends on whatever version
 * npm happens to resolve).
 *
 * Splitting into two config files sidesteps both problems permanently:
 * this file only ever needs Vite's own types, so it can never break because
 * of a Vitest version or a nested dependency resolution quirk.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Base path. Defaults to the domain root, which is what a custom domain or a
 * user/organisation GitHub Pages site needs. Project sites serve from a
 * subfolder, so build them with:
 *
 *   VITE_BASE=/cvflow/ npm run build
 *
 * The manifest reuses the same value: if `start_url` and `scope` do not match
 * where the app is actually served, the PWA installs and then opens on a
 * blank page — a failure that only shows up after installing.
 */
const base = process.env.VITE_BASE ?? "/";

/**
 * Version shown in Settings. Without it there is no way to tell, from the
 * device, which build is actually running — and a service worker can serve
 * a stale one silently, which already cost a debugging round trip chasing a
 * bug that had been fixed and deployed.
 */
const appVersion = process.env.npm_package_version ?? "dev";

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "CVFlow — Postulaciones laborales",
        short_name: "CVFlow",
        description: "Adapta tu CV a cualquier oferta laboral en menos de cinco minutos. Local, gratuito y open source.",
        lang: "es",
        display: "standalone",
        start_url: base,
        scope: base,
        // Android's share sheet can send a posting straight to the app.
        share_target: { action: base, method: "GET", params: { title: "title", text: "text", url: "url" } },
        id: base,
        background_color: "#f4f6f8",
        theme_color: "#ffffff",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The app shell works fully offline; only AI calls need network.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // pdfmake chunk
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  build: {
    target: "es2020",
    rollupOptions: {
      output: {
        // Heavy exporters stay out of the critical path (mid-range Android).
        manualChunks: {
          pdf: ["pdfmake"],
          docx: ["docx"],
        },
      },
    },
  },
});
