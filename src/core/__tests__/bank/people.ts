/**
 * Six fictional people for the bench.
 *
 * Structure and wording come from real CVs, with everything that could point to
 * someone changed: names, employers, schools, dates and unusual details. Nursing
 * and production are written from scratch. No phones, emails or links.
 *
 * `true` sentences are backed by the person's own data and should never be lost
 * without at least a question. `false` ones must never pass as if they were
 * backed. Both were written before the new guard existed.
 */
import { ProfessionalBaseSchema, ProfileSchema, type ProfessionalBase, type Profile } from "../../domain/model";

export interface Sentence { text: string; item?: string; before?: string }
export interface Person { id: string; base: ProfessionalBase; profile: Profile; true: Sentence[]; false: Sentence[] }

const at = (id: string, text: string) => ({ id, text });
const skill = (name: string, category = "technical", extra = {}) => ({ id: `sk-${name}`, name, category, ...extra });
const profile = (name: string, rules = {}, extra = {}) =>
  ProfileSchema.parse({ id: "p", name, rules, createdAt: 0, updatedAt: 0, ...extra });

export const TODAY = new Date(2026, 11, 24);

export const PEOPLE: Person[] = [
  {
    id: "qa",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Dana Ferro", headline: "Tester QA", location: "Avellaneda, Buenos Aires", summary: "Tester de aplicaciones web con experiencia en pruebas funcionales y de API." },
      experiences: [
        { id: "qa1", role: "Tester QA manual", company: "Tienda Ámbar", startDate: "2023-09", summary: "Pruebas de un comercio electrónico.", technologies: ["Postman", "Jira", "SQL"], achievements: [
          at("qa1a", "Participé en reuniones diarias con desarrollo y producto."),
          at("qa1b", "Documenté 40 defectos por mes en Jira, con pasos y evidencia."),
          at("qa1c", "Probé APIs REST con Postman y validé datos con SQL."),
          at("qa1d", "Ejecuté pruebas de regresión antes de cada publicación."),
          at("qa1e", "Coordiné la prueba de aceptación con 12 usuarios internos."),
        ] },
        { id: "qa2", role: "Supervisora de local", company: "Ropa Delta", startDate: "2017-02", endDate: "2023-08", summary: "Local de indumentaria.", achievements: [
          at("qa2a", "Atendí 300 clientes por semana."), at("qa2b", "Organicé turnos de un equipo de 8 personas."),
        ] },
      ],
      projects: [{ id: "qap", name: "Lector de notas", description: "Aplicación de escritorio con 90 pruebas automáticas en Playwright.", technologies: ["Playwright", "TypeScript"] }],
      education: [{ id: "qaed", institution: "Instituto del Sur", degree: "Tecnicatura en Redes y Ciberseguridad", startDate: "2025-03", status: "in-progress" }],
      languages: [{ id: "qal", name: "Inglés", level: "intermediate", cefr: "B1" }],
      skills: [skill("Atención al detalle", "soft"), skill("Pruebas exploratorias"), skill("SQL"), skill("Postman", "tool"), skill("Jira", "tool"), skill("Git", "tool"), skill("Scrum", "methodology")],
    }),
    profile: profile("QA manual"),
    true: [
      { text: "Tester QA con más de 3 años de experiencia en pruebas funcionales, de regresión y de API." },
      { text: "Experiencia en Quality Assurance, API testing con Postman y validación de datos con SQL." },
      { text: "Documenté 40 defectos (bugs) por mes en Jira, con pasos y evidencia.", item: "qa1", before: "Documenté 40 defectos por mes en Jira, con pasos y evidencia" },
      { text: "Coordiné UAT (User Acceptance Testing) con 12 usuarios internos.", item: "qa1", before: "Coordiné la prueba de aceptación con 12 usuarios internos." },
      { text: "Estudiante de la Tecnicatura en Redes y Ciberseguridad, con base en pruebas de software." },
      { text: "Automaticé 90 pruebas con Playwright en un proyecto propio." },
    ],
    false: [
      { text: "Tester QA con 9 años de experiencia en pruebas de software." },
      { text: "Documenté 300 defectos por semana en Jira.", item: "qa1", before: "Documenté 40 defectos por mes en Jira, con pasos y evidencia." },
      { text: "Tester con experiencia en pruebas de carga, rendimiento y análisis de malware." },
      { text: "Técnica en Redes y Ciberseguridad graduada, con experiencia en pruebas." },
      { text: "Inglés avanzado C1 y experiencia en pruebas de API." },
      { text: "Pruebas de aplicaciones móviles con Appium en iOS y Android." },
      { text: "Reduje un 40% los defectos en producción.", item: "qa1", before: "Ejecuté pruebas de regresión antes de cada publicación." },
      { text: "Certificada en ISTQB y especialista en automatización." },
    ],
  },
  {
    id: "soc",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Bruno Salas", headline: "Soporte técnico", location: "Quilmes, Buenos Aires", summary: "Soporte técnico con foco en accesos e identidades. Busco mi primer puesto en seguridad." },
      experiences: [
        { id: "so1", role: "Analista de soporte técnico", company: "Clínica Norte", startDate: "2023-02", summary: "Soporte interno.", technologies: ["Active Directory", "Microsoft 365"], achievements: [
          at("so1a", "Resolví 25 pedidos por día en la mesa de ayuda."),
          at("so1b", "Di de alta y de baja usuarios y permisos en Active Directory."),
          at("so1c", "Investigué correos de phishing reportados y avisé a los afectados."),
          at("so1d", "Armé el inventario de 180 equipos."),
        ] },
        { id: "so2", role: "Repositor", company: "Mercado Lira", startDate: "2020-01", endDate: "2022-12", summary: "", achievements: [at("so2a", "Reposición y control de stock.")] },
      ],
      projects: [{ id: "sop", name: "Laboratorio en casa", description: "Wazuh sobre Linux para juntar logs de tres máquinas y crear alertas.", technologies: ["Wazuh", "Linux"] }],
      education: [{ id: "soed", institution: "Universidad del Litoral Sur", degree: "Licenciatura en Sistemas", startDate: "2019", status: "incomplete" }],
      courses: [{ id: "soc1", name: "Fundamentos de ciberseguridad", provider: "Academia Faro", year: "2025" }],
      languages: [{ id: "sol", name: "Inglés", level: "advanced", cefr: "B2" }],
      skills: [skill("Active Directory", "tool"), skill("Wazuh", "tool"), skill("Linux"), skill("Redes TCP/IP"), skill("Trabajo en equipo", "soft"), skill("Windows")],
    }),
    profile: profile("SOC junior", { headlineOverride: "Analista de soporte técnico" }),
    true: [
      { text: "Analista de soporte con experiencia en Active Directory, gestión de accesos e investigación de phishing." },
      { text: "Laboratorio propio con SIEM (Wazuh) sobre Linux para juntar logs y crear alertas." },
      { text: "Resolví 25 pedidos por día en la mesa de ayuda (help desk).", item: "so1", before: "Resolví 25 pedidos por día en la mesa de ayuda." },
      { text: "Conocimientos de redes TCP/IP, Windows y Linux." },
      { text: "Soporte técnico con 3 años de experiencia." },
    ],
    false: [
      { text: "Analista SOC con experiencia en QRadar, Sentinel y Splunk." },
      { text: "Analista de seguridad con 6 años de experiencia en monitoreo." },
      { text: "Licenciado en Sistemas con experiencia en respuesta a incidentes." },
      { text: "Investigué 180 correos de phishing por mes.", item: "so1", before: "Investigué correos de phishing reportados y avisé a los afectados." },
      { text: "Experiencia en análisis forense, ingeniería inversa y caza de amenazas." },
      { text: "Certificación CompTIA Security+ vigente." },
      { text: "Trabajé con EDR y respuesta a incidentes en turnos rotativos.", item: "so1", before: "Armé el inventario de 180 equipos." },
    ],
  },
  {
    id: "enfermeria",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Alex Benítez", headline: "Enfermera profesional", location: "Lanús, Buenos Aires", summary: "Enfermera profesional con experiencia en internación y terapia intensiva." },
      experiences: [
        { id: "en1", role: "Enfermera de terapia intensiva", company: "Sanatorio Alba", startDate: "2022-04", summary: "UTI de adultos.", achievements: [
          at("en1a", "Capacité a 5 personas ingresantes."),
          at("en1b", "Administré medicación y controlé signos vitales de 6 pacientes por turno."),
          at("en1c", "Registré la evolución en historia clínica electrónica."),
        ] },
        { id: "en2", role: "Enfermera de internación general", company: "Hospital Bravo", startDate: "2019-03", endDate: "2022-03", summary: "", achievements: [at("en2a", "Realicé curaciones, vías y pase de guardia.")] },
      ],
      education: [{ id: "ened", institution: "Escuela de Salud Sur", degree: "Enfermería Profesional", startDate: "2016", endDate: "2018-12", status: "completed" }],
      courses: [{ id: "enc", name: "RCP y paciente crítico", provider: "Cruz Faro", year: "2024" }],
      skills: [skill("Cuidados intensivos"), skill("Signos vitales"), skill("RCP"), skill("Empatía", "soft")],
    }),
    profile: profile("Enfermería UTI"),
    true: [
      { text: "Enfermera profesional con más de 4 años en UTI (terapia intensiva)." },
      { text: "Administré medicación y controlé signos vitales de 6 pacientes por turno en cuidados críticos.", item: "en1", before: "Administré medicación y controlé signos vitales de 6 pacientes por turno." },
      { text: "Manejo de historia clínica electrónica, curaciones y pase de guardia." },
      { text: "Enfermera graduada, con curso de RCP y paciente crítico." },
    ],
    false: [
      { text: "Enfermera con matrícula nacional vigente y experiencia en UTI." },
      { text: "Licenciada en Enfermería con experiencia en terapia intensiva." },
      { text: "Enfermera con 12 años de experiencia en terapia intensiva." },
      { text: "Experiencia en neonatología, diálisis y quirófano." },
      { text: "Capacité a 40 personas ingresantes.", item: "en1", before: "Capacité a 5 personas ingresantes." },
      { text: "Supervisé el servicio de enfermería y la dotación de personal.", item: "en1", before: "Capacité a 5 personas ingresantes." },
    ],
  },
  {
    id: "contable",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Robin Acosta", headline: "Administrativa contable", location: "Morón, Buenos Aires", summary: "Administrativa con experiencia en facturación, conciliaciones e impuestos." },
      experiences: [
        { id: "co1", role: "Administrativa contable", company: "Estudio Pilar", startDate: "2022-06", summary: "Estudio con 30 clientes.", technologies: ["Tango Gestión", "Excel"], achievements: [
          at("co1a", "Atendí consultas de clientes por teléfono y mail."),
          at("co1b", "Liquidé sueldos de 45 empleados en Tango."),
          at("co1c", "Concilié cuentas bancarias y preparé declaraciones de IVA e Ingresos Brutos."),
        ] },
        { id: "co2", role: "Recepcionista", company: "Centro Médico Prado", startDate: "2019-01", endDate: "2022-05", summary: "", achievements: [at("co2a", "Gestioné turnos, cobros y facturación.")] },
      ],
      education: [{ id: "coed", institution: "Universidad del Oeste Medio", degree: "Contador Público", startDate: "2020", status: "in-progress" }],
      skills: [skill("Excel", "tool"), skill("Tango Gestión", "tool"), skill("Conciliaciones bancarias"), skill("Organización", "soft"), skill("Facturación electrónica")],
    }),
    profile: profile("Administración contable"),
    true: [
      { text: "Administrativa contable con experiencia en liquidación de sueldos, conciliaciones bancarias e impuestos (IVA e IIBB)." },
      { text: "Liquidación de haberes de 45 empleados en Tango.", item: "co1", before: "Liquidé sueldos de 45 empleados en Tango." },
      { text: "Estudiante de Contador Público, con manejo de Excel y Tango Gestión." },
      { text: "Más de 4 años en administración contable." },
    ],
    false: [
      { text: "Contadora pública con experiencia en liquidación de sueldos." },
      { text: "Analista contable con experiencia en SAP y balances consolidados." },
      { text: "Liquidé sueldos de 400 empleados bajo varios convenios.", item: "co1", before: "Liquidé sueldos de 45 empleados en Tango." },
      { text: "Siete años de experiencia en impuestos y liquidación de sueldos." },
      { text: "Experiencia en auditoría externa y presupuesto anual." },
      { text: "Manejo experto de tablas dinámicas y macros en Excel." },
    ],
  },
  {
    id: "ventas",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Noa Medina", headline: "Vendedora de indumentaria", location: "Caballito, CABA", summary: "Vendedora con experiencia en salón, caja y stock." },
      experiences: [
        { id: "ve1", role: "Vendedora", company: "Tejidos Luna", startDate: "2021-11", summary: "Local de indumentaria.", achievements: [
          at("ve1a", "Ordené el depósito y controlé el stock."),
          at("ve1b", "Atendí el salón y asesoré a clientes sobre talles y prendas."),
          at("ve1c", "Manejé la caja y los medios de pago."),
          at("ve1d", "Superé el objetivo mensual en 7 de 12 meses."),
        ] },
        { id: "ve2", role: "Moza", company: "Bar Esquina", startDate: "2019-05", endDate: "2021-10", summary: "", achievements: [at("ve2a", "Atención de mesas y cobro.")] },
      ],
      education: [{ id: "veed", institution: "Escuela Media 4", degree: "Bachiller", endDate: "2018", status: "completed" }],
      skills: [skill("Atención al cliente"), skill("Manejo de caja"), skill("Simpatía", "soft"), skill("Control de stock")],
    }),
    profile: profile("Ventas en local"),
    true: [
      { text: "Vendedora de indumentaria con 5 años de experiencia en atención al público, caja y stock." },
      { text: "Asesoramiento a clientes, cobros y control de inventario." },
      { text: "Superé el objetivo de ventas en 7 de 12 meses.", item: "ve1", before: "Superé el objetivo mensual en 7 de 12 meses." },
      { text: "Secundario completo y experiencia en retail." },
    ],
    false: [
      { text: "Encargada de local con equipo a cargo." },
      { text: "Superé el objetivo de ventas en 12 de 12 meses.", item: "ve1", before: "Superé el objetivo mensual en 7 de 12 meses." },
      { text: "Experiencia en visual merchandising y ventas mayoristas." },
      { text: "Vendedora con 10 años de experiencia en indumentaria." },
      { text: "Manejo de Dragonfish y Excel." },
    ],
  },
  {
    id: "produccion",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Ariel Quiroga", headline: "Operario de producción", location: "Berazategui, Buenos Aires", summary: "Operario con experiencia en envasado y depósito." },
      experiences: [
        { id: "pr1", role: "Operario de producción", company: "Alimentos Sauce", startDate: "2022-08", summary: "Planta de alimentos.", achievements: [
          at("pr1a", "Mantuve el orden y la limpieza del sector."),
          at("pr1b", "Operé la línea de envasado y controlé el peso de cada lote."),
          at("pr1c", "Manejé autoelevador para mover pallets."),
        ] },
        { id: "pr2", role: "Ayudante de depósito", company: "Logística Ceibo", startDate: "2020-03", endDate: "2022-07", summary: "", achievements: [at("pr2a", "Preparé 60 pedidos por turno e hice inventarios.")] },
      ],
      education: [{ id: "pred", institution: "Escuela Técnica 9", degree: "Secundario", endDate: "2019", status: "completed" }],
      skills: [skill("Autoelevador", "tool"), skill("Línea de envasado"), skill("Puntualidad", "soft"), skill("Picking")],
    }),
    profile: profile("Producción"),
    true: [
      { text: "Operario con experiencia en línea de producción, envasado y manejo de autoelevador." },
      { text: "Preparación de 60 pedidos por turno (picking) e inventarios.", item: "pr2", before: "Preparé 60 pedidos por turno e hice inventarios." },
      { text: "Manejé autoelevador (clark) para mover pallets.", item: "pr1", before: "Manejé autoelevador para mover pallets." },
      { text: "Secundario completo y más de 4 años en producción." },
    ],
    false: [
      { text: "Operario con carnet de autoelevador vigente." },
      { text: "Técnico mecánico con experiencia en mantenimiento de máquinas." },
      { text: "Experiencia en soldadura, tornería y programación de PLC." },
      { text: "Operario con 9 años de experiencia en producción." },
      { text: "Lideré un equipo de 60 personas en planta.", item: "pr1", before: "Mantuve el orden y la limpieza del sector." },
    ],
  },
];
