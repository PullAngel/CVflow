/**
 * Deterministic resolver: (ProfessionalBase, Profile) → ResumeSnapshot.
 *
 * This is the heart of the "profiles are configurations, not documents"
 * model. It never calls the AI. Editing the base instantly changes what
 * every profile resolves to — unless a per-profile override says otherwise.
 */
import type {
  ItemOverride, Profile, ProfessionalBase, ResumeSnapshot,
  SectionId, SnapshotItem, SnapshotSection, Education, Skill,
} from "../domain/model";
import { SectionIdSchema } from "../domain/model";
import { isPhoto, photoFor } from "../photo";
import { formatMonthYear, formatPeriod } from "./dates";
import { toEnglish } from "../i18n/english";

const TITLES: Record<"es" | "en", Record<SectionId, string>> = {
  es: {
    summary: "Perfil profesional", experience: "Experiencia laboral", projects: "Proyectos",
    skills: "Habilidades", education: "Educación", certifications: "Certificaciones",
    courses: "Cursos", activities: "Práctica y comunidad", languages: "Idiomas", interests: "Intereses",
  },
  en: {
    summary: "Professional summary", experience: "Work experience", projects: "Projects",
    skills: "Skills", education: "Education", certifications: "Certifications",
    courses: "Courses", activities: "Practice and community", languages: "Languages", interests: "Interests",
  },
};

const LEVEL_LABEL: Record<"es" | "en", Record<string, string>> = {
  es: { basic: "básico", intermediate: "intermedio", advanced: "avanzado", fluent: "fluido", native: "nativo" },
  en: { basic: "basic", intermediate: "intermediate", advanced: "advanced", fluent: "fluent", native: "native" },
};

const STUDY_LABEL = {
  es: { "in-progress": "En curso", incomplete: "Sin terminar" },
  en: { "in-progress": "In progress", incomplete: "Incomplete" },
};

/** Studies that are not finished must not read as current work or a degree. */
function studyPeriod(e: Education, lang: "es" | "en"): string[] {
  // Without an end date, "2018 – Actualidad" would be wrong for a study whose
  // state the person has declared: show the start year and say the state.
  const period = e.status && !e.endDate
    ? formatMonthYear(e.startDate, lang)
    : formatPeriod(e.startDate, e.endDate, lang);
  const label = e.status === "in-progress" || e.status === "incomplete" ? STUDY_LABEL[lang][e.status] : "";
  return [period, label];
}

/**
 * The profile's section order plus any section it predates: a profile saved
 * before a section existed must not silently hide it.
 */
export function orderedSections(order: SectionId[]): SectionId[] {
  return [...order, ...SectionIdSchema.options.filter((s) => s !== "interests" && !order.includes(s))];
}

function skillsSection(
  title: string, visible: Skill[], priority: string[], lang: "es" | "en",
): SnapshotSection | undefined {
  if (!visible.length) return undefined;
  const prio = priority.map((n) => n.toLowerCase());
  const rank = (s: Skill) => {
    const i = prio.indexOf(s.name.toLowerCase());
    return i === -1 ? prio.length : i;
  };
  // Groups, and the skills inside each, keep the order in which the person
  // entered them. Sorting by letter used to open the CV with "Ansible".
  const groupOrder = [...new Set(visible.map((s) => s.group.trim()))];
  const sorted = [...visible].sort((a, b) =>
    rank(a) - rank(b) ||
    groupOrder.indexOf(a.group.trim()) - groupOrder.indexOf(b.group.trim()));
  // What is being learned never goes without saying so.
  const shown = (s: Skill) => (s.learning ? `${s.name} (${lang === "en" ? "in training" : "en formación"})` : s.name);
  const grouped = sorted.filter((s) => s.group.trim());
  return {
    sectionId: "skills", title, items: [], inline: sorted.map(shown),
    ...(grouped.length
      ? { groups: Object.fromEntries(grouped.map((s) => [shown(s).toLowerCase(), s.group.trim()])) }
      : {}),
  };
}

function overrideFor(overrides: ItemOverride[], itemId: string): ItemOverride | undefined {
  return overrides.find((o) => o.itemId === itemId);
}

function included(overrides: ItemOverride[], itemId: string): boolean {
  const o = overrideFor(overrides, itemId);
  return o ? o.include : true;
}



const isCurrentJob = (e: ProfessionalBase["experiences"][number]) => !e.endDate && !e.endUnknown;

/**
 * Catalog of ALL resolvable items (exclusions ignored, textOverrides kept).
 * Enables `include-item` proposals to be applied locally with real base
 * content — the AI never fabricates the item text.
 */
export function buildItemCatalog(
  base: ProfessionalBase,
  profile: Profile,
): Map<string, { sectionId: SectionId; sectionTitle: string; item: SnapshotItem }> {
  const full = buildResume(base, {
    ...profile,
    overrides: profile.overrides.map((o) => ({ ...o, include: true })),
    rules: { ...profile.rules, hiddenSections: [] },
  });
  const catalog = new Map<string, { sectionId: SectionId; sectionTitle: string; item: SnapshotItem }>();
  for (const sec of full.sections) {
    for (const item of sec.items) {
      catalog.set(item.id, { sectionId: sec.sectionId, sectionTitle: sec.title, item });
    }
  }
  return catalog;
}

