/**
 * A realistic Professional Base with two derived profiles.
 *
 * Modelled on the shape of a real pair of CVs from one person — one QA
 * résumé in Spanish, one cybersecurity résumé in English — because that pair
 * is precisely the product thesis: two very different documents that must come
 * from one base without duplicating a single fact.
 *
 * Test data only; never shipped to users (the demo base is separate).
 *
 * PRIVACY: every name, employer, school, course and date here is invented.
 * This file lives in a public repository, so no real person's data belongs
 * here — the fixture's value is in the *structure* of the career (two very
 * different CVs from one base), not in who it describes.
 */
import { ProfessionalBaseSchema, ProfileSchema, type ProfessionalBase, type Profile } from "../../domain/model";

const ID = {
  expQa: "exp-qa",
  expRetail: "exp-retail",
  eduTecnicatura: "edu-tecnicatura",
  eduTester: "edu-tester",
  eduDesign: "edu-design",
  courseCs50: "course-cs50",
  courseDevtools: "course-devtools",
  courseIa: "course-ia",
  projKali: "proj-kali",
  skSql: "sk-sql", skPostman: "sk-postman", skJira: "sk-jira",
  skNmap: "sk-nmap", skWireshark: "sk-wireshark", skMetasploit: "sk-metasploit",
  skLinux: "sk-linux", skOwasp: "sk-owasp", skScrum: "sk-scrum", skRegression: "sk-regression",
  langEs: "lang-es", langEn: "lang-en",
} as const;

export function buildRealisticBase(): ProfessionalBase {
  return ProfessionalBaseSchema.parse({
    personal: {
      fullName: "Sam Ferreyra",
      headline: "Tester QA",
      email: "correo@ejemplo.test",       // placeholder — see PRIVACY note
      phone: "+00 000 000 0000",          // placeholder
      location: "Buenos Aires, Argentina",
      summary:
        "Tester QA manual funcional con experiencia en proyectos e-commerce bajo metodologías ágiles. " +
        "Diseño y ejecución de pruebas funcionales, regresión, integración y E2E para web y mobile.",
      links: [{ id: "l1", label: "LinkedIn", url: "https://www.linkedin.com/in/ejemplo", kind: "linkedin" }],
    },
    experiences: [
      {
        id: ID.expQa,
        role: "Tester QA Manual Funcional",
        company: "Mercado Sur Digital",
        location: "Remoto",
        startDate: "2023-04",
        endDate: null,                     // current role
        summary: "Proyecto e-commerce bajo metodologías ágiles.",
        achievements: [
          { id: "a1", text: "Diseño y ejecución de más de 100 casos de prueba funcionales, exploratorias, smoke, regresión, integración y E2E.", tags: [] },
          { id: "a2", text: "Pruebas de APIs REST con Postman y validación de datos mediante SQL.", tags: [] },
          { id: "a3", text: "Análisis del comportamiento de la aplicación mediante inspección de tráfico HTTP con herramientas de desarrollador.", tags: [] },
          { id: "a4", text: "Documentación de hallazgos y gestión de incidencias en Jira y Trello.", tags: [] },
        ],
        technologies: ["Postman", "SQL", "Jira", "Trello"],
        tags: [],
      },
      {
        id: ID.expRetail,
        role: "Sub-líder de Equipo de Ventas",
        company: "Moda Andina",
        location: "Presencial",
        startDate: "2016-05",
        endDate: "2023-03",
        summary: "Retail y atención al cliente.",
        achievements: [
          { id: "a5", text: "Coordinación operativa del equipo de ventas y soporte en sistemas de gestión comercial.", tags: [] },
        ],
        technologies: ["CRM"],
        tags: [],
      },
    ],
    projects: [
      {
        id: ID.projKali,
        name: "Práctica en ciberseguridad",
        role: "",
        url: "",
        description:
          "Práctica con herramientas de Kali Linux para escaneo de red y análisis de tráfico. " +
          "Desafíos de seguridad en Linux sobre permisos de archivos y conceptos de línea de comandos.",
        technologies: ["Nmap", "Wireshark", "Metasploit", "Linux"],
        tags: [],
      },
    ],
    education: [
      { id: ID.eduTecnicatura, degree: "Tecnicatura en Redes y Ciberseguridad", institution: "Instituto Superior Técnico N.º 9", field: "", startDate: "2025", endDate: null, notes: "En curso" },
      { id: ID.eduTester, degree: "Software Tester QA", institution: "Academia QA en línea", field: "", startDate: "2022", endDate: "2022", notes: "" },
      { id: ID.eduDesign, degree: "Licenciatura en Diseño Gráfico (3 años completos)", institution: "Universidad del Litoral Creativo", field: "", startDate: "2013", endDate: "2016", notes: "" },
    ],
    courses: [
      { id: ID.courseCs50, name: "Introducción a la ciberseguridad", provider: "Curso en línea", year: "2024", url: "", tags: [] },
      { id: ID.courseDevtools, name: "Herramientas de desarrollador para testers", provider: "Curso en línea", year: "2023", url: "", tags: [] },
      { id: ID.courseIa, name: "Introducción a la inteligencia artificial", provider: "Curso en línea", year: "2022", url: "", tags: [] },
    ],
    certifications: [],
    languages: [
      { id: ID.langEs, name: "Español", level: "native" },
      { id: ID.langEn, name: "Inglés", level: "intermediate" },
    ],
    skills: [
      { id: ID.skRegression, name: "Testing funcional y de regresión", category: "technical", tags: [] },
      { id: ID.skSql, name: "SQL", category: "technical", tags: [] },
      { id: ID.skPostman, name: "Postman", category: "tool", tags: [] },
      { id: ID.skJira, name: "Jira", category: "tool", tags: [] },
      { id: ID.skScrum, name: "Scrum", category: "methodology", tags: [] },
      { id: ID.skLinux, name: "Linux", category: "technical", tags: [] },
      { id: ID.skNmap, name: "Nmap", category: "tool", tags: [] },
      { id: ID.skWireshark, name: "Wireshark", category: "tool", tags: [] },
      { id: ID.skMetasploit, name: "Metasploit", category: "tool", tags: [] },
      { id: ID.skOwasp, name: "OWASP Top 10", category: "technical", tags: [] },
    ],
    interests: ["Conferencias de seguridad informática"],
    availability: "",
    salary: { amount: "", currency: "", period: "month", notes: "" },
    notes: "",
  });
}

