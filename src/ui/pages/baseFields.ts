import type {
  Activity, Certification, Course, Education, Language, Project, Skill,
} from "../../core/domain/model";
import { csvField, numberField, type FieldSpec } from "../components/EntityForm";

/**
 * What each simple Professional Base collection is made of.
 *
 * Declaring fields as data rather than as six hand-written form components
 * means adding a collection is an entry in this file. It also puts every
 * label and option list in one place, which is where an interface
 * translation pass would need them.
 */

export const skillFields: FieldSpec<Skill>[] = [
  { key: "name", label: "Habilidad", required: true, placeholder: "SQL, Playwright, Scrum…" },
  {
    key: "category", label: "Categoría", type: "select",
    options: [
      { value: "technical", label: "Técnica" },
      { value: "tool", label: "Herramienta" },
      { value: "soft", label: "Blanda" },
      { value: "methodology", label: "Metodología" },
    ],
  },
  {
    key: "learning", label: "¿La sabes o la estás aprendiendo?", type: "select",
    options: [{ value: "", label: "Ya la sé" }, { value: "si", label: "La estoy aprendiendo (sale como «en formación»)" }],
    toInput: (v) => (v ? "si" : ""), fromInput: (raw) => (raw ? true : undefined),
  },
  { key: "group", label: "Grupo (opcional, así sale en el CV)", placeholder: "Redes, Testing…" },
  { key: "years", label: "Años de experiencia (opcional)", ...numberField },
  { key: "aliases", label: "Sinónimos, separados por comas (no salen en el CV)", placeholder: "APIs REST, Scrum…", ...csvField },
];

export const projectFields: FieldSpec<Project>[] = [
  { key: "name", label: "Nombre del proyecto", required: true },
  { key: "role", label: "Tu rol (opcional)" },
  { key: "description", label: "Descripción", type: "textarea" },
  { key: "technologies", label: "Tecnologías (separadas por comas)", ...csvField },
  { key: "url", label: "Enlace (opcional)" },
];

export const educationFields: FieldSpec<Education>[] = [
  { key: "degree", label: "Título o carrera", required: true },
  { key: "institution", label: "Institución" },
  { key: "field", label: "Área de estudio (opcional)" },
  { key: "startDate", label: "Inicio (AAAA-MM o AAAA)", placeholder: "2014" },
  { key: "endDate", label: "Fin (vacío = en curso)", placeholder: "2017" },
  {
    key: "status", label: "Estado", type: "select",
    options: [
      { value: "", label: "Sin indicar" },
      { value: "completed", label: "Recibido" },
      { value: "in-progress", label: "En curso" },
      { value: "incomplete", label: "Sin terminar" },
    ],
  },
  { key: "notes", label: "Notas (opcional)", type: "textarea" },
];

export const courseFields: FieldSpec<Course>[] = [
  { key: "name", label: "Curso", required: true },
  { key: "provider", label: "Institución o plataforma" },
  { key: "year", label: "Año", placeholder: "2024" },
  { key: "url", label: "Enlace (opcional)" },
];

export const certificationFields: FieldSpec<Certification>[] = [
  { key: "name", label: "Certificación", required: true },
  { key: "issuer", label: "Emisor" },
  { key: "year", label: "Año", placeholder: "2024" },
  { key: "credentialId", label: "ID de credencial (opcional)" },
  { key: "url", label: "Enlace de verificación (opcional)" },
];

export const languageFields: FieldSpec<Language>[] = [
  { key: "name", label: "Idioma", required: true, placeholder: "Inglés" },
  {
    key: "level", label: "Nivel", type: "select",
    options: [
      { value: "", label: "Sin indicar" },
      { value: "basic", label: "Básico" },
      { value: "intermediate", label: "Intermedio" },
      { value: "advanced", label: "Avanzado" },
      { value: "fluent", label: "Fluido" },
      { value: "native", label: "Nativo" },
    ],
  },
  {
    key: "cefr", label: "Nivel MCER (si lo sabes, se muestra en lugar del anterior)", type: "select",
    options: ["", "A1", "A2", "B1", "B2", "C1", "C2"].map((v) => ({ value: v, label: v || "Sin indicar" })),
  },
  { key: "certification", label: "Certificado de idioma (opcional)", placeholder: "Cambridge B2 First" },
];

export const activityFields: FieldSpec<Activity>[] = [
  { key: "name", label: "Actividad", required: true, placeholder: "CTF, wargames, conferencia…" },
  { key: "detail", label: "Detalle (opcional)", type: "textarea" },
  { key: "year", label: "Año", placeholder: "2025" },
  { key: "url", label: "Enlace (opcional)" },
];
