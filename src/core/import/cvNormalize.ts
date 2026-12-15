/**
 * Makes sense of what Claude returns for a CV before it is validated.
 *
 * The prompt fixes the English keys, but a model reading a Spanish CV likes to
 * answer in kind ("experiencia", "puesto", "empresa"), nest everything under
 * "cv", or give dates as "Oct. 2023 - Actualidad". Validating that strictly
 * discarded it all and the import found nothing. Here keys are matched
 * without accents or case, dates become YYYY-MM, and entries that landed in
 * the wrong section move to the right one.
 *
 * Nothing is invented: only what the reply says is moved or reshaped.
 */
type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const fold = (x: unknown) => String(x ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

const str = (x: unknown): string =>
  x == null ? ""
    : Array.isArray(x) ? x.map(str).filter(Boolean).join(", ")
      : isObj(x) ? Object.values(x).map(str).filter(Boolean).join(" · ")
        : String(x).trim();

const list = (x: unknown): string[] =>
  x == null ? []
    : Array.isArray(x) ? x.map(str).filter(Boolean)
      : typeof x === "string" ? x.split(/\n|•|·|;|\|/).map((s) => s.replace(/^[\s\-–*]+/, "").trim()).filter(Boolean)
        : [str(x)].filter(Boolean);

/** First present value among the given key names, ignoring accents, case and separators. */
function pick(o: unknown, names: string[]): unknown {
  if (!isObj(o)) return undefined;
  const folded: Obj = {};
  for (const k of Object.keys(o)) folded[fold(k)] = o[k];
  for (const n of names) {
    const v = folded[fold(n)];
    if (v != null && v !== "") return v;
  }
  return undefined;
}

const MONTHS: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};
const NOW = /actual|presente|present|current|hoy|today|curso|now/i;

