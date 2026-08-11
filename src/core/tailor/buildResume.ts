/**
 * Deterministic resolver: (ProfessionalBase, Profile) → ResumeSnapshot.
 *
 * This is the heart of the "profiles are configurations, not documents"
 * model. It never calls the AI. Editing the base instantly changes what
 * every profile resolves to — unless a per-profile override says otherwise.
 */
import type {
  ItemOverride, Profile, ProfessionalBase, ResumeSnapshot,
  SectionId, SnapshotItem, SnapshotSection,
} from "../domain/model";
import { formatPeriod } from "./dates";

const TITLES: Record<"es" | "en", Record<SectionId, string>> = {
  es: {
    summary: "Perfil profesional", experience: "Experiencia laboral", projects: "Proyectos",
    skills: "Habilidades", education: "Educación", certifications: "Certificaciones",
    courses: "Cursos", languages: "Idiomas", interests: "Intereses",
  },
  en: {
    summary: "Professional summary", experience: "Work experience", projects: "Projects",
    skills: "Skills", education: "Education", certifications: "Certifications",
    courses: "Courses", languages: "Languages", interests: "Interests",
  },
};

const LEVEL_LABEL: Record<"es" | "en", Record<string, string>> = {
  es: { basic: "básico", intermediate: "intermedio", advanced: "avanzado", fluent: "fluido", native: "nativo" },
  en: { basic: "basic", intermediate: "intermediate", advanced: "advanced", fluent: "fluent", native: "native" },
};

function overrideFor(overrides: ItemOverride[], itemId: string): ItemOverride | undefined {
  return overrides.find((o) => o.itemId === itemId);
}

function included(overrides: ItemOverride[], itemId: string): boolean {
  const o = overrideFor(overrides, itemId);
  return o ? o.include : true;
}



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

  const contactLine = [p.email, p.phone, p.location].filter(Boolean).join(" · ");

  const sections: SnapshotSection[] = [];

  for (const sectionId of rules.sectionOrder) {
    if (rules.hiddenSections.includes(sectionId)) continue;

    switch (sectionId) {
      case "summary": {
        const text = rules.summaryOverride || p.summary;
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
          .sort((a, b) => b.startDate.localeCompare(a.startDate))
          .map((e) => {
            const o = overrideFor(overrides, e.id);
            return {
              id: e.id,
              title: `${e.role} — ${e.company}`,
              subtitle: [formatPeriod(e.startDate, e.endDate, lang), e.location].filter(Boolean).join(" · "),
              body: o?.textOverride || e.summary,
              bullets: e.achievements.filter((a) => included(overrides, a.id)).map((a) => a.text),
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
              title: x.name + (x.role ? ` — ${x.role}` : ""),
              subtitle: x.url,
              body: o?.textOverride || x.description,
              bullets: [],
              meta: x.technologies.join(", "),
            };
          });
        if (items.length) sections.push({ sectionId, title: t.projects, items, inline: [] });
        break;
      }
      case "skills": {
        const visible = base.skills.filter((s) => included(overrides, s.id));
        const prio = rules.skillPriority.map((n) => n.toLowerCase());
        const sorted = [...visible].sort((a, b) => {
          const ia = prio.indexOf(a.name.toLowerCase());
          const ib = prio.indexOf(b.name.toLowerCase());
          if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          return a.name.localeCompare(b.name);
        });
        if (sorted.length) {
          sections.push({ sectionId, title: t.skills, items: [], inline: sorted.map((s) => s.name) });
        }
        break;
      }
      case "education": {
        const items: SnapshotItem[] = base.education
          .filter((x) => included(overrides, x.id))
          .map((x) => ({
            id: x.id,
            title: [x.degree, x.field].filter(Boolean).join(" · "),
            subtitle: [x.institution, formatPeriod(x.startDate, x.endDate, lang)].filter(Boolean).join(" · "),
            body: x.notes, bullets: [], meta: "",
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
            id: x.id, title: x.name,
            subtitle: [x.provider, x.year].filter(Boolean).join(" · "),
            body: "", bullets: [], meta: "",
          }));
        if (items.length) sections.push({ sectionId, title: t.courses, items, inline: [] });
        break;
      }
      case "languages": {
        if (base.languages.length) {
          sections.push({
            sectionId, title: t.languages, items: [],
            inline: base.languages.map((l) => `${l.name} (${LEVEL_LABEL[lang][l.level] ?? l.level})`),
          });
        }
        break;
      }
      case "interests": {
        if (base.interests.length) {
          sections.push({ sectionId, title: t.interests, items: [], inline: [...base.interests] });
        }
        break;
      }
    }
  }

  return {
    language: lang,
    fullName: p.fullName,
    headline: rules.headlineOverride || p.headline,
    contactLine,
    links: p.links,
    sections,
    atsKeywords: [],
  };
}
