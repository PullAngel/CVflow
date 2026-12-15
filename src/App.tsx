import { useEffect, useState } from "react";
import { useApp } from "./state/store";
import { Icon } from "./ui/components/Icons";
import { startSessionAutosave } from "./state/sessionAutosave";
import { sharedJob } from "./core/triage/triage";
import { ErrorBoundary } from "./ui/components/ErrorBoundary";
import { ask, DialogHost } from "./ui/dialog";
import { TailorPage } from "./ui/pages/Tailor";
import { BasePage } from "./ui/pages/BaseEditor";
import { ProfilesPage } from "./ui/pages/Profiles";
import { HistoryPage } from "./ui/pages/History";
import { SettingsPage } from "./ui/pages/Settings";
import { SearchPage } from "./ui/pages/Search";
import { getProvider } from "./core/ai/providers";
import { markGreeted, shouldGreet } from "./core/greeting";
import { Splash } from "./ui/components/Splash";

import { backTarget, GROUPS, groupOf, groupTarget, pushTrail, subTabs, type GroupId, type Tab } from "./core/navigation";

const safeStorage = (): Storage | undefined => { try { return localStorage; } catch { return undefined; } };
const LAST_KEY = "cvflow-subtab";
const readLast = (): Partial<Record<GroupId, Tab>> => {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") ?? {}; } catch { return {}; }
};

/**
 * A posting shared from the phone arrives in the address. Take it once and
 * clean the address, so a reload does not paste it again.
 */
async function takeSharedPosting() {
  const shared = sharedJob(window.location.search);
  if (!shared) return;
  window.history.replaceState(null, "", window.location.pathname);
  const { session, resetSession, updateSessionJob } = useApp.getState();
  const inProgress = session.step !== "input";
  if (inProgress && !(await ask("Tienes una postulación en curso. ¿Reemplazarla por el aviso compartido?"))) return;
  if (inProgress) await resetSession();
  updateSessionJob(shared);
}

export default function App() {
  // Fine-grained subscriptions: this shell only re-renders when readiness
  // changes, never when the user types into the job description.
  const ready = useApp((s) => s.ready);
  const init = useApp((s) => s.init);
  const [tab, setTab] = useState<Tab>("tailor");
  // Screens left behind, for the back arrow; kept apart from the browser's
  // history, which the app does not use.
  const [trail, setTrail] = useState<Tab[]>([]);
  const step = useApp((s) => s.session.step);
  const hasProposals = useApp((s) => s.session.proposals.length > 0);
  const setSessionStep = useApp((s) => s.setSessionStep);
  const cancelAnalysis = useApp((s) => s.cancelAnalysis);
  const navigate = (next: Tab) => {
    if (next === tab) return;
    setTrail((t) => pushTrail(t, tab));
    setTab(next);
  };
  const target = backTarget({ tab, trail, step, hasProposals });
  const goBack = () => {
    if (!target) return;
    if (target.kind === "tab") { setTrail(target.trail); setTab(target.tab); }
    else if (step === "analyzing") cancelAnalysis();
    else setSessionStep(target.step);
  };
  // The sub-tab last used inside each main tab, kept between visits.
  const [lastSub, setLastSub] = useState(readLast);
  // The welcome screen, once: the very first time this opens.
  const [greet, setGreet] = useState(() => shouldGreet(safeStorage()));
  const hasData = useApp((s) => s.profiles.length > 0 || s.base.experiences.length > 0);
  const endGreeting = () => { markGreeted(safeStorage()); setGreet(false); };
  const [startImport, setStartImport] = useState(false);
  const notice = useApp((s) => s.notice);
  // The search tab needs an engine that can browse; others never see it.
  const canSearch = useApp((s) => getProvider(s.settings.aiProviderId).meta.capabilities.webSearch);

  useEffect(() => {
    setLastSub((prev) => {
      const g = groupOf(tab);
      if (prev[g.id] === tab) return prev;
      const next = { ...prev, [g.id]: tab };
      try { localStorage.setItem(LAST_KEY, JSON.stringify(next)); } catch { /* the app works without remembering */ }
      return next;
    });
  }, [tab]);

  useEffect(() => {
    let current = true;
    // Only after loading: a session restored later would overwrite it.
    void init().then(() => { if (current) void takeSharedPosting(); });
    const stop = startSessionAutosave();
    return () => { current = false; stop(); };
  }, [init]);

  // Someone who already has data here has seen CVFlow: no welcome, just mark it.
  useEffect(() => { if (ready && hasData && greet) endGreeting(); }, [ready, hasData, greet]);

  // One splash element in one place, so it does not restart when loading finishes.
  const splash = greet && !(ready && hasData) ? <Splash onDone={endGreeting} /> : null;
  if (!ready) return <>{null}{splash}</>;

  return (
    <>
    <div className="shell">
      <nav className="tabbar" aria-label="Navegación principal">
        <div className="brand">CVFlow</div>
        {GROUPS.map((g) => (
          <button
            key={g.id}
            className={groupOf(tab).id === g.id ? "active" : ""}
            aria-current={groupOf(tab).id === g.id ? "page" : undefined}
            onClick={() => navigate(groupTarget(g, lastSub, canSearch))}
          >
            <Icon name={g.icon} />
            <span>{g.label}</span>
          </button>
        ))}
      </nav>
      {target && (
        <button className="back-btn" aria-label="Volver" title="Volver" onClick={goBack}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <main className={`shell-main${target ? " has-back" : ""}`} key={tab}>
        {notice && <div className="card" role="status"><p className="small">{notice}</p></div>}
        {subTabs(groupOf(tab), canSearch).length > 1 && (
          <div className="row subtabs" role="tablist" aria-label={groupOf(tab).label}>
            {subTabs(groupOf(tab), canSearch).map((t) => (
              <button key={t.tab} role="tab" aria-selected={tab === t.tab} className={`btn ${tab === t.tab ? "primary" : "ghost"}`} onClick={() => navigate(t.tab)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
        {/* Per-page boundaries: a crash in one view leaves the rest usable. */}
        {tab === "tailor" && (
          <ErrorBoundary label="Adaptar"><TailorPage onOpenSettings={() => navigate("settings")} onOpenBase={() => navigate("base")}
            onImportCv={() => { setStartImport(true); navigate("base"); }} /></ErrorBoundary>
        )}
        {tab === "search" && <ErrorBoundary label="Buscar"><SearchPage onAdapt={() => navigate("tailor")} /></ErrorBoundary>}
        {tab === "base" && <ErrorBoundary label="Base"><BasePage startImport={startImport} onImportClosed={() => setStartImport(false)}
            onOpenSettings={() => { setStartImport(false); navigate("settings"); }} /></ErrorBoundary>}
        {tab === "profiles" && <ErrorBoundary label="Perfiles"><ProfilesPage /></ErrorBoundary>}
        {tab === "history" && (
          <ErrorBoundary label="Historial"><HistoryPage onRestore={() => navigate("tailor")} /></ErrorBoundary>
        )}
        {tab === "settings" && <ErrorBoundary label="Ajustes"><SettingsPage /></ErrorBoundary>}
      </main>
      <DialogHost />
    </div>
    {splash}
    </>
  );
}
