import { useEffect, useState } from "react";
import { useApp } from "./state/store";
import { Icon } from "./ui/components/Icons";
import { startSessionAutosave } from "./state/sessionAutosave";
import { sharedJob } from "./core/triage/triage";
import { ErrorBoundary } from "./ui/components/ErrorBoundary";
import { TailorPage } from "./ui/pages/Tailor";
import { BasePage } from "./ui/pages/BaseEditor";
import { ProfilesPage } from "./ui/pages/Profiles";
import { HistoryPage } from "./ui/pages/History";
import { SettingsPage } from "./ui/pages/Settings";

type Tab = "tailor" | "base" | "profiles" | "history" | "settings";

const TABS: { tab: Tab; label: string }[] = [
  { tab: "tailor", label: "Adaptar" },
  { tab: "base", label: "Experiencia" },
  { tab: "profiles", label: "Perfiles" },
  { tab: "history", label: "Historial" },
  { tab: "settings", label: "Ajustes" },
];

/**
 * A posting shared from the phone arrives in the address. Take it once and
 * clean the address, so a reload does not paste it again.
 */
function takeSharedPosting() {
  const shared = sharedJob(window.location.search);
  if (!shared) return;
  window.history.replaceState(null, "", window.location.pathname);
  const { session, resetSession, updateSessionJob } = useApp.getState();
  const inProgress = session.step !== "input";
  if (inProgress && !window.confirm("Tienes una postulación en curso. ¿Reemplazarla por el aviso compartido?")) return;
  void (inProgress ? resetSession() : Promise.resolve()).then(() => updateSessionJob(shared));
}

export default function App() {
  // Fine-grained subscriptions: this shell only re-renders when readiness
  // changes, never when the user types into the job description.
  const ready = useApp((s) => s.ready);
  const init = useApp((s) => s.init);
  const [tab, setTab] = useState<Tab>("tailor");
  const [startImport, setStartImport] = useState(false);

  useEffect(() => {
    let current = true;
    // Only after loading: a session restored later would overwrite it.
    void init().then(() => { if (current) takeSharedPosting(); });
    const stop = startSessionAutosave();
    return () => { current = false; stop(); };
  }, [init]);

  if (!ready) return null;

  return (
    <div className="shell">
      <nav className="tabbar" aria-label="Navegación principal">
        <div className="brand">CVFlow</div>
        {TABS.map((t) => (
          <button
            key={t.tab}
            className={tab === t.tab ? "active" : ""}
            aria-current={tab === t.tab ? "page" : undefined}
            onClick={() => setTab(t.tab)}
          >
            <Icon name={t.tab} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <main className="shell-main" key={tab}>
        {/* Per-page boundaries: a crash in one view leaves the rest usable. */}
        {tab === "tailor" && (
          <ErrorBoundary label="Adaptar"><TailorPage onOpenSettings={() => setTab("settings")} onOpenBase={() => setTab("base")}
            onImportCv={() => { setStartImport(true); setTab("base"); }} /></ErrorBoundary>
        )}
        {tab === "base" && <ErrorBoundary label="Base"><BasePage startImport={startImport} onImportClosed={() => setStartImport(false)}
            onOpenSettings={() => { setStartImport(false); setTab("settings"); }} /></ErrorBoundary>}
        {tab === "profiles" && <ErrorBoundary label="Perfiles"><ProfilesPage /></ErrorBoundary>}
        {tab === "history" && (
          <ErrorBoundary label="Historial"><HistoryPage onRestore={() => setTab("tailor")} /></ErrorBoundary>
        )}
        {tab === "settings" && <ErrorBoundary label="Ajustes"><SettingsPage /></ErrorBoundary>}
      </main>
    </div>
  );
}
