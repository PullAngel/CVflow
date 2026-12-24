/**
 * A stand-in for the host a Claude artifact runs in, to try the page locally.
 * It answers like Claude would, records every call in `window.__calls`, and
 * keeps saved files in `window.__saved`. It checks plumbing, not model quality.
 */
(() => {
  const calls = [];
  const saved = [];
  const store = new Map();
  window.__calls = calls;
  window.__saved = saved;
  window.__store = store;

  const day = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toISOString().slice(0, 10); };
  const jobs = [
    { title: "QA Automation Ssr", company: "Acme", url: "https://empleos.test/qa-ssr", why: "Pruebas automatizadas con Postman y SQL", requirements: ["Postman", "SQL"], postedAt: day(3), status: "open" },
    { title: "QA Vencido", company: "Vieja SA", url: "https://empleos.test/vencido", why: "Pruebas manuales", requirements: [], postedAt: day(60), status: "open" },
    { title: "QA Cerrado", company: "Cerrada SA", url: "https://empleos.test/cerrado", why: "Ya no acepta postulaciones", requirements: [], postedAt: day(2), status: "closed" },
    { title: "Aviso inventado", company: "Fantasma", url: "https://no-vino.test/x", why: "x", requirements: [], postedAt: day(1), status: "open" },
  ];
  // A CV answered the way a model reading a Spanish CV tends to: its own keys, in Spanish.
  const spanishCv = { cv: {
    titular: "QA Engineer",
    experiencia: [{ puesto: "Analista QA", empresa: "Acme", periodo: "Oct. 2023 - Actualidad", logros: ["Automaticé pruebas"] }],
    formacion: [{ titulo: "Tecnicatura en Ciberseguridad", institucion: "IFTS 18", fechas: "2021 - 2024", estado: "en curso" }],
    idiomas: [{ idioma: "Inglés", nivel: "Avanzado (B2)" }],
    habilidades: { Redes: ["Wireshark", "Nmap"] },
  } };
  const offer = (extra) => JSON.stringify(Object.assign({ found: true, sourceUrl: "", title: "QA Analyst", company: "Acme", location: "Remoto", postedAt: day(2), status: "open", statusEvidence: "", text: "Buscamos QA con Postman y SQL.", pide: ["Carta de presentación"], isJobPosting: true }, extra));

  function answer(input, opts) {
    // Tailoring: a good change, one that needs the person's word and one that must be stopped.
    if (input.includes("sinRespaldo")) return { text: "[]", modelApplied: opts.model };
    if (input.includes("=== CV ACTUAL")) {
      const cv = JSON.parse(input.split("=== CV ACTUAL (resuelto desde la base) ===\n")[1].split("\n")[0]);
      const item = (cv.sections.find((s) => s.sectionId === "experience") || { items: [] }).items[0];
      const line = item && item.bullets[0];
      const change = (after, description) => ({ kind: "rewrite-item", section: "experience", itemId: item.id, description, reason: "Simulado", before: line, after, orderedList: [], answers: ["SQL"] });
      return { modelApplied: opts.model, text: JSON.stringify(line ? [change(line.replace(/\.$/, "") + " en producción.", "Una palabra dudosa"), change("Administré Kubernetes en 3 nubes.", "Un invento")] : []) };
    }
    if (input.includes("Transcribes un CV")) return { text: JSON.stringify(spanishCv) };
    if (input.includes("Traduces textos de un CV")) {
      // Plumbing only: returns each text marked, keeping its figures and names.
      const list = JSON.parse(input.split("<textos>")[1].split("</textos>")[0]);
      return { text: JSON.stringify({ items: list.map((t) => ({ n: t.n, text: "(en) " + t.text })) }) };
    }
    if (input.includes('{"summary"')) return { text: JSON.stringify({ summary: "QA Analyst con experiencia en pruebas manuales y SQL." }) };
    if (input.includes('{"short"')) return { text: JSON.stringify({ short: "Sí.", long: "Sí, según mi experiencia." }) };
    if (input.includes("Transcribe el aviso de trabajo que aparece")) return { text: offer({}) };
    if (input.includes("<direccion>")) {
      const url = input.match(/<direccion>(.*?)<\/direccion>/)[1];
      return { text: offer({}), sources: /empleos\.test|acme/.test(url) ? [{ url, title: "Aviso" }] : [] };
    }
    if (input.includes("seguimiento de sus postulaciones")) return { text: "1. Escribe un mensaje de seguimiento hoy." };
    if (input.includes("PERFILES A BUSCAR")) return { text: JSON.stringify(jobs), sources: ["qa-ssr?ref=1", "vencido", "cerrado"].map((p) => ({ url: "https://empleos.test/" + p, title: p })) };
    if (input.includes("referralMessage")) return { text: JSON.stringify({ email: { subject: "Postulación", body: "Hola, soy [Nombre]." }, coverLetter: "Carta", referralMessage: "Hola [Contacto], ¿me refieres en [Empresa]?", recruiterMessage: "Hola.", whyCompany: "Porque [Empresa]." }) };
    if (input.includes("PUESTO") || input.includes("roleTitle")) return { text: JSON.stringify({ roleTitle: "QA", requiredSkills: [], niceToHave: [], matched: ["SQL"], missing: [], questions: [], keywords: [], summary: "x" }) };
    return { text: JSON.stringify([]) };
  }

  const sample = async (input, opts) => {
    calls.push({ model: opts && opts.model, tier: opts && opts.modelTier, web: Boolean(opts && opts.webSearch), images: opts && opts.images ? opts.images.length : 0, chars: String(input).length, input: String(input) });
    return answer(String(input), opts);
  };
  sample.limits = async () => ({ webSearch: true, images: true });

  // ?sinidb simulates a frame that refuses IndexedDB; ?sinstorage removes window.storage.
  const flags = new URLSearchParams(location.search);
  if (flags.has("sinidb")) {
    Object.defineProperty(window, "indexedDB", { get() { throw new DOMException("denied", "SecurityError"); } });
  }

  // The artifact's database, in memory: ?sindb leaves it out. Docs survive in window.__db for inspection.
  const docs = new Map();
  const listeners = new Map();
  window.__db = docs;
  const snap = (path) => ({ exists: docs.has(path), data: () => docs.get(path) || {}, metadata: { fromCache: false } });
  const emit = (path) => (listeners.get(path) || new Set()).forEach((cb) => cb(snap(path)));
  const dbDoc = (path) => ({
    get: async () => snap(path),
    set: async (v) => { docs.set(path, JSON.parse(JSON.stringify(v))); emit(path); },
    delete: async () => { docs.delete(path); emit(path); },
    onSnapshot: (next) => { const set = listeners.get(path) || new Set(); listeners.set(path, set); set.add(next); setTimeout(() => next(snap(path)), 0); return () => set.delete(next); },
    collection: (name) => ({ doc: (id) => dbDoc(path + "/" + name + "/" + id) }),
  });
  window.claude = {
    use: async (name) => {
      if (name === "sample") return sample;
      if (name === "db" && !flags.has("sindb")) return { doc: dbDoc };
      if (name === "user" && !flags.has("sindb")) return { id: async () => "u1", can: async () => !flags.has("sololectura") };
      if (name === "downloads") return { save: async (r) => { saved.push({ filename: r.filename, size: r.data.size }); return { status: "saved" }; } };
      return null;
    },
  };
  // The older host's storage. The app no longer uses it (mirror.ts was deleted); kept so the harness looks like that host.
  if (!flags.has("sinstorage")) window.storage = {
    get: async (k) => (store.has(k) ? { key: k, value: store.get(k) } : null),
    set: async (k, v) => { store.set(k, v); return { key: k }; },
  };
})();
