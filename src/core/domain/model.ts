/**
 * CVFlow — Domain model
 *
 * Zod-first: every schema is the single source of truth and its TypeScript
 * type is inferred. This guarantees runtime validation (imports, AI output,
 * backups) can never drift from compile-time types.
 *
 * Versioned: SCHEMA_VERSION is embedded in every backup so future migrations
 * are explicit and testable.
 */
import { z } from "zod";

export const SCHEMA_VERSION = 1;

/* ---------------------------------- ids ---------------------------------- */

export const id = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/* ----------------------------- Professional Base -------------------------- */

export const LinkSchema = z.object({
  id: z.string(),
  label: z.string(),                       // "LinkedIn", "GitHub", "Portfolio"…
  url: z.string(),
  kind: z.enum(["linkedin", "github", "portfolio", "website", "other"]).default("other"),
});

/** One saved photo. The Base keeps several; one of them is the default. */
export const BankPhotoSchema = z.object({
  id: z.string(),
  /** Small JPEG as a data URL. */
  data: z.string(),
  /** What the person calls it: "Formal", "Para LinkedIn". */
  name: z.string().default(""),
  createdAt: z.number().default(0),
});

export const PersonalInfoSchema = z.object({
  fullName: z.string().default(""),
  headline: z.string().default(""),        // e.g. "QA Engineer · SQL · Automation"
  email: z.string().default(""),
  phone: z.string().default(""),
  location: z.string().default(""),
  summary: z.string().default(""),         // default professional summary (profiles may override)
  links: z.array(LinkSchema).default([]),
  /** Small JPEG as a data URL. Stays on the device: only the exported CV carries it. */
  photo: z.string().default(""),
  /** Every photo the person saved, the default included. Absent in a Base older than the bank. */
  photos: z.array(BankPhotoSchema).default([]),
});

export const AchievementSchema = z.object({
  id: z.string(),
  text: z.string(),                        // ideally quantified: "Reduced regression time 40%…"
  tags: z.array(z.string()).default([]),   // free tags used by profiles for prioritisation
});

export const ExperienceSchema = z.object({
  id: z.string(),
  role: z.string(),
  company: z.string(),
  location: z.string().default(""),
  startDate: z.string(),                   // ISO "YYYY-MM"
  endDate: z.string().nullable().default(null), // null = current
  /** Imported without an end date and not confirmed yet: neither "current" nor counted as years. */
  endUnknown: z.boolean().optional(),
  summary: z.string().default(""),
  achievements: z.array(AchievementSchema).default([]),
  technologies: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
});

export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string().default(""),
  url: z.string().default(""),
  description: z.string().default(""),
  technologies: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
});

export const EducationSchema = z.object({
  id: z.string(),
  institution: z.string(),
  degree: z.string(),
  field: z.string().default(""),
  startDate: z.string().default(""),
  endDate: z.string().nullable().default(null),
  notes: z.string().default(""),
  /** "" = not stated; the period then speaks for itself. */
  status: z.enum(["", "completed", "in-progress", "incomplete"]).default(""),
});

export const CourseSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string().default(""),
  year: z.string().default(""),
  url: z.string().default(""),
  tags: z.array(z.string()).default([]),
});

export const CertificationSchema = z.object({
  id: z.string(),
  name: z.string(),
  issuer: z.string().default(""),
  year: z.string().default(""),
  credentialId: z.string().default(""),
  url: z.string().default(""),
  tags: z.array(z.string()).default([]),
});

export const LanguageSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** "" = the person has not said. Never filled in by guessing. */
  level: z.enum(["", "basic", "intermediate", "advanced", "fluent", "native"]),
  /** European framework level, when the person knows it. Wins over `level`. */
  cefr: z.enum(["", "A1", "A2", "B1", "B2", "C1", "C2"]).default(""),
  certification: z.string().default(""),
});

export const SkillSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(["technical", "tool", "soft", "methodology"]),
  level: z.enum(["beginner", "intermediate", "advanced", "expert"]).optional(),
  years: z.number().optional(),
  tags: z.array(z.string()).default([]),
  /** The person's own heading: "Redes", "Testing"… Empty = ungrouped. */
  group: z.string().default(""),
  /** Other ways a posting may name it. For matching only, never as evidence. */
  aliases: z.array(z.string()).default([]),
  /** Being learned: always shown with its label, never mixed with experience. */
  learning: z.boolean().optional(),
});

