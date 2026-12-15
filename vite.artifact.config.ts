/**
 * Build of the Claude artifact: `npm run build:artifact` → `dist-artifact/`.
 *
 * Files are served from the artifact's own folder, so paths are relative. No
 * service worker or manifest: the sandboxed frame refuses the first and has no
 * use for the second. Heavy exporters stay as separate chunks, loaded on use.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "artifact",
  base: "./",
  publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(`${process.env.npm_package_version ?? "dev"}-artifact`) },
  plugins: [react()],
  build: {
    outDir: "../dist-artifact",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: { output: { manualChunks: { pdf: ["pdfmake"], docx: ["docx"] } } },
  },
  server: { port: 5174, fs: { allow: [".."] } },
});
