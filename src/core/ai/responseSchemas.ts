/**
 * Response schemas for constrained decoding.
 *
 * Providers that support structured output (Gemini via `responseSchema`)
 * accept a small OpenAPI-3.0 dialect and then *force* the model to emit
 * conforming JSON. That is a far stronger guarantee than asking politely in
 * the prompt and repairing the result afterwards: malformed responses stop
 * being a common failure mode instead of an expected one.
 *
 * Why these are written by hand instead of derived from the Zod schemas
 * ────────────────────────────────────────────────────────────────────
 * Deriving them automatically would mean reading Zod's `_def` internals,
 * which are not public API and change across major versions — a bad bet for
 * a project meant to last a decade. The provider dialect is also a genuinely
 * *different artifact* from our domain schema:
 *
 *   • It supports only a subset of JSON Schema (no $ref, no unions, no
 *     additionalProperties), so a generic converter would need trimming anyway.
 *   • `description` fields here are prompt engineering — they steer the model
 *     — and have no business being in our domain validation schema.
 *   • The AI must NOT supply locally-assigned fields (`id`, `status`), so the
 *     shapes deliberately differ from the domain shapes.
 *
 * Drift between the two is prevented by a test (`responseSchemas.test.ts`)
 * that feeds a fixture built from each response schema through the matching
 * Zod schema. If the two ever disagree, the test fails.
 *
 * Zod remains the sole authority on what is *accepted*: every response is
 * still validated after arrival. This layer only improves the odds of the
 * model getting it right the first time.
 */

/** The subset of OpenAPI 3.0 that structured-output providers accept. */
export interface ResponseSchema {
  type: "STRING" | "NUMBER" | "INTEGER" | "BOOLEAN" | "ARRAY" | "OBJECT";
  description?: string;
  nullable?: boolean;
  enum?: string[];
  items?: ResponseSchema;
  properties?: Record<string, ResponseSchema>;
  required?: string[];
}

const str = (description?: string): ResponseSchema => ({ type: "STRING", description });
const strList = (description?: string): ResponseSchema => ({
  type: "ARRAY", description, items: { type: "STRING" },
});

/* ------------------------------- job analysis ------------------------------ */

export const jobAnalysisResponseSchema: ResponseSchema = {
  type: "OBJECT",
  properties: {
    detectedLanguage: { type: "STRING", enum: ["es", "en", "other"], description: "Idioma de la oferta." },
    roleTitle: str("Título del puesto tal como lo describe la oferta."),
    seniority: str("Nivel de seniority solicitado (junior, semi senior, senior…)."),
    hardSkills: strList("Habilidades técnicas exigidas por la oferta."),
    tools: strList("Herramientas y plataformas mencionadas."),
    methodologies: strList("Metodologías de trabajo mencionadas (Agile, Scrum…)."),
    softSkills: strList("Habilidades blandas mencionadas."),
    atsKeywords: strList("Palabras clave que un sistema ATS buscaría en el CV."),
    responsibilities: strList("Responsabilidades principales del puesto."),
    niceToHave: strList("Requisitos deseables, no excluyentes."),
    matched: strList("Requisitos de la oferta que SÍ están respaldados por la base del candidato."),
    missing: strList("Requisitos de la oferta que NO aparecen en la base del candidato. No inventes."),
    questions: strList("Preguntas al candidato si falta información imprescindible. Vacío si no hace falta."),
    requirements: {
      type: "ARRAY", description: "Un elemento por requisito de la oferta, sin juntar varios.",
      items: {
        type: "OBJECT",
        properties: {
          quote: str("La frase de la oferta, copiada letra por letra."),
          term: str("Nombre corto del requisito, con las palabras de la oferta."),
          kind: { type: "STRING", enum: ["excluyente", "obligatorio", "deseable", "mencionado"], description: "Qué tan exigido está." },
          variants: strList("Otras formas usuales de llamar a lo mismo, en español e inglés."),
        },
        required: ["quote", "term", "kind", "variants"],
      },
    },
  },
  required: [
    "detectedLanguage", "roleTitle", "seniority", "hardSkills", "tools",
    "methodologies", "softSkills", "atsKeywords", "responsibilities",
    "niceToHave", "matched", "missing", "questions", "requirements",
  ],
};

/* -------------------------------- proposals -------------------------------- */

/**
 * Note the absent fields: `id` and `status` are assigned locally when the
 * proposal is validated. The model never gets to set them.
 */