/** "This is what I call X", confirmed by the person while looking at their own line. */
export const EquivalenceSchema = z.object({
  id: z.string(),
  /** The other name, or the figure's full sentence, that the person confirmed. */
  term: z.string(),
  /** Their own line it was confirmed against. If the line goes, so does this. */
  source: z.string(),
  at: z.number().default(0),
});

/** Practice and community: CTFs, wargames, conferences, volunteering. */
export const ActivitySchema = z.object({
  id: z.string(),
  name: z.string(),
  detail: z.string().default(""),
  year: z.string().default(""),
  url: z.string().default(""),
});

export const SalaryExpectationSchema = z.object({
  amount: z.string().default(""),
  currency: z.string().default(""),
  period: z.enum(["hour", "month", "year"]).default("month"),
  notes: z.string().default(""),
});

/**
 * The single source of truth. Every résumé, letter or message is derived
 * from this structure — never stored independently.
 */
export const ProfessionalBaseSchema = z.object({
  schemaVersion: z.number().default(SCHEMA_VERSION),
  personal: PersonalInfoSchema.default({}),
  experiences: z.array(ExperienceSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  education: z.array(EducationSchema).default([]),
  courses: z.array(CourseSchema).default([]),
  certifications: z.array(CertificationSchema).default([]),
  languages: z.array(LanguageSchema).default([]),
  skills: z.array(SkillSchema).default([]),
  activities: z.array(ActivitySchema).default([]),
  interests: z.array(z.string()).default([]),
  availability: z.string().default(""),
  salary: SalaryExpectationSchema.default({}),
  notes: z.string().default(""),           // private — NEVER sent to the AI
  /**
   * Reviewed translations, keyed by the exact original text (trimmed).
   * Keyed by text, not by where it sits, so editing the original makes its
   * translation stop applying instead of showing an English line that no
   * longer says the same thing. Absent in a Base older than the English CV.
   */
  translations: z.object({ en: z.record(z.string(), z.string()).default({}) }).default({}),
  /** Confirmed one by one by the person. Absent in a Base older than the matching engine. */
  equivalences: z.array(EquivalenceSchema).optional(),
  updatedAt: z.number().default(0),
});

/* --------------------------------- Profiles ------------------------------- */

export const SectionIdSchema = z.enum([
  "summary", "experience", "projects", "skills", "education",
  "certifications", "courses", "activities", "languages", "interests",
]);

/** Per-item customisation inside one profile, keyed by base item id. */
export const ItemOverrideSchema = z.object({
  itemId: z.string(),
  include: z.boolean().default(true),
  /** Optional profile-specific rewrite. Empty = use the base text. */
  textOverride: z.string().default(""),
});

export const ProfileRulesSchema = z.object({
  language: z.enum(["es", "en"]).default("es"),
  maxPages: z.number().min(1).max(3).default(1),
  sectionOrder: z.array(SectionIdSchema).default([
    "summary", "skills", "experience", "projects", "education",
    "certifications", "courses", "activities", "languages",
  ]),
  hiddenSections: z.array(SectionIdSchema).default(["interests"]),
  /** Skill names in priority order; unlisted skills follow, alphabetically. */
  skillPriority: z.array(z.string()).default([]),
  tone: z.enum(["formal", "neutral", "warm"]).default("neutral"),
  /** 0 = only reorder/trim · 1 = light rewording · 2 = free rephrasing (facts fixed) */
  creativity: z.number().min(0).max(2).default(1),
  /** Cap on how many automatic proposals the AI may return. */
  maxAutoChanges: z.number().min(1).max(30).default(12),
  forbiddenWords: z.array(z.string()).default([]),
  atsFormat: z.enum(["strict", "standard"]).default("standard"),
  /** Profile-level summary override. Empty = base summary. */
  summaryOverride: z.string().default(""),
  /**
   * Profile-level headline override. Empty = base headline.
   *
   * Added because the same person genuinely presents differently per target
   * role ("Tester QA" vs "Junior Cybersecurity Analyst"), and the headline is
   * the first line a recruiter reads. Without this, switching profiles left a
   * stale title on the CV — the one thing that must match the posting.
   */
  headlineOverride: z.string().default(""),
});

/* ----------------------------- Writing styles ----------------------------- */

/** The texts the AI writes whose voice the person can choose. */
export const ContentKindSchema = z.enum(["summary", "coverLetter", "email", "linkedin", "answer"]);

/**
 * How a text sounds. Presets live in code (core/style/styles.ts); only the
 * person's own styles are stored. A style changes the voice, never the facts:
 * the anti-invention and ATS rules always come first in the prompt.
 */
export const WritingStyleSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["preset", "custom"]).default("custom"),
  /** Empty = usable for every kind of text. */
  appliesTo: z.array(ContentKindSchema).default([]),
  guidance: z.string().default(""),
  /** A short sample of how it sounds, shown when choosing. */
  example: z.string().default(""),
  createdAt: z.number().default(0),
});