function toDate(x: unknown): string {
  const s = str(x);
  if (!s || NOW.test(s)) return "";
  let m = /((?:19|20)\d{2})[-/.](\d{1,2})\b/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = /\b(\d{1,2})[-/.]((?:19|20)\d{2})\b/.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, "0")}`;
  const y = /((?:19|20)\d{2})/.exec(s);
  if (!y) return "";
  const before = fold(s.slice(0, y.index)).slice(-10);
  for (const [k, v] of Object.entries(MONTHS)) {
    if (new RegExp(`${k}[a-z]*$`).test(before)) return `${y[1]}-${String(v).padStart(2, "0")}`;
  }
  return y[1];
}

function toRange(x: unknown): [string, string] {
  const s = str(x);
  if (!s) return ["", ""];
  const parts = s.split(/\s+(?:-|–|—|a|al|hasta|to)\s+|\s*[–—]\s*|(?<=\d)\s*-\s*(?=[A-Za-zÁ-ú]|\d)/);
  return parts.length > 1 ? [toDate(parts[0]), toDate(parts.slice(1).join(" "))] : [toDate(s), ""];
}

const lastYear = (x: unknown) => /((?:19|20)\d{2})(?!.*(?:19|20)\d{2})/.exec(str(x))?.[1] ?? "";

function datesOf(o: Obj): [string, string] {
  const a = pick(o, ["startDate", "start", "inicio", "desde", "fechaInicio", "from", "fechaDeInicio"]);
  const b = pick(o, ["endDate", "end", "fin", "hasta", "fechaFin", "to", "fechaDeFin", "finalizacion"]);
  const range = pick(o, ["dates", "fechas", "periodo", "period", "fecha", "date", "duracion", "years", "anos"]);
  if (range != null && a == null && b == null) return toRange(range);
  return [toDate(a), toDate(b)];
}

const LEVELS: Record<string, RegExp> = {
  native: /nativ|materna|native|mother/,
  fluent: /fluid|fluent|bilingu|c2/,
  advanced: /avanzad|advanced|c1/,
  intermediate: /intermed|b1|b2|upper|medio/,
  basic: /basic|basico|elemental|a1|a2|principiante|beginner/,
};
const STATES: Record<string, RegExp> = {
  completed: /complet|recibid|graduad|egresad|finaliz|termin/,
  "in-progress": /curso|cursando|actual|present|progress|ongoing/,
  incomplete: /incomplet|sin terminar|inconclus|trunc|abandon|cursados/,
};
function enumOf(map: Record<string, RegExp>, x: unknown, fallback: string): string {
  const text = str(x);
  const s = `${fold(text)} ${text.toLowerCase()}`;
  for (const [k, re] of Object.entries(map)) if (k === text || re.test(s)) return k;
  return fallback;
}

const CERT_LIKE = /certific|certified|certificate/i;
const COURSE_LIKE = /curso|course|bootcamp|taller|workshop|cs50|learn|capacitaci|introducci|wargame|mentor|academy|crehana|udemy|coursera|platzi/i;
const DEGREE_LIKE = /tecnicatura|licenciatura|ingenier|universidad|university|grado|bachiller|secundari|carrera|maestr|master|doctor|t[eé]cnic[oa] superior|profesorado|diplomatura|ifts|instituto|college/i;
const ACTIVITY_LIKE = /conferenc|ekoparty|meetup|voluntari|ctf|comunidad|asistente|hackat|wargame|bandit/i;

export function normalizeExtracted(raw: unknown): Obj {
  const canonical = isObj(raw) && Array.isArray(raw.experiences) && Array.isArray(raw.education);
  let o: unknown = Array.isArray(raw) ? { experiences: raw } : raw;
  if (!isObj(o)) return {};
  // Replies wrapped as { cv: {...} } or { datos: {...} }.
  for (let i = 0; i < 3; i++) {
    const keys = Object.keys(o as Obj);
    const only = keys.length === 1 ? (o as Obj)[keys[0]] : undefined;
    if (keys.length === 1 && isObj(only)) { o = only; continue; }
    const wrapped = pick(o, ["cv", "curriculum", "resume", "data", "datos"]);
    if (isObj(wrapped) && !pick(o, ["experiences", "experience", "experiencia"])) { o = wrapped; continue; }
    break;
  }
  const root = o as Obj;
  const personal = pick(root, ["personal", "datosPersonales", "contacto", "contact", "personalInfo", "perfil"]);
  const P: Obj = isObj(personal) ? personal : {};
  const items = (names: string[]): unknown[] => {
    const v = pick(root, names);
    if (v == null) return [];
    if (Array.isArray(v)) return v;
    if (isObj(v)) {
      return Object.entries(v).flatMap(([group, x]) =>
        Array.isArray(x) ? x.map((i) => (isObj(i) ? i : { name: i, group })) : [isObj(x) ? x : { name: x, group }]);
    }
    return [v];
  };

  const out: Obj = {
    headline: str(pick(root, ["headline", "titular", "titulo", "title", "rol", "puesto"]) ?? pick(P, ["headline", "titular", "titulo", "title"])),
    summary: str(pick(root, ["summary", "resumen", "perfil", "perfilProfesional", "acercaDe", "about", "extracto", "objetivo"]) ?? pick(P, ["summary", "resumen"])),
    location: str(pick(root, ["location", "ubicacion", "ciudad", "lugar"]) ?? pick(P, ["location", "ubicacion", "ciudad"])),
  };
  const profile = pick(root, ["perfil"]);
  if (isObj(profile)) out.summary = str(pick(profile, ["summary", "resumen", "texto", "descripcion"]));

  out.experiences = items(["experiences", "experience", "experiencia", "experiencias", "experienciaProfesional", "experienciaLaboral", "workExperience", "work", "trabajos", "empleos", "antecedentesLaborales", "historialLaboral", "jobs", "positions"])
    .map((x) => {
      const e: Obj = isObj(x) ? x : { role: x };
      const [startDate, endDate] = datesOf(e);
      return {
        role: str(pick(e, ["role", "puesto", "cargo", "position", "title", "titulo", "rol", "jobTitle"])),
        company: str(pick(e, ["company", "empresa", "employer", "organizacion", "organization", "compania", "cliente", "lugar"])),
        location: str(pick(e, ["location", "ubicacion", "modalidad", "lugar", "ciudad"])),
        startDate, endDate,
        summary: str(pick(e, ["summary", "resumen", "descripcion", "description"])),
        achievements: list(pick(e, ["achievements", "logros", "responsabilidades", "responsibilities", "tareas", "funciones", "bullets", "highlights", "detalles", "items"])),
        technologies: list(pick(e, ["technologies", "tecnologias", "herramientas", "tools", "stack", "skills"])),
      };
    });

  out.projects = items(["projects", "proyectos", "proyectosDestacados", "proyectosPersonales", "portfolio", "portafolio"])
    .map((x) => isObj(x)
      ? {
        name: str(pick(x, ["name", "nombre", "titulo", "title", "proyecto"])),
        role: str(pick(x, ["role", "rol"])),
        description: str(pick(x, ["description", "descripcion", "detalle", "summary", "resumen"])),
        technologies: list(pick(x, ["technologies", "tecnologias", "stack", "herramientas", "tools"])),
      }
      : { name: str(x), role: "", description: "", technologies: [] });

  // Education, courses, certifications and activities: the reply often mixes
  // them, so each entry is placed by what it says.
  const education: Obj[] = [], courses: Obj[] = [], certifications: Obj[] = [], activities: Obj[] = [];
  const mixed: [unknown, string][] = [
    ...items(["education", "educacion", "formacion", "formacionAcademica", "estudios", "educacionYFormacion", "formacionPracticaYComunidad", "formacionYCursos", "academic"]).map((x): [unknown, string] => [x, "edu"]),
    ...items(["courses", "cursos", "capacitaciones", "formacionComplementaria", "cursosYCertificaciones", "training"]).map((x): [unknown, string] => [x, "course"]),
    ...items(["certifications", "certificaciones", "certificados", "certificates"]).map((x): [unknown, string] => [x, "cert"]),
    ...items(["activities", "actividades", "comunidad", "practicaYComunidad", "practica", "eventos", "voluntariado", "ctf", "logrosYComunidad"]).map((x): [unknown, string] => [x, "act"]),
  ];
  for (const [raw0, hint] of mixed) {
    const e: Obj = isObj(raw0) ? raw0 : { name: raw0 };
    const name = str(pick(e, ["degree", "titulo", "title", "carrera", "nombre", "name", "curso", "certificacion", "programa"]));
    const inst = str(pick(e, ["institution", "institucion", "provider", "proveedor", "issuer", "emisor", "universidad", "escuela", "school", "organizacion", "plataforma", "entidad"]));
    const year = lastYear(pick(e, ["year", "ano", "anio", "fecha", "date", "periodo", "fechas", "endDate", "fin"]) ?? str(raw0));
    const detail = str(pick(e, ["detail", "detalle", "descripcion", "description", "notas"]));
    const all = [name, inst, detail].join(" ");
    let kind = hint;
    if (!canonical && (hint === "edu" || hint === "course")) {
      if (DEGREE_LIKE.test(name) || (hint === "edu" && DEGREE_LIKE.test(inst) && !COURSE_LIKE.test(name))) kind = "edu";
      else if (CERT_LIKE.test(name)) kind = "cert";
      else if (ACTIVITY_LIKE.test(all) && !COURSE_LIKE.test(name)) kind = "act";
      else if (hint === "edu" && !COURSE_LIKE.test(all)) kind = "edu";
      else kind = "course";
    }
    if (kind === "edu") {
      const [startDate, endDate] = datesOf(e);
      education.push({
        institution: inst, degree: name, field: str(pick(e, ["field", "area", "campo", "especialidad", "orientacion"])), startDate, endDate,
        status: canonical ? str(pick(e, ["status"])) : enumOf(STATES, pick(e, ["status", "estado", "situacion"]) ?? (NOW.test(all) ? "en curso" : ""), ""),
      });
    } else if (kind === "cert") certifications.push({ name, issuer: inst, year });
    else if (kind === "act") activities.push({ name: name || inst, detail: detail || (name && inst ? inst : ""), year });
    else courses.push({ name, provider: inst, year });
  }
  Object.assign(out, { education, courses, certifications, activities });

  out.languages = items(["languages", "idiomas", "lenguajes", "language"]).map((x) => {
    let e: Obj;
    if (isObj(x)) e = x;
    else { const [n, ...l] = str(x).split(/[:\-–(]/); e = { name: n, level: l.join(" ") }; }
    const level = str(pick(e, ["level", "nivel", "dominio", "proficiency"]));
    const cefr = /\b([ABC][12])\b/i.exec([level, str(pick(e, ["cefr", "mcer"]))].join(" "))?.[1] ?? "";
    return {
      name: str(pick(e, ["name", "idioma", "nombre", "language", "lengua"])),
      level: enumOf(LEVELS, level, "intermediate"), cefr: cefr.toUpperCase(),
      certification: str(pick(e, ["certification", "certificacion", "certificado"])),
    };
  });

  const CATEGORY: Record<string, RegExp> = {
    tool: /herramient|tool|software|plataform/, soft: /blanda|soft|interpersonal|competencia/,
    methodology: /metodolog|method|agile|scrum/, technical: /./,
  };
  out.skills = items(["skills", "habilidades", "conocimientos", "conocimientosTecnicos", "competencias", "aptitudes", "tecnologias", "herramientas", "technicalSkills", "hardSkills", "stack"])
    .flatMap((x): Obj[] => {
      if (!isObj(x)) return list(x).map((name) => ({ name, category: "", group: "" }));
      const group = str(pick(x, ["group", "grupo", "categoria", "category", "area", "tipo"]));
      const names = pick(x, ["items", "lista", "skills", "habilidades", "valores"]);
      if (Array.isArray(names) || (typeof names === "string" && /[·,;|]/.test(names))) {
        return list(names).map((name) => ({ name, category: enumOf(CATEGORY, group, "technical"), group }));
      }
      const own = str(pick(x, ["category"]));
      return list(pick(x, ["name", "nombre", "skill", "habilidad"])).map((name) => ({
        name, group,
        category: ["technical", "tool", "soft", "methodology"].includes(own) ? own : enumOf(CATEGORY, group, "technical"),
      }));
    })
    .filter((s) => s.name);
  return out;
}
