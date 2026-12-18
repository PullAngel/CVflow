/**
 * Entry for the Claude artifact build.
 *
 * Differences from the installable app, all decided here and nowhere else:
 * Claude is the only engine, files are saved through the host's download call,
 * there is no service worker (the frame does not allow one), and storage copes
 * with a browser that refuses or forgets IndexedDB.
 *
 * The app is imported only after storage is settled: its modules open the
 * database as soon as they load.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles/global.css";
import { useOnlyProvider } from "../src/core/ai/providers";
import { createClaudeProvider, detectRuntime } from "../src/core/ai/providers/claude";
import { setFileSaver } from "../src/core/export/save";
import { makeArtifactSaver } from "../src/core/export/artifactSaver";
import { createAccountSync, type HostRuntime } from "../src/core/storage/accountSync";
import { setAccountSync } from "../src/core/storage/accountHandle";
import { PageFetchError, setPageFetcher } from "../src/core/offer/pageRead";
import { createMcpFetcher, ROUTES, type McpLike } from "../src/core/offer/mcpFetcher";

type KeyValueHost = NonNullable<Parameters<typeof createAccountSync>[0]["legacy"]>;

async function start() {
  const claude = (globalThis as { claude?: unknown }).claude;
  const hostStorage = (globalThis as { storage?: KeyValueHost }).storage;
  useOnlyProvider(createClaudeProvider(() => detectRuntime(claude)));
  setFileSaver(makeArtifactSaver(claude));

  // Opening a posting's link goes through a connector of the viewer's (capability
  // `mcp`). The namespace resolves later, or null; asking for it never blocks the boot.
  const use = (claude as { use?: (n: string) => Promise<unknown> } | undefined)?.use;
  const mcp = typeof use === "function" ? use.call(claude, "mcp").catch(() => null) : Promise.resolve(null);
  setPageFetcher({
    label: ROUTES.map((r) => r.server).join(" o "),
    async fetch(url, signal) {
      const ns = (await mcp) as McpLike | null;
      if (!ns) throw new PageFetchError("En esta vista no hay conectores disponibles.", "not-connected");
      return createMcpFetcher(ns).fetch(url, signal);
    },
  });

  const storage = await import("../src/core/storage/db");
  const backup = await import("../src/core/storage/backup");
  const persistent = await storage.canUseIndexedDB();
  if (!persistent) storage.useMemoryStorage();

  const { useApp } = await import("../src/state/store");

  // The person's data also lives in their private space of the artifact's database
  // (or, without an account, in the host's own storage). It refills an empty
  // browser and never overwrites data that is already here.
  const sync = createAccountSync({
    host: claude as HostRuntime | undefined,
    snapshot: async () => JSON.stringify(await backup.createBackup()),
    importJson: async (json) => { await backup.importBackup(json); },
    reload: () => useApp.getState().init(),
    notify: (text) => useApp.getState().setNotice(text),
    onLocalChange: (listener) => { useApp.subscribe(() => listener()); },
    legacy: hostStorage,
  });
  setAccountSync(sync);
  await sync.start();
  sync.attach();
  if (!persistent && sync.status().kind === "local" && !hostStorage) {
    useApp.getState().setNotice("Este navegador no deja guardar datos aquí: lo que cargues se pierde al cerrar. Exporta un respaldo en Ajustes antes de salir.");
  }

  const { default: App } = await import("../src/App");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