/** Style id per kind of text. Absent kinds use the next level of the cascade. */
export const StyleChoiceSchema = z.object({
  summary: z.string().optional(),
  coverLetter: z.string().optional(),
  email: z.string().optional(),
  linkedin: z.string().optional(),
  answer: z.string().optional(),
});

export const ProfileSchema = z.object({
  id: z.string(),
  name: z.string(),                        // "QA", "QA + SQL", "Ciberseguridad"…
  description: z.string().default(""),
  rules: ProfileRulesSchema.default({}),
  overrides: z.array(ItemOverrideSchema).default([]),
  /** Put the Base photo in this profile's CV. Absent means yes. */
  showPhoto: z.boolean().optional(),
  /** Which saved photo this profile uses. Absent means the Base's default. */
  photoId: z.string().optional(),
  /** Jobs that count as experience in this profile's field. Absent = not confirmed yet. */
  countedExperiences: z.array(z.string()).optional(),
  /** Writing style this profile prefers per kind of text. Absent means the default in Ajustes. */
  styles: StyleChoiceSchema.optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

/* ------------------------------- Job posting ------------------------------ */

/** What was read about a posting brought in by link or picture; tied to the start of its text. */
export const OfferReadingSchema = z.object({
  sig: z.string(),
  postedAt: z.string().default(""),
  status: z.enum(["open", "closed", "unknown"]).default("unknown"),
  evidence: z.string().default(""),
  asks: z.array(z.string()).default([]),
  via: z.string().default(""),
  /** The posting's own title, for when no analysis names the role. */
  title: z.string().optional(),
});

export const JobPostingSchema = z.object({
  id: z.string(),
  rawText: z.string(),
  company: z.string().default(""),
  website: z.string().default(""),
  url: z.string().default(""),
  personalNotes: z.string().default(""),   // private — never sent to the AI
  reading: OfferReadingSchema.nullable().optional(),
  createdAt: z.number(),
});

/* ------------------------- AI analysis & proposals ------------------------ */

export const JobAnalysisSchema = z.object({
  detectedLanguage: z.enum(["es", "en", "other"]).default("other"),
  roleTitle: z.string().default(""),
  seniority: z.string().default(""),
  hardSkills: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  methodologies: z.array(z.string()).default([]),
  softSkills: z.array(z.string()).default([]),
  atsKeywords: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  niceToHave: z.array(z.string()).default([]),
  /** Match report against the user's base — computed, never invented. */
  matched: z.array(z.string()).default([]),
  missing: z.array(z.string()).default([]),
  /** Questions the AI needs answered before proposing changes. */
  questions: z.array(z.string()).default([]),
  /**
   * Each requirement with the posting's exact words. One whose quote is not in
   * the posting is dropped: see match/requirements.ts.
   */
  requirements: z.array(z.object({
    quote: z.string(),
    term: z.string(),
    kind: z.enum(["excluyente", "obligatorio", "deseable", "mencionado"]).catch("obligatorio"),
    /** Other usual names for the same thing, as the AI suggests them. Never evidence. */
    variants: z.array(z.string()).default([]),
  })).optional(),
});

export const ChangeKindSchema = z.enum([
  "rewrite-summary", "rewrite-item", "reorder-skills",
  "reorder-sections", "include-item", "exclude-item", "trim-item",
  // Built on the device from the requirement table, never by the AI.
  "set-headline", "reorder-bullets", "reorder-items", "include-skill", "include-bullet",
]);

/**
 * A single reviewable change. `after` always contains the concrete final
 * text/ordering, so applying accepted changes is deterministic and local —
 * no second AI round-trip, no surprises.
 */
export const ChangeProposalSchema = z.object({
  id: z.string(),
  kind: ChangeKindSchema,
  section: SectionIdSchema,
  itemId: z.string().default(""),
  /** Human changelog line, e.g. "Moví SQL al inicio de habilidades". */
  description: z.string(),
  reason: z.string().default(""),
  before: z.string().default(""),
  after: z.string().default(""),
  /** For reorder kinds: the full ordered list. */
  orderedList: z.array(z.string()).default([]),
  /** Wording that claims more than the base does; needs a deliberate accept. */
  warnings: z.array(z.string()).default([]),
  /** Words of the text that only the person can vouch for, each with their own line beside it. */
  confirm: z.array(z.object({ term: z.string(), source: z.string() })).optional(),
  /** Requirements of the posting this change answers, in the posting's words. */
  answers: z.array(z.string()).optional(),
  status: z.enum(["pending", "accepted", "rejected", "edited", "needs-confirmation"]).default("pending"),
});

/* ---------------------------- Resolved snapshot --------------------------- */

export const SnapshotItemSchema = z.object({
  id: z.string(),
  title: z.string().default(""),           // role — company / project name / degree…
  subtitle: z.string().default(""),        // dates · location
  body: z.string().default(""),            // paragraph
  bullets: z.array(z.string()).default([]),
  meta: z.string().default(""),            // "Tech: X, Y, Z"
});

export const SnapshotSectionSchema = z.object({
  sectionId: SectionIdSchema,
  title: z.string(),
  items: z.array(SnapshotItemSchema).default([]),
  /** For skills / languages / interests: a flat ordered list. */
  inline: z.array(z.string()).default([]),
  /** Skill name (lowercase) → group heading. Absent when nothing is grouped. */
  groups: z.record(z.string(), z.string()).optional(),
});

/** The fully-resolved résumé: what gets edited, exported and versioned. */
export const ResumeSnapshotSchema = z.object({
  language: z.enum(["es", "en"]),
  fullName: z.string(),
  headline: z.string(),
  contactLine: z.string(),                 // email · phone · location
  links: z.array(LinkSchema).default([]),
  sections: z.array(SnapshotSectionSchema),
  atsKeywords: z.array(z.string()).default([]), // for PDF metadata
  /** Data URL of the photo, only when the profile asks for it. */
  photo: z.string().optional(),
});

/* ------------------------------ Version history --------------------------- */

export const VersionSchema = z.object({
  id: z.string(),
  profileId: z.string(),
  profileName: z.string(),
  jobCompany: z.string().default(""),
  jobTitle: z.string().default(""),
  label: z.string(),
  createdAt: z.number(),
  snapshot: ResumeSnapshotSchema,
  analysis: JobAnalysisSchema.nullable().default(null),
  proposals: z.array(ChangeProposalSchema).default([]),
  /** When the person said they sent it. CVflow never sends anything. */
  sentAt: z.number().nullable().default(null),
  /** Who they wrote to, if anyone. */
  contact: z.string().default(""),
});

/* ------------------------------ Companion docs ---------------------------- */

export const CompanionDocsSchema = z.object({
  email: z.object({ subject: z.string().default(""), body: z.string().default("") }).default({}),
  coverLetter: z.string().default(""),
  referralMessage: z.string().default(""),
  recruiterMessage: z.string().default(""),
  whyCompany: z.string().default(""),
});

/* ---------------------------- Tailor session ------------------------------ */

export const TailorStepSchema = z.enum([
  "input", "analyzing", "questions", "review", "edit", "export",
]);

/**
 * The in-progress adaptation session.
 *
 * This is persisted (see storage/db.ts) so closing the tab or losing
 * connection never costs the user their work. Because it is read back from
 * disk — possibly written by an older build — it is an untrusted boundary
 * and gets validated like any other stored data.
 *
 * Transient fields (`busy`, `error`) are deliberately NOT part of the
 * persisted shape: a session restored from disk is never "in flight", and
 * resurrecting a stale error message would be confusing.
 */
export const TailorSessionSchema = z.object({
  step: TailorStepSchema.default("input"),
  job: JobPostingSchema,
  analysis: JobAnalysisSchema.nullable().default(null),
  proposals: z.array(ChangeProposalSchema).default([]),
  discarded: z.array(z.object({ description: z.string(), why: z.string() })).default([]),
  /** What the person answered about this posting, as sent. */
  answers: z.string().optional(),
  baseSnapshot: ResumeSnapshotSchema.nullable().default(null),
  finalSnapshot: ResumeSnapshotSchema.nullable().default(null),
  companion: CompanionDocsSchema.nullable().default(null),
  /** The history version this posting was exported as, if it was. */
  versionId: z.string().default(""),
  /** Referral or recruiter being written to. Never sent to the AI. */
  contact: z.string().default(""),
  /** Which profile this session belongs to — restored alongside it. */
  profileId: z.string().default(""),
  updatedAt: z.number().default(0),
});

/* --------------------------------- Settings ------------------------------- */

/** A model discovered from the provider's API (never hardcoded in the app). */
export const AIModelInfoSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string().optional(),
});

