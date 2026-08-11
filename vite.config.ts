/**
 * This file configures both the app build and the test runner in one place.
 *
 * `defineConfig` comes from "vite", not "vitest/config". The latter looks
 * more direct for typing the `test` field below, but it re-exports Vite's
 * own types through whatever copy of `vite` got resolved inside vitest's
 * own dependency tree — which npm may install as a *separate, nested* copy
 * from the top-level one (e.g. `node_modules/vitest/node_modules/vite`)
 * when versions drift slightly. TypeScript then treats structurally
 * identical types (like `Plugin<any>`) as incompatible because they come
 * from two different resolved module paths, and `vite build` fails with a
 * wall of "not assignable" errors that have nothing to do with the actual
 * configuration.
 *
 * The triple-slash reference below is Vitest's own documented fix: it
 * augments Vite's `UserConfig` with the `test` field via declaration
 * merging, so `defineConfig` from plain "vite" accepts `test` without ever
 * touching vitest's nested types.
 */
/// <reference types="vitest/config" />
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

export default defineConfig({
  base,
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
        id: base,
        background_color: "#0e1013",
        theme_color: "#0e1013",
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
  test: {
    // All tests exercise pure logic and the storage/store layers; none need
    // a DOM. Stated explicitly so the suite does not silently change
    // behaviour if Vitest's defaults move.
    environment: "node",
    include: ["src/**/*.test.ts"],
    restoreMocks: true,
  },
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
