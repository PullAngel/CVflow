/**
 * Demo mode — a complete fictional professional base ("Alex Rivera", QA
 * Engineer) plus two ready-made profiles, so anyone can try the full flow
 * seconds after cloning. One click in Settings removes everything.
 */
import {
  id, ProfessionalBaseSchema, ProfileSchema,
  type ProfessionalBase, type Profile,
} from "../domain/model";

export function buildDemoBase(): ProfessionalBase {
  return ProfessionalBaseSchema.parse({
    personal: {
      fullName: "Alex Rivera",
      headline: "QA Engineer · Automatización · SQL",
      email: "alex.rivera.qa@example.com",
      phone: "+54 9 11 5555 0000",
      location: "Buenos Aires, Argentina (remoto)",
      summary:
        "QA Engineer con 5 años de experiencia en pruebas manuales y automatizadas para productos web y mobile. Especialista en diseño de planes de prueba, automatización con Playwright y validación de datos con SQL. Enfocado en prevenir defectos temprano y en métricas de calidad accionables.",
      links: [
        { id: id(), label: "LinkedIn", url: "https://linkedin.com/in/alexrivera-demo", kind: "linkedin" },
        { id: id(), label: "GitHub", url: "https://github.com/alexrivera-demo", kind: "github" },
      ],
    },
    experiences: [
      {
        id: id(), role: "QA Engineer Ssr", company: "Nubetech SA", location: "Remoto",
        startDate: "2023-03", endDate: null,
        summary: "Calidad end-to-end de una plataforma fintech B2B con más de 40.000 usuarios activos.",
        achievements: [
          { id: id(), text: "Reduje el tiempo de regresión de 3 días a 6 horas automatizando 220 casos críticos con Playwright y TypeScript.", tags: ["automation"] },
          { id: id(), text: "Detecté un 35% más de defectos pre-release al introducir pruebas exploratorias basadas en riesgo.", tags: [] },
          { id: id(), text: "Diseñé consultas SQL de validación de datos que evitaron 3 incidentes de facturación en producción.", tags: ["sql"] },
        ],
        technologies: ["Playwright", "TypeScript", "SQL", "PostgreSQL", "Jira", "GitHub Actions", "Postman"],
        tags: ["qa", "automation"],
      },
      {
        id: id(), role: "QA Analyst", company: "Retail Andino", location: "Buenos Aires",
        startDate: "2021-01", endDate: "2023-02",
        summary: "Pruebas funcionales del e-commerce y del sistema de stock en tiendas físicas.",
        achievements: [
          { id: id(), text: "Ejecuté y documenté más de 1.500 casos de prueba por ciclo de release en TestRail.", tags: [] },
          { id: id(), text: "Coordiné UAT con 12 usuarios de negocio, reduciendo retrabajos post-lanzamiento un 25%.", tags: [] },
        ],
        technologies: ["TestRail", "Postman", "MySQL", "Trello"],
        tags: ["qa", "retail"],
      },
      {
        id: id(), role: "Vendedor y referente de sucursal", company: "Tiendas Sur", location: "Buenos Aires",
        startDate: "2018-06", endDate: "2020-12",
        summary: "Atención al cliente, manejo de caja y capacitación de nuevos ingresos en una cadena de retail.",
        achievements: [
          { id: id(), text: "Capacité a 15 nuevos empleados en procesos de caja y atención, con la mejor tasa de retención de la zona.", tags: ["retail"] },
        ],
        technologies: [],
        tags: ["retail"],
      },
    ],
    projects: [
      {
        id: id(), name: "qa-toolkit", role: "Autor",
        url: "https://github.com/alexrivera-demo/qa-toolkit",
        description: "Colección open source de utilidades para generar datos de prueba y reportes de cobertura funcional.",
        technologies: ["TypeScript", "Node.js"], tags: ["automation"],
      },
    ],
    education: [
      {
        id: id(), institution: "Universidad Tecnológica Nacional", degree: "Tecnicatura Universitaria en Programación",
        field: "", startDate: "2019", endDate: "2021", notes: "",
      },
    ],
    courses: [
      { id: id(), name: "SQL para análisis de datos", provider: "Platzi", year: "2023", url: "", tags: ["sql"] },
      { id: id(), name: "Fundamentos de Ciberseguridad", provider: "Cisco Networking Academy", year: "2024", url: "", tags: ["security"] },
    ],
    certifications: [
      { id: id(), name: "ISTQB Certified Tester — Foundation Level", issuer: "ISTQB", year: "2022", credentialId: "", url: "", tags: ["qa"] },
    ],
    languages: [
      { id: id(), name: "Español", level: "native" },
      { id: id(), name: "Inglés", level: "advanced" },
    ],
    skills: [
      { id: id(), name: "Playwright", category: "tool", level: "advanced", years: 2, tags: [] },
      { id: id(), name: "Postman", category: "tool", level: "advanced", years: 4, tags: [] },
      { id: id(), name: "SQL", category: "technical", level: "advanced", years: 4, tags: [] },
      { id: id(), name: "TypeScript", category: "technical", level: "intermediate", years: 2, tags: [] },
      { id: id(), name: "Testing exploratorio", category: "methodology", level: "expert", years: 5, tags: [] },
      { id: id(), name: "Scrum", category: "methodology", level: "advanced", years: 5, tags: [] },
      { id: id(), name: "Comunicación con stakeholders", category: "soft", tags: [] },
      { id: id(), name: "Atención al detalle", category: "soft", tags: [] },
      { id: id(), name: "Jira", category: "tool", level: "advanced", years: 5, tags: [] },
      { id: id(), name: "Git", category: "tool", level: "intermediate", years: 3, tags: [] },
    ],
    interests: ["Calidad de software", "Ciberseguridad", "Automatización"],
    availability: "Inmediata · Full-time remoto",
    salary: { amount: "", currency: "USD", period: "month", notes: "" },
    notes: "Nota privada de ejemplo: esta información nunca se envía a la IA.",
  });
}