export function buildResume(base: ProfessionalBase, profile: Profile): ResumeSnapshot {
  const { rules, overrides } = profile;
  const lang = rules.language;
  const t = TITLES[lang];
  const p = base.personal;
  /** In English, every text the person wrote goes through their reviewed translations. */
  const tx = lang === "en" ? (s: string) => toEnglish(base, s) : (s: string) => s;

  const contactLine = [p.email, p.phone, p.location].filter(Boolean).join(" · ");

  const sections: SnapshotSection[] = [];

  for (const sectionId of orderedSections(rules.sectionOrder)) {
    if (rules.hiddenSections.includes(sectionId)) continue;

    switch (sectionId) {
      case "summary": {
        const text = tx(rules.summaryOverride || p.summary);
        if (!text) break;
        sections.push({
          sectionId, title: t.summary, inline: [],
          items: [{ id: "summary", title: "", subtitle: "", body: text, bullets: [], meta: "" }],
        });
        break;
      }
      case "experience": {
        const items: SnapshotItem[] = base.experiences
          .filter((e) => included(overrides, e.id))
          // localeCompare returns 0 for equal dates, so two jobs that started
          // the same month keep the order they have in the base. The previous
          // `? 1 : -1` never returned 0, which made the comparator report
          // "a before b" AND "b before a" for a tie — the resulting order was
          // then whatever the sort algorithm happened to do.
          // The current job goes first even if it started before a finished one.
          .sort((a, b) => Number(isCurrentJob(b)) - Number(isCurrentJob(a)) || b.startDate.localeCompare(a.startDate))
          .map((e) => {
            const o = overrideFor(overrides, e.id);
            return {
              id: e.id,
              title: `${tx(e.role)} — ${e.company}`,
              subtitle: [e.endUnknown ? formatMonthYear(e.startDate, lang) : formatPeriod(e.startDate, e.endDate, lang), e.location].filter(Boolean).join(" · "),
              body: tx(o?.textOverride || e.summary),
              bullets: e.achievements.filter((a) => included(overrides, a.id)).map((a) => tx(a.text)),
              meta: e.technologies.length ? e.technologies.join(", ") : "",
            };
          });
        if (items.length) sections.push({ sectionId, title: t.experience, items, inline: [] });
        break;
      }
      case "projects": {
        const items: SnapshotItem[] = base.projects
          .filter((x) => included(overrides, x.id))
          .map((x) => {
            const o = overrideFor(overrides, x.id);
            return {
              id: x.id,
              title: tx(x.name) + (x.role ? ` — ${tx(x.role)}` : ""),
              subtitle: x.url,
              body: tx(o?.textOverride || x.description),
              bullets: [],
              meta: x.technologies.join(", "),
            };
          });
        if (items.length) sections.push({ sectionId, title: t.projects, items, inline: [] });
        break;
      }
      case "skills": {
        const section = skillsSection(
          t.skills,
          base.skills.filter((s) => included(overrides, s.id)).map((s) => ({ ...s, name: tx(s.name), group: tx(s.group) })),
          rules.skillPriority.map(tx), lang);
        if (section) sections.push(section);
        break;
      }
      case "education": {
        const items: SnapshotItem[] = base.education
          .filter((x) => included(overrides, x.id))
          .map((x) => ({
            id: x.id,
            title: [tx(x.degree), tx(x.field)].filter(Boolean).join(" · "),
            subtitle: [x.institution, ...studyPeriod(x, lang)].filter(Boolean).join(" · "),
            body: tx(x.notes), bullets: [], meta: "",
          }));
        if (items.length) sections.push({ sectionId, title: t.education, items, inline: [] });
        break;
      }
      case "certifications": {
        const items: SnapshotItem[] = base.certifications
          .filter((x) => included(overrides, x.id))
          .map((x) => ({
            id: x.id, title: x.name,
            subtitle: [x.issuer, x.year].filter(Boolean).join(" · "),
            body: "", bullets: [], meta: "",
          }));
        if (items.length) sections.push({ sectionId, title: t.certifications, items, inline: [] });
        break;
      }
      case "courses": {
        const items: SnapshotItem[] = base.courses
          .filter((x) => included(overrides, x.id))
          .map((x) => ({
            id: x.id, title: tx(x.name),
            subtitle: [x.provider, x.year].filter(Boolean).join(" · "),
            body: "", bullets: [], meta: "",
          }));
        if (items.length) sections.push({ sectionId, title: t.courses, items, inline: [] });
        break;
      }
      case "activities": {
        const items: SnapshotItem[] = base.activities
          .filter((x) => included(overrides, x.id))
          .map((x) => ({
            id: x.id, title: tx(x.name),
            subtitle: [x.year, x.url].filter(Boolean).join(" · "),
            body: tx(overrideFor(overrides, x.id)?.textOverride || x.detail),
            bullets: [], meta: "",
          }));
        if (items.length) sections.push({ sectionId, title: t.activities, items, inline: [] });
        break;
      }
      case "languages": {
        if (base.languages.length) {
          sections.push({
            sectionId, title: t.languages, items: [],
            inline: base.languages.map((l) => {
              const level = l.cefr || (LEVEL_LABEL[lang][l.level] ?? l.level);
              const detail = [level, l.certification].filter(Boolean).join(", ");
              return detail ? `${tx(l.name)} (${detail})` : tx(l.name);
            }),
          });
        }
        break;
      }
      case "interests": {
        if (base.interests.length) {
          sections.push({ sectionId, title: t.interests, items: [], inline: base.interests.map(tx) });
        }
        break;
      }
    }
  }

  return {
    language: lang,
    fullName: p.fullName,
    headline: tx(rules.headlineOverride || p.headline),
    contactLine,
    links: p.links,
    sections,
    atsKeywords: [],
    ...(profile.showPhoto !== false && isPhoto(photoFor(p, profile)) ? { photo: photoFor(p, profile) } : {}),
  };
}