export const SettingsSchema = z.object({
  aiProviderId: z.string().default("gemini"),
  /** Stored locally only. The storage layer is a seam where encryption can be added. */
  apiKeys: z.record(z.string(), z.string()).default({}),
  /** providerId → the user's favorite model id, chosen from discovery. */
  favoriteModels: z.record(z.string(), z.string()).default({}),
  /** providerId → models discovered for that key (cache; refreshable). */
  discoveredModels: z.record(z.string(), z.array(AIModelInfoSchema)).default({}),
  demoLoaded: z.boolean().default(false),
  /** Last profile the user tailored with — preselected on the next run. */
  lastProfileId: z.string().default(""),
  /**
   * When true, low-risk proposals (pure reordering) still require an explicit
   * decision instead of arriving pre-accepted. Opt-in for users who want to
   * review absolutely everything by hand.
   */
  reviewAllProposals: z.boolean().default(false),
  /** Claude only: use the strong model to propose CV changes, not just to search. */
  deepTailor: z.boolean().default(false),
  /** The person's own writing styles (presets are not stored). */
  writingStyles: z.array(WritingStyleSchema).default([]),
  /** Default style per kind of text. Absent kinds use the neutral preset. */
  defaultStyles: StyleChoiceSchema.default({}),
});

/* ------------------------------- Answer bank ------------------------------ */

