/**
 * Years of experience, counted for the field that is asked about.
 *
 * Adding every job up turned "3 years in QA after 6 in retail" into "9 years",
 * which is a false statement in an application form.
 */
import type { Experience, ProfessionalBase, Profile } from "../domain/model";
import { conceptsIn } from "./vocabulary";
import { keyStems, says, stem } from "./words";

const month = (value: string) => {
  const m = /^(\d{4})(?:-(\d{1,2}))?/.exec(value.trim());
  return m ? Number(m[1]) * 12 + Number(m[2] ?? 1) - 1 : null;
};

/** Months covered by these jobs, counting overlaps once. A job whose end is not known adds nothing. */
export function monthsOf(jobs: Experience[], today: Date): number {
  const now = today.getFullYear() * 12 + today.getMonth();
  const periods = jobs
    .filter((e) => !e.endUnknown)
    .map((e) => [month(e.startDate), e.endDate ? month(e.endDate) : now])
    .filter((p): p is [number, number] => p[0] !== null && p[1] !== null)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let covered = 0;
  for (const [from, to] of periods) {
    total += Math.max(0, to - Math.max(from, covered));
    covered = Math.max(covered, to);
  }
  return total;
}

/** Role words that say the rank, not the field. */
const RANK = new Set("analista asistente auxiliar ayudante responsable encargado jefe lider coordinador supervisor gerente senior junior semi ssr trainee pasante especialista consultor puesto manual analyst assistant manager lead engineer ingeniero operador integral superior".split(" ").map(stem));

const fieldStems = (text: string) => keyStems(text).filter((s) => !RANK.has(s));

/** Does this job belong to the field the text names? */
export function inField(job: Experience, field: string): boolean {
  const asked = fieldStems(field);
  if (!asked.length) return false;
  const role = fieldStems(job.role);
  if (asked.some((s) => role.includes(s))) return true;
  const concepts = conceptsIn(field).map((c) => c.concept);
  if (concepts.some((c) => c.same.some((n) => says(job.role, n)))) return true;
  const written = [job.summary, ...job.achievements.map((a) => a.text)];
  return concepts.some((c) => [...c.same, ...(c.kinds ?? [])].some((n) => written.some((w) => says(w, n))));
}

export const jobsInField = (base: ProfessionalBase, field: string) => base.experiences.filter((e) => inField(e, field));

/**
 * The jobs that count for a profile: the ones the person marked or, until they
 * do, the ones that match the profile's name and headline.
 */
export function countedJobs(base: ProfessionalBase, profile: Profile): { jobs: Experience[]; confirmed: boolean } {
  if (profile.countedExperiences) {
    const ids = new Set(profile.countedExperiences);
    return { jobs: base.experiences.filter((e) => ids.has(e.id)), confirmed: true };
  }
  return { jobs: jobsInField(base, `${profile.name} ${profile.rules.headlineOverride}`), confirmed: false };
}

export const wholeYears = (months: number) => Math.floor(months / 12);
const say = (n: number) => `${n} ${n === 1 ? "año" : "años"}`;

/** "QA: 3 años (9 en total)": the field first, the total only when it differs. */
export function yearsAnswer(base: ProfessionalBase, today: Date, profile?: Profile): string {
  const total = wholeYears(monthsOf(base.experiences, today));
  if (profile) {
    const mine = wholeYears(monthsOf(countedJobs(base, profile).jobs, today));
    if (!mine && !total) return "";
    return mine === total ? say(mine) : `${say(mine)} en ${profile.name} (${say(total)} en total)`;
  }
  // Without a profile, jobs of different fields are never added up in silence.
  const groups: Experience[][] = [];
  for (const job of base.experiences) {
    const group = groups.find((g) => inField(g[0], job.role) || inField(job, g[0].role));
    if (group) group.push(job); else groups.push([job]);
  }
  if (groups.length <= 1) return total ? say(total) : "";
  return [...groups.map((g) => `${g[0].role}: ${say(wholeYears(monthsOf(g, today)))}`), `total: ${say(total)}`].join(" · ");
}