export function buildDemoProfiles(): Profile[] {
  const now = Date.now();
  return [
    ProfileSchema.parse({
      id: id(), name: "QA + SQL",
      description: "Roles de QA con foco en validación de datos.",
      rules: {
        language: "es", maxPages: 1,
        skillPriority: ["SQL", "Playwright", "Postman", "TypeScript"],
        tone: "neutral", creativity: 1,
      },
      overrides: [], createdAt: now, updatedAt: now,
    }),
    ProfileSchema.parse({
      id: id(), name: "QA (English)",
      description: "International QA roles, English résumé.",
      rules: {
        language: "en", maxPages: 1,
        skillPriority: ["Playwright", "TypeScript", "Postman", "SQL"],
        tone: "neutral", creativity: 1,
      },
      overrides: [], createdAt: now, updatedAt: now,
    }),
  ];
}

/* --------------------------- Telling the demo apart ------------------------ */

const SECTIONS = ["experiences", "projects", "education", "courses", "certifications", "activities", "languages", "skills"] as const;
const signatureOf = (item: Record<string, unknown>) =>
  [item.role, item.company, item.name, item.degree, item.institution].filter(Boolean).join("|").toLowerCase();

/** True while the base still carries the example person's data (alone or mixed with real data). */
export function hasDemoData(base: ProfessionalBase): boolean {
  const demo = buildDemoBase();
  if (base.personal.email && base.personal.email === demo.personal.email) return true;
  return SECTIONS.some((section) => {
    const known = new Set((demo[section] as unknown as Record<string, unknown>[]).map(signatureOf));
    return (base[section] as unknown as Record<string, unknown>[]).some((item) => known.has(signatureOf(item)));
  });
}

/** Removes only what matches the example; everything the person wrote stays. */
export function stripDemoData(base: ProfessionalBase): ProfessionalBase {
  const demo = buildDemoBase();
  const next = structuredClone(base);
  for (const section of SECTIONS) {
    const known = new Set((demo[section] as unknown as Record<string, unknown>[]).map(signatureOf));
    (next[section] as unknown as Record<string, unknown>[]) =
      (next[section] as unknown as Record<string, unknown>[]).filter((item) => !known.has(signatureOf(item)));
  }
  const p = next.personal as Record<string, unknown>;
  const d = demo.personal as Record<string, unknown>;
  for (const field of ["fullName", "headline", "email", "phone", "location", "summary"]) if (p[field] === d[field]) p[field] = "";
  next.personal.links = next.personal.links.filter((l) => !demo.personal.links.some((m) => m.url === l.url));
  return next;
}