export const AnswerSchema = z.object({
  id: z.string(),
  question: z.string(),
  short: z.string().default(""),
  long: z.string().default(""),
  /** Saved from one of the AI's questions, so it may be offered back to it. */
  asked: z.boolean().default(false),
  /** Profile id → what differs for that profile. */
  byProfile: z.record(z.string(), z.object({ short: z.string().default(""), long: z.string().default("") })).default({}),
});
/** What the person will not accept. Empty means no limit. */
export const PreferencesSchema = z.object({
  modes: z.array(z.enum(["remote", "hybrid", "onsite"])).default([]),
  seniority: z.array(z.enum(["junior", "semi", "senior", "lead"])).default([]),
  minSalary: z.object({ amount: z.string().default(""), currency: z.enum(["ARS", "USD"]).default("ARS") }).default({}),
  excludedTech: z.array(z.string()).default([]),
  excludedCompanies: z.array(z.string()).default([]),
});

/** A posting kept to decide on later. */
export const SavedPostingSchema = z.object({
  id: z.string(),
  rawText: z.string(),
  company: z.string().default(""),
  url: z.string().default(""),
  savedAt: z.number(),
});

export const ApplicationKitSchema = z.object({
  answers: z.array(AnswerSchema).default([]),
  preferences: PreferencesSchema.default({}),
  postings: z.array(SavedPostingSchema).default([]),
});
export type Preferences = z.infer<typeof PreferencesSchema>;
export type Answer = z.infer<typeof AnswerSchema>;
export type ApplicationKit = z.infer<typeof ApplicationKitSchema>;

/* ------------------------------- Applications ----------------------------- */

export const ApplicationStatusSchema = z.enum(["preparando", "enviada", "entrevista", "oferta", "rechazada", "descartada"]);

