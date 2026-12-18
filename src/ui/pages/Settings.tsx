import { useEffect, useRef, useState } from "react";
import { ask } from "../dialog";
import { ClaudeEngineCard } from "../components/ClaudeEngine";
import { YourDataCard } from "../components/YourData";
import { RestorePoints } from "../components/RestorePoints";
import { WritingStylesCard } from "../components/WritingStyles";
import { useApp } from "../../state/store";
import { Field } from "../components/shared";
import { providers, getProvider, pickDefaultModel, connectionTestRequest } from "../../core/ai/providers";
import { downloadBackup, importBackup } from "../../core/storage/backup";
import { AIProviderError } from "../../core/ai/AIProvider";
import type { AIModelInfo } from "../../core/domain/model";

export function SettingsPage() {
  const settings = useApp((s) => s.settings);
  const hasData = useApp((s) => s.profiles.length > 0 || s.base.experiences.length > 0);
  const setSettings = useApp((s) => s.setSettings);
  const init = useApp((s) => s.init);
  const loadDemo = useApp((s) => s.loadDemo);
  const removeDemo = useApp((s) => s.removeDemo);
  const wipeEverything = useApp((s) => s.wipeEverything);
  const provider = getProvider(settings.aiProviderId);
  const apiKey = settings.apiKeys[provider.meta.id] ?? "";
  const models: AIModelInfo[] = settings.discoveredModels[provider.meta.id] ?? [];
  const favorite = settings.favoriteModels[provider.meta.id] ?? "";

  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState("");
  const [discoverState, setDiscoverState] = useState<"idle" | "loading" | "error">("idle");
  const [discoverError, setDiscoverError] = useState("");
  const [testMsg, setTestMsg] = useState("");
  const [testing, setTesting] = useState(false);

  /**
   * Model Discovery. Queries the vendor for models available to this key,
   * caches them, and — to keep the 5-minute goal — auto-selects a sensible
   * favorite when none is set (the user can change it right below).
   */
  const discover = async () => {
    // Read the freshest state directly from the store: the API key may have
    // been edited while a previous discovery was in flight.
    const key = useApp.getState().settings.apiKeys[provider.meta.id] ?? "";
    if (!key) return;
    setDiscoverState("loading");
    setDiscoverError("");
    try {
      const found = await provider.listModels(key);
      const current = useApp.getState().settings;
      const prevFavorite = current.favoriteModels[provider.meta.id] ?? "";
      const autoPick =
        found.some((m) => m.id === prevFavorite) ? prevFavorite : pickDefaultModel(found);
      await setSettings({
        ...current,
        discoveredModels: { ...current.discoveredModels, [provider.meta.id]: found },
        favoriteModels: { ...current.favoriteModels, [provider.meta.id]: autoPick },
      });
      setDiscoverState("idle");
    } catch (e) {
      setDiscoverState("error");
      setDiscoverError(e instanceof AIProviderError ? e.message : "No se pudieron obtener los modelos.");
    }
  };

  // Auto-discovery on entering Settings with a saved key but no model list
  // (first run, or after a retired model invalidated the cache). Typing the
  // key does NOT trigger this — discovery fires on field blur instead.
  useEffect(() => {
    if (apiKey && models.length === 0) void discover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider.meta.id]);

  const setKey = (value: string) =>
    void setSettings({ ...settings, apiKeys: { ...settings.apiKeys, [provider.meta.id]: value } });

  const setFavorite = (modelId: string) =>
    void setSettings({ ...settings, favoriteModels: { ...settings.favoriteModels, [provider.meta.id]: modelId } });

  const testConnection = async () => {
    setTesting(true);
    setTestMsg("");
    try {
      await provider.complete(connectionTestRequest(), { apiKey, model: favorite });
      setTestMsg("✓ Conexión correcta.");
    } catch (e) {
      setTestMsg(e instanceof Error ? e.message : "Error de conexión.");
    } finally {
      setTesting(false);
    }
  };

  const onImportFile = async (file: File) => {
    if (!(await ask("Importar reemplazará tu experiencia, perfiles y versiones actuales por los del respaldo. ¿Continuar?"))) return;
    const result = await importBackup(await file.text());
    setImportMsg(result.ok ? "✓ Respaldo importado correctamente." : result.error);
    if (result.ok) await init();
  };

  return (
    <div>
      <h1>Ajustes</h1>

      {provider.meta.requiresKey ? (
      <div className="card">
        <h2>Proveedor de IA</h2>
        <label className="field"><span>Proveedor</span>
          <select value={settings.aiProviderId}
            onChange={(e) => void setSettings({ ...settings, aiProviderId: e.target.value })}>
            {Object.values(providers).map((p) => (
              <option key={p.meta.id} value={p.meta.id}>{p.meta.label}</option>
            ))}
          </select>
        </label>

        {provider.meta.requiresKey && (
          <>
            <Field label="API key" type="password" value={apiKey} onChange={setKey}
              onBlur={() => { if (models.length === 0) void discover(); }} />
            <p className="muted small">
              Obtén una gratis en <a href={provider.meta.keyHelpUrl} target="_blank" rel="noreferrer">{provider.meta.keyHelpUrl}</a>.
              Se guarda únicamente en este dispositivo y solo viaja en tus llamadas directas al proveedor.
            </p>
          </>
        )}

        <div className="spread" style={{ marginTop: 4 }}>
          <h3>Modelo</h3>
          <button className="btn ghost" onClick={() => void discover()} disabled={!apiKey || discoverState === "loading"}>
            {discoverState === "loading" ? "Buscando…" : models.length ? "Actualizar lista" : "Detectar modelos"}
          </button>
        </div>
        <p className="muted small">
          La lista se obtiene automáticamente de tu cuenta de Google (solo modelos compatibles con generación de texto).
          Nada está fijado en el código: si Google retira un modelo, CVFlow lo detecta y te pedirá elegir otro.
        </p>

        {discoverState === "error" && <p className="error">{discoverError}</p>}
        {!apiKey && <p className="muted small">Ingresa tu API key para detectar los modelos disponibles.</p>}

        {models.length > 0 && (
          <label className="field"><span>Modelo favorito ({models.length} disponibles)</span>
            <select value={favorite} onChange={(e) => setFavorite(e.target.value)}>
              {!favorite && <option value="">— Elige un modelo —</option>}
              {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        )}

        <div className="row">
          <button className="btn" onClick={testConnection} disabled={testing || !apiKey || !favorite}>
            {testing ? "Probando…" : "Probar conexión"}
          </button>
          {testMsg && <span className={testMsg.startsWith("✓") ? "muted small" : "error"} role="status">{testMsg}</span>}
        </div>
      </div>

      ) : (
        <ClaudeEngineCard />
      )}

      <div className="card">
        <h2>Revisión de cambios</h2>
        <label className="row" style={{ cursor: "pointer" }}>
          <input
            type="checkbox"
            style={{ width: "auto" }}
            checked={settings.reviewAllProposals}
            onChange={(e) => void setSettings({ ...settings, reviewAllProposals: e.target.checked })}
          />
          <span>Revisar manualmente todos los cambios</span>
        </label>
        <p className="muted small">
          Por defecto, los cambios que solo reordenan (habilidades o secciones) llegan ya aceptados:
          no alteran ningún dato, siguen visibles y puedes revertirlos con un toque. Activa esta opción
          si prefieres aprobar cada cambio a mano.
        </p>
      </div>

      <WritingStylesCard />

      <div className="card">
        <h2>Modo demo</h2>
        {settings.demoLoaded ? (
          <>
            <p className="muted small">El perfil ficticio “Alex Rivera” está cargado. Eliminarlo borra la experiencia, los perfiles y las versiones demo (tu API key se conserva).</p>
            <button className="btn danger" onClick={() => { void ask("¿Eliminar los datos demo y comenzar desde cero?").then((ok) => { if (ok) void removeDemo(); }); }}>
              Eliminar datos demo
            </button>
          </>
        ) : (
          <>
            <p className="muted small">Carga una experiencia ficticia completa y dos perfiles listos para probar todo el flujo.</p>
            <button className="btn" onClick={() => void loadDemo()}
              disabled={hasData}>
              Cargar modo demo
            </button>
            {hasData && (
              <p className="muted small" style={{ marginTop: 6 }}>Disponible solo con la app vacía, para no pisar tus datos reales.</p>
            )}
          </>
        )}
      </div>

      <YourDataCard />
      <RestorePoints />

      <div className="card">
        <h2>Respaldos</h2>
        <p className="muted small">Exporta toda tu información (base, perfiles y versiones) como un archivo JSON. Las API keys nunca se incluyen.</p>
        <div className="row">
          <button className="btn" onClick={() => void downloadBackup().catch((e: Error) => setImportMsg(e.message))}>Exportar respaldo</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Importar respaldo</button>
          <input ref={fileRef} type="file" accept="application/json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f); e.target.value = ""; }} />
        </div>
        {importMsg && <p className={importMsg.startsWith("✓") ? "muted small" : "error"} role="status" style={{ marginTop: 8 }}>{importMsg}</p>}
      </div>

      <div className="card">
        <h2>Privacidad</h2>
        <p className="muted small">
          Todo se almacena localmente en tu dispositivo (IndexedDB). No existe servidor de CVFlow.
          Al usar la IA solo se envía el contexto mínimo: nunca tu nombre, teléfono, email, expectativa salarial ni notas privadas.
        </p>
        <button className="btn danger" onClick={() => { void ask("Esto borra TODA la información de CVFlow: tu CV, perfiles, postulaciones y versiones, en este dispositivo y en tu copia en la cuenta si la hay. No se puede deshacer. ¿Continuar?").then((ok) => { if (ok) void wipeEverything(); }); }}>
          Borrar todos los datos
        </button>
      </div>

      <p className="muted small">
        CVFlow v{__APP_VERSION__} · Si acabas de actualizar y sigues viendo el
        comportamiento anterior, recarga la página: la versión aquí indicada es
        la que está corriendo realmente en este dispositivo.
      </p>
    </div>
  );
}
