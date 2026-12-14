/**
 * How much of the base is filled in, and what to do next. The first three
 * checks are what a CV cannot do without; the rest only make it better.
 */
import type { ProfessionalBase } from "./domain/model";

export function completeness(base: ProfessionalBase) {
  const p = base.personal;
  const essential: [boolean, string][] = [
    [Boolean(p.fullName && p.email), "Nombre y correo"],
    [base.experiences.length + base.projects.length > 0, "Una experiencia o un proyecto"],
    [base.skills.length > 0, "Habilidades"],
  ];
  const better: [boolean, string][] = [
    [Boolean(p.phone && p.location), "Teléfono y ubicación"],
    [Boolean(p.headline), "Titular profesional"],
    [Boolean(p.summary), "Resumen profesional"],
    [p.links.length > 0, "Un enlace (LinkedIn o GitHub)"],
    [base.experiences.length > 0 && base.experiences.every((e) => e.achievements.length > 0), "Logros en cada experiencia"],
    [base.skills.length >= 3 && base.skills.some((s) => s.group), "Habilidades agrupadas (al menos tres)"],
    [base.education.length + base.courses.length + base.certifications.length > 0, "Estudios, cursos o certificaciones"],
    [base.languages.length > 0, "Idiomas"],
  ];
  const all = [...essential, ...better];
  return {
    percent: Math.round((all.filter(([done]) => done).length / all.length) * 100),
    ready: essential.every(([done]) => done),
    missing: all.filter(([done]) => !done).map(([, label]) => label),
  };
}