/**
 * One job the person applied to, or is preparing to. It keeps its own copy of
 * the résumé that was used, so deleting a saved version never loses it.
 */
export const ApplicationSchema = z.object({
  id: z.string(),
  company: z.string().default(""),
  role: z.string().default(""),
  url: z.string().default(""),
  status: ApplicationStatusSchema.default("preparando"),
  /** YYYY-MM-DD, empty until it is sent. */
  sentDate: z.string().default(""),
  notes: z.string().default(""),
  contact: z.string().default(""),
  profileName: z.string().default(""),
  nextStep: z.string().default(""),
  /** YYYY-MM-DD. */
  nextDate: z.string().default(""),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** The saved version this application was exported as, if any. */
  versionId: z.string().default(""),
  /** The résumé used for this application, copied when it was exported. */
  cvCopy: ResumeSnapshotSchema.nullable().default(null),
  cvCopyAt: z.number().default(0),
});
export const ApplicationLogSchema = z.object({ items: z.array(ApplicationSchema).default([]) });
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;
export type Application = z.infer<typeof ApplicationSchema>;

/* ----------------------------- Restore points ----------------------------- */

/** What the Base and the profiles looked like just before something rewrote them. */
export const RestorePointSchema = z.object({
  id: z.string(),
  at: z.number(),
  reason: z.string(),
  base: ProfessionalBaseSchema,
  profiles: z.array(ProfileSchema),
});

/* --------------------------------- Backup --------------------------------- */

export const BackupSchema = z.object({
  app: z.literal("cvflow"),
  schemaVersion: z.number(),
  exportedAt: z.number(),
  base: ProfessionalBaseSchema,
  profiles: z.array(ProfileSchema),
  versions: z.array(VersionSchema),
  /** Absent in backups made before the answer bank existed. */
  kit: ApplicationKitSchema.optional(),
  /** Absent in backups made before the application log existed. */
  applications: z.array(ApplicationSchema).optional(),
  /** Absent in backups made before restore points existed. */
  restorePoints: z.array(RestorePointSchema).optional(),
  settings: SettingsSchema.omit({ apiKeys: true }).partial().default({}),
});

/* ---------------------------------- Types --------------------------------- */

export type Link = z.infer<typeof LinkSchema>;
export type BankPhoto = z.infer<typeof BankPhotoSchema>;
export type PersonalInfo = z.infer<typeof PersonalInfoSchema>;
export type Achievement = z.infer<typeof AchievementSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Course = z.infer<typeof CourseSchema>;
export type Certification = z.infer<typeof CertificationSchema>;
export type Language = z.infer<typeof LanguageSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type Equivalence = z.infer<typeof EquivalenceSchema>;
export type Activity = z.infer<typeof ActivitySchema>;
export type ProfessionalBase = z.infer<typeof ProfessionalBaseSchema>;
export type SectionId = z.infer<typeof SectionIdSchema>;
export type ItemOverride = z.infer<typeof ItemOverrideSchema>;
export type ProfileRules = z.infer<typeof ProfileRulesSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type JobPosting = z.infer<typeof JobPostingSchema>;
export type JobAnalysis = z.infer<typeof JobAnalysisSchema>;
export type ChangeKind = z.infer<typeof ChangeKindSchema>;
export type ChangeProposal = z.infer<typeof ChangeProposalSchema>;
export type SnapshotItem = z.infer<typeof SnapshotItemSchema>;
export type SnapshotSection = z.infer<typeof SnapshotSectionSchema>;
export type ResumeSnapshot = z.infer<typeof ResumeSnapshotSchema>;
export type Version = z.infer<typeof VersionSchema>;
export type CompanionDocs = z.infer<typeof CompanionDocsSchema>;
export type TailorStep = z.infer<typeof TailorStepSchema>;
export type TailorSession = z.infer<typeof TailorSessionSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type AIModelInfo = z.infer<typeof AIModelInfoSchema>;
export type RestorePoint = z.infer<typeof RestorePointSchema>;
export type ContentKind = z.infer<typeof ContentKindSchema>;
export type WritingStyle = z.infer<typeof WritingStyleSchema>;
export type StyleChoice = z.infer<typeof StyleChoiceSchema>;
export type Backup = z.infer<typeof BackupSchema>;