/** The QA résumé: Spanish, retail experience kept, security tooling hidden. */
export function qaProfile(): Profile {
  return ProfileSchema.parse({
    id: "profile-qa",
    name: "QA",
    description: "Tester QA manual funcional",
    createdAt: 1, updatedAt: 1,
    rules: {
      language: "es",
      maxPages: 1,
      headlineOverride: "Tester QA",
      skillPriority: ["Testing funcional y de regresión", "SQL", "Postman", "Jira", "Scrum"],
      hiddenSections: ["interests", "projects"],
      sectionOrder: ["summary", "experience", "skills", "education", "courses", "languages"],
    },
    overrides: [
      { itemId: ID.skNmap, include: false, textOverride: "" },
      { itemId: ID.skWireshark, include: false, textOverride: "" },
      { itemId: ID.skMetasploit, include: false, textOverride: "" },
      { itemId: ID.skOwasp, include: false, textOverride: "" },
    ],
  });
}

/** The cybersecurity résumé: English, security first, retail dropped. */
export function securityProfile(): Profile {
  return ProfileSchema.parse({
    id: "profile-sec",
    name: "Ciberseguridad",
    description: "Junior cybersecurity analyst",
    createdAt: 1, updatedAt: 1,
    rules: {
      language: "en",
      maxPages: 2,
      headlineOverride: "Junior Cybersecurity Analyst | QA Analyst",
      skillPriority: ["OWASP Top 10", "Nmap", "Wireshark", "Metasploit", "Linux", "SQL"],
      hiddenSections: ["interests"],
      sectionOrder: ["summary", "skills", "experience", "projects", "education", "courses", "languages"],
    },
    // The retail job is irrelevant to a security application.
    overrides: [{ itemId: ID.expRetail, include: false, textOverride: "" }],
  });
}

export const FIXTURE_IDS = ID;
