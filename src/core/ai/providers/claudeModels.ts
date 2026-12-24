/**
 * Which Claude model does which job.
 *
 * This is the one place model names live, and an exception to the rule that
 * the app hardcodes none: here the person chose them (Haiku as the engine,
 * Sonnet at declared moments) and Claude's runtime falls back to the tier
 * when a name stops being usable, so a retired model degrades instead of
 * breaking. Everything else asks for an *effort*, never a name.
 */
export type Effort = "fast" | "deep";

export const CLAUDE_MODELS: Record<Effort, { id: string; tier: "quick" | "complex"; label: string }> = {
  fast: { id: "claude-haiku-5-5", tier: "quick", label: "Haiku" },
  deep: { id: "claude-sonnet-5-5", tier: "complex", label: "Sonnet" },
};

/**
 * How hard Haiku thinks where the CV is written or judged. Chosen by the person
 * (24/12/2026). It has to be asked for: left alone, the model uses "medium".
 */
export const WRITING_THINKING = "high" as const;

/**
 * The declared moments. Settings shows this table as it is, so what the person
 * reads is what runs. Sonnet is slower and uses more of their limits: it is
 * reserved for work where judgement over many sources pays for that.
 */
export const MOMENTS = {
  importCv: { effort: "fast" as Effort, label: "Importar tu CV" },
  analyzeJob: { effort: "fast" as Effort, label: "Analizar un aviso", high: true },
  proposeChanges: { effort: "fast" as Effort, label: "Proponer cambios al CV", high: true },
  companionDocs: { effort: "fast" as Effort, label: "Correo, referido y notas", high: true },
  readOffer: { effort: "fast" as Effort, label: "Leer un aviso desde su link o una captura" },
  followUp: { effort: "fast" as Effort, label: "Revisar el seguimiento de tus postulaciones" },
  reverseSearch: { effort: "deep" as Effort, label: "Buscar ofertas que encajan con tus CV" },
};
