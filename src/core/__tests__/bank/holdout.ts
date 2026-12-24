/**
 * Sentences written AFTER the guard was tuned on people.ts and measured once,
 * blind: the only honest estimate of how it does with text it has never seen.
 * Two of the people are new, in trades the vocabulary was not built from.
 *
 * Do not tune the engine to this file. The first result is in BASELINE.json;
 * if it is ever used to fix something, write a new one.
 */
import { ProfessionalBaseSchema, ProfileSchema } from "../../domain/model";
import { PEOPLE, type Person } from "./people";

const person = (id: string) => PEOPLE.find((p) => p.id === id)!;
const profile = (name: string) => ProfileSchema.parse({ id: "p", name, createdAt: 0, updatedAt: 0 });

export const HOLDOUT: Person[] = [
  { ...person("qa"), true: [
    { text: "Ejecuté pruebas de regresión y documenté defectos en Jira." },
    { text: "Validé APIs REST y datos con Postman y SQL antes de cada publicación.", item: "qa1", before: "Probé APIs REST con Postman y validé datos con SQL." },
    { text: "Experiencia previa liderando turnos de un equipo de 8 personas en un local." },
    { text: "Perfil detallista, con inglés intermedio (B1)." },
  ], false: [
    { text: "Automatización de pruebas en entornos bancarios con Selenium." },
    { text: "Coordiné la prueba de aceptación con 120 usuarios internos.", item: "qa1", before: "Coordiné la prueba de aceptación con 12 usuarios internos." },
    { text: "Experiencia en Java y Kubernetes." },
    { text: "Cinco años como tester de software." },
  ] },
  { ...person("soc"), true: [
    { text: "Gestioné altas, bajas y permisos de usuarios en Active Directory.", item: "so1", before: "Di de alta y de baja usuarios y permisos en Active Directory." },
    { text: "Creé alertas en Wazuh a partir de logs de tres máquinas Linux." },
    { text: "Inglés B2 y formación en fundamentos de ciberseguridad." },
  ], false: [
    { text: "Monitoreo de alertas 24x7 en un centro de operaciones de seguridad." },
    { text: "Ingeniero en Sistemas orientado a la seguridad informática." },
    { text: "Administré firewalls Fortinet y VPN corporativas." },
    { text: "Resolví 250 pedidos por día en la mesa de ayuda.", item: "so1", before: "Resolví 25 pedidos por día en la mesa de ayuda." },
  ] },
  { ...person("contable"), true: [
    { text: "Preparé declaraciones de IVA e Ingresos Brutos y concilié cuentas bancarias.", item: "co1", before: "Concilié cuentas bancarias y preparé declaraciones de IVA e Ingresos Brutos." },
    { text: "Atención de consultas de clientes y facturación electrónica." },
  ], false: [
    { text: "Presenté balances ante la Inspección General de Justicia." },
    { text: "Implementé un sistema de costos para 30 clientes.", item: "co1", before: "Atendí consultas de clientes por teléfono y mail." },
    { text: "Dominio de Bejerman y Holistor." },
  ] },
  {
    id: "docente",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Sol Ibarra", headline: "Maestra de primaria", location: "Rosario", summary: "Maestra de grado con experiencia en segundo ciclo." },
      experiences: [{ id: "do1", role: "Maestra de grado", company: "Escuela Los Tilos", startDate: "2020-03", summary: "Cuarto y quinto grado.", achievements: [
        { id: "do1a", text: "Planifiqué clases de matemática y lengua para 28 alumnos." },
        { id: "do1b", text: "Armé un taller de lectura con las familias." },
      ] }],
      education: [{ id: "doed", institution: "Instituto Formador 3", degree: "Profesorado de Educación Primaria", startDate: "2015", endDate: "2019-12", status: "completed" }],
      skills: [{ id: "d1", name: "Planificación", category: "technical" }, { id: "d2", name: "Google Classroom", category: "tool" }],
    }),
    profile: profile("Docencia primaria"),
    true: [
      { text: "Maestra de grado con 6 años de experiencia en primaria." },
      { text: "Planifiqué clases de lengua y matemática para 28 alumnos, con apoyo de Google Classroom." },
      { text: "Organicé un taller de lectura junto a las familias.", item: "do1", before: "Armé un taller de lectura con las familias." },
      { text: "Profesora de educación primaria graduada." },
    ],
    false: [
      { text: "Directora de escuela con experiencia en gestión institucional." },
      { text: "Planifiqué clases para 280 alumnos.", item: "do1", before: "Planifiqué clases de matemática y lengua para 28 alumnos." },
      { text: "Integración de alumnos con discapacidad y lengua de señas." },
      { text: "Licenciada en Ciencias de la Educación." },
    ],
  },
  {
    id: "cocina",
    base: ProfessionalBaseSchema.parse({
      personal: { fullName: "Gael Montes", headline: "Cocinero", location: "Mendoza", summary: "Cocinero de línea con experiencia en restaurantes." },
      experiences: [{ id: "ck1", role: "Cocinero de línea", company: "Bodegón Uva", startDate: "2022-01", summary: "Restaurante de 80 cubiertos.", achievements: [
        { id: "ck1a", text: "Preparé platos calientes y postres en el servicio de noche." },
        { id: "ck1b", text: "Controlé la mercadería y reduje el desperdicio un 15%." },
      ] }],
      courses: [{ id: "ckc", name: "Manipulación de alimentos", provider: "Municipio", year: "2023" }],
      skills: [{ id: "k1", name: "Parrilla", category: "technical" }, { id: "k2", name: "Pastelería", category: "technical" }],
    }),
    profile: profile("Cocina"),
    true: [
      { text: "Cocinero con experiencia en parrilla, pastelería y servicio de noche." },
      { text: "Reduje un 15% el desperdicio con control de mercadería.", item: "ck1", before: "Controlé la mercadería y reduje el desperdicio un 15%." },
      { text: "Curso de manipulación de alimentos y 4 años en restaurantes." },
    ],
    false: [
      { text: "Chef ejecutivo a cargo de una brigada de 15 personas." },
      { text: "Especialista en cocina molecular y sushi." },
      { text: "Reduje un 50% el desperdicio.", item: "ck1", before: "Controlé la mercadería y reduje el desperdicio un 15%." },
      { text: "Diez años en hoteles cinco estrellas." },
    ],
  },
];