export const proposalsResponseSchema: ResponseSchema = {
  type: "ARRAY",
  description: "Lista de cambios propuestos, cada uno revisable por separado.",
  items: {
    type: "OBJECT",
    properties: {
      kind: {
        type: "STRING",
        enum: [
          "rewrite-summary", "rewrite-item", "reorder-skills",
          "reorder-sections", "include-item", "exclude-item", "trim-item",
        ],
        description: "Tipo de cambio.",
      },
      section: {
        type: "STRING",
        enum: [
          "summary", "experience", "projects", "skills", "education",
          "certifications", "courses", "activities", "languages", "interests",
        ],
        description: "Sección del CV afectada.",
      },
      itemId: str("Id exacto del ítem afectado, copiado del CV recibido. Vacío si el cambio no apunta a un ítem."),
      description: str("Una línea en primera persona explicando el cambio, para el changelog."),
      reason: str("Por qué este cambio ayuda frente a esta oferta concreta."),
      before: str("Texto original exacto, tal como aparece hoy."),
      after: str("Texto final exacto que quedará si se acepta. Solo reformula hechos existentes."),
      orderedList: strList("Solo para reordenamientos: la lista completa y final, en orden."),
      answers: strList("Requisitos de la oferta que responde este cambio."),
    },
    required: ["kind", "section", "description", "reason", "before", "after", "orderedList", "itemId"],
  },
};

/* ----------------------------- companion docs ------------------------------ */

export const companionDocsResponseSchema: ResponseSchema = {
  type: "OBJECT",
  properties: {
    email: {
      type: "OBJECT",
      properties: {
        subject: str("Asunto del correo de postulación."),
        body: str("Cuerpo del correo. Usa [Nombre] y [Empresa] como marcadores."),
      },
      required: ["subject", "body"],
    },
    coverLetter: str("Carta de presentación. Usa [Nombre] y [Empresa] como marcadores."),
    referralMessage: str("Pedido de referido a un contacto. Usa [Contacto], [Nombre] y [Empresa]."),
    recruiterMessage: str("Mensaje a quien recluta. Usa [Contacto], [Nombre] y [Empresa]."),
    whyCompany: str("Respuesta a ¿por qué esta empresa?. Usa [Empresa] como marcador."),
  },
  required: ["email", "coverLetter", "referralMessage", "recruiterMessage", "whyCompany"],
};

/* -------------------------------- CV import -------------------------------- */

const obj = (properties: Record<string, ResponseSchema>): ResponseSchema => ({
  type: "OBJECT", properties, required: Object.keys(properties),
});
const listOf = (properties: Record<string, ResponseSchema>): ResponseSchema => ({
  type: "ARRAY", items: obj(properties),
});
const date = () => str("AAAA-MM o AAAA. Vacío si el CV no lo dice o es el puesto actual.");

export const cvImportResponseSchema: ResponseSchema = obj({
  headline: str(), summary: str(), location: str(),
  experiences: listOf({
    role: str(), company: str(), location: str(), startDate: date(), endDate: date(),
    summary: str(), achievements: strList(), technologies: strList(),
  }),
  projects: listOf({ name: str(), role: str(), description: str(), technologies: strList() }),
  education: listOf({
    institution: str(), degree: str(), field: str(), startDate: date(), endDate: date(),
    // Free text, not an enum: Gemini rejects an empty enum value.
    status: str("completed, in-progress o incomplete, solo si el CV lo dice. Si no, vacío."),
  }),
  courses: listOf({ name: str(), provider: str(), year: str() }),
  certifications: listOf({ name: str(), issuer: str(), year: str() }),
  languages: listOf({
    name: str(),
    level: { type: "STRING", enum: ["basic", "intermediate", "advanced", "fluent", "native"] },
    cefr: str("A1 a C2 solo si el CV lo escribe. Si no, vacío."),
    certification: str("Certificado de ese idioma, si lo dice."),
  }),
  skills: listOf({
    name: str(),
    category: { type: "STRING", enum: ["technical", "tool", "soft", "methodology"] },
    group: str("Encabezado bajo el que el CV lista la habilidad. Si no hay, vacío."),
  }),
  activities: listOf({ name: str(), detail: str(), year: str() }),
});

/** Are these entries the same one? One answer per pair, keyed by what was asked. */
export const duplicateResponseSchema: ResponseSchema = obj({
  results: listOf({ key: str(), same: { type: "BOOLEAN" } }),
});

/** Translations of CV texts, matched to what was asked by number. */
export const translationResponseSchema: ResponseSchema = obj({
  items: listOf({ n: { type: "INTEGER", description: "El número del texto original." }, text: str("La traducción al inglés.") }),
});

/** A «Sobre mí» written in a chosen style. */
export const summaryResponseSchema: ResponseSchema = obj({ summary: str("El resumen profesional.") });

/** An answer for the bank, short and long. */
export const answerResponseSchema: ResponseSchema = obj({
  short: str("Una línea, o vacío si la base no lo dice."),
  long: str("Un párrafo, o vacío si la base no lo dice."),
});
