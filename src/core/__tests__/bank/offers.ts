/**
 * Eighteen fixed postings, three per trade.
 *
 * Fifteen follow postings that were really published in Argentina between May
 * and December 2026, read on 24 December 2026: same requirements, order and
 * way of asking (their typos and long lists included), shortened, with the
 * company and place names changed. QA 3, producción 1 and enfermería 3 were
 * written for the bench.
 *
 * `asks` is what a careful reader would say about each requirement for the
 * matching person in people.ts: written by hand, before the engine that has to
 * reproduce it. "si" = the person's own data proves it; "no" = the data says
 * they don't meet it or nothing shows it; "preguntar" = only they can tell.
 */
export type Kind = "excluyente" | "obligatorio" | "deseable" | "mencionado";
export type Verdict = "si" | "no" | "preguntar";
export interface Ask { find: RegExp; kind: Kind | Kind[]; verdict: Verdict }
export interface Offer { id: string; person: string; /** Which line of the current job should come first for this posting. */ lead: RegExp; text: string; asks: Ask[] }

const a = (find: RegExp, kind: Kind | Kind[], verdict: Verdict): Ask => ({ find, kind, verdict });

export const OFFERS: Offer[] = [
  {
    id: "qa-1", person: "qa", lead: /postman|regresi[oó]n|defectos/i,
    text: `QA Manual - Remoto
¿Qué hace la compañía?
Importante compañía de tecnología con foco en innovación y transformación digital.
¿Qué necesitás para ser parte del equipo?
A nivel personal:
* Proactividad, con iniciativa y orientación a resultados.
* Capacidad para resolver problemas de manera autónoma.
A nivel técnico:
* Experiencia en testing manual de aplicaciones web/API.
* Manejo de Postman (o herramienta similar) para testing de APIs.
* Manejo de herramientas de desarrollador del navegador (F12 / DevTools) para inspección de Front.
* Conocimiento de JSON y lectura de respuestas de API.
Será valorado contar con:
* Experiencia en proyectos con arquitectura de microservicios.
¿Qué vas a hacer?
* Diseño y ejecución de casos de prueba manuales sobre Front y Back.
* Detección, documentación y seguimiento de bugs.
¿Qué ofrecen?
* Relación de dependencia directa.
* Prepaga de primer nivel.`,
    asks: [a(/testing manual/i, "obligatorio", "si"), a(/postman/i, "obligatorio", "si"), a(/devtools/i, "obligatorio", "no"), a(/json/i, "obligatorio", "no"), a(/microservicios/i, "deseable", "no")],
  },
  {
    id: "qa-2", person: "qa", lead: /postman|regresi[oó]n|jira/i,
    text: `Analista QA Funcional / Automatizador
Con más de 9 años de experiencia, desarrollamos software para distintos rubros.
Principales funciones
* Realizar pruebas funcionales, regresión, smoke, integración y exploratorias.
* Ejecutar pruebas de APIs y validaciones básicas mediante SQL.
Skills requeridos:
* 1 a 3 años de experiencia en QA/testing.
* Experiencia en testing funcional de aplicaciones móviles Android e iOS.
* Manejo de herramientas de gestión de incidencias, idealmente Jira o Azure DevOps.
* Conocimientos de API Testing, idealmente Postman.
* Conocimientos básicos de SQL.
* Deseable manejo de Appium, Selenium, Playwright o Cypress.
* Deseable conocimiento de Git y CI/CD.
* Conocimientos de metodologías ágiles (Scrum/Kanban).`,
    asks: [a(/1 a 3 años/i, "obligatorio", "si"), a(/android/i, "obligatorio", "no"), a(/jira/i, "obligatorio", "si"), a(/api testing/i, "obligatorio", "si"), a(/\bsql\b/i, "obligatorio", "si"), a(/playwright/i, "deseable", "si"), a(/\bgit\b/i, "deseable", "si"), a(/ci\/cd/i, "deseable", "no"), a(/scrum/i, "obligatorio", "si")],
  },
  {
    id: "qa-3", person: "qa", lead: /postman|jira/i,
    text: `QA Tester Semi Senior
Buscamos una persona para probar una app de pagos. Vas a escribir casos de prueba, reportar errores en Jira y probar servicios con Postman. Es excluyente tener inglés avanzado (C1) porque el equipo está en Canadá. Pedimos mínimo 2 años de experiencia en testing. Suma puntos si conocés Cypress.`,
    asks: [a(/jira/i, ["mencionado", "obligatorio"], "si"), a(/postman/i, ["mencionado", "obligatorio"], "si"), a(/ingl[eé]s/i, "excluyente", "no"), a(/2 años/i, "obligatorio", "si"), a(/cypress/i, "deseable", "no")],
  },
  {
    id: "soc-1", person: "soc", lead: /active directory|phishing/i,
    text: `Analista SOC JR
Monitorear alertas y eventos de seguridad en las plataformas SIEM/SOC asignadas.
Investigar eventos utilizando información disponible en SIEM, EDR/XDR y otras fuentes de seguridad.
Requisitos:
Formación en Seguridad Informática, Sistemas, Redes, Telecomunicaciones o carreras afines en curso (Deseable).
1-2 años de Experiencia en puestos similares
Manejo básico de SIEM: consulta de eventos, búsqueda de indicadores, revisión de alertas y generación de casos.
Conocimientos básicos de EDR/XDR.
Conocimientos básicos de TCP/IP, DNS, HTTP/HTTPS, SMTP, SSH y VPN (Deseable).
Conocimientos básicos de Active Directory, autenticación, usuarios, grupos, privilegios y GPO.
Conocimientos básicos de MITRE ATT&CK (Deseable).
Conocimientos básicos de phishing, malware, ransomware, credential theft y escalamiento de privilegios.
Conocimientos básicos de scripting, preferentemente Python, PowerShell o Bash (Deseable).
Certificaciones deseables: CompTIA Security+, SC-200 (Deseable).
¿Por qué elegirnos?
Somos una empresa con ADN emprendedor.`,
    asks: [a(/1-2 años/i, "obligatorio", "no"), a(/siem/i, ["obligatorio", "mencionado"], "si"), a(/edr/i, ["obligatorio", "mencionado"], "no"), a(/tcp\/ip/i, "deseable", "si"), a(/active directory/i, "obligatorio", "si"), a(/mitre/i, "deseable", "no"), a(/phishing/i, "obligatorio", "si"), a(/python/i, "deseable", "no"), a(/security\+/i, "deseable", "no")],
  },
  {
    id: "soc-2", person: "soc", lead: /phishing|pedidos por d[ií]a/i,
    text: `Analista Junior de Ciberseguridad
Empresa con más de 20 años de experiencia y profundo conocimiento en ciberseguridad.
Serás Responsable Por
* Monitorear y analizar alertas de seguridad en plataformas SIEM y EDR/XDR (QRadar, Cortex XDR, entre otras), en turnos rotativos 12x36.
* Registrar cada caso en el sistema de tickets de forma clara y completa.
Requisitos
* Técnico o tecnólogo en Ingeniería de Sistemas, Informática, Ciberseguridad, Redes o carreras afines.
* Al menos 1 año de experiencia en SOC, monitoreo de seguridad, NOC o soporte TI.
* Conocimientos de redes (TCP/IP, DNS, HTTP, correo) y de sistemas operativos Windows y Linux.
* Conocimiento de herramientas SIEM y EDR/XDR, y de los ataques más comunes (phishing, malware, ransomware).
* Disponibilidad para turnos rotativos 24x7, incluidos noches, fines de semana y feriados.
Será Un Plus Si Además Tienes
* Certificación como CompTIA Security+, CySA+ o Microsoft SC-200.
* Inglés técnico intermedio, a nivel de lectura.`,
    asks: [a(/t[eé]cnico o tecn/i, "obligatorio", "no"), a(/1 año/i, "obligatorio", "si"), a(/redes/i, "obligatorio", "si"), a(/linux/i, "obligatorio", "si"), a(/siem/i, "obligatorio", "si"), a(/edr/i, "obligatorio", "no"), a(/24x7/i, "obligatorio", "preguntar"), a(/security\+/i, "deseable", "no"), a(/ingl[eé]s/i, "deseable", "si")],
  },
  {
    id: "soc-3", person: "soc", lead: /phishing|active directory/i,
    text: `Tier 1 Junior SOC Analyst
What You'll Do
* Monitor SIEM dashboards and security alerts.
* Document security events, prepare incident reports.
Must-Have Skills & Experience:
* 0-2 years of experience in cybersecurity or a related IT field.
* Basic knowledge of SIEM platforms, security monitoring, and log analysis.
* Understanding of network protocols, firewalls, IDS/IPS, and endpoint security solutions.
* Ability to work in a 24/7 SOC environment (shifts may be required).
Bonus Skills (Nice to Have):
* Experience with Splunk, QRadar, ArcSight, or other SIEM tools.
* Knowledge of malware analysis, threat intelligence, and scripting (Python, PowerShell, Bash).
* Security certifications such as CompTIA Security+, CEH, or SANS GSEC (preferred but not required).`,
    asks: [a(/siem platforms|\bsiem\b/i, ["obligatorio", "mencionado"], "si"), a(/log analysis/i, "obligatorio", "si"), a(/firewalls/i, "obligatorio", "no"), a(/24\/7/i, "obligatorio", "preguntar"), a(/splunk/i, "deseable", "no"), a(/malware analysis/i, "deseable", "no"), a(/security\+/i, "deseable", "no")],
  },
  {
    id: "enf-1", person: "enfermeria", lead: /signos vitales|historia cl[ií]nica/i,
    text: `Enfermeros/as Profesionales UTI (Plazo fijo)
Entre sus principales responsabilidades se encuentran:
* Realizar el control de signos vitales de los pacientes que se encuentran en la unidad.
* Realizar el pase de guardia y sus registros correspondientes.
¿Qué buscamos?
* Título de Enfermero/a Profesional o Licenciatura (Excluyente)
* Matrícula Nacional Vigente (Excluyente)
* Experiencia previa de un año en áreas de cirugía o quirúrgicas (deseable).
* Manejo de herramientas del paquete Office.
Se valorará especialmente:
* Curso de manejo del dolor.
* Curso de atención al paciente crítico.
Beneficios
* Comedor en las instalaciones.`,
    asks: [a(/t[ií]tulo de enfermer/i, "excluyente", "si"), a(/matr[ií]cula/i, "excluyente", "preguntar"), a(/un año/i, "deseable", "no"), a(/office/i, "obligatorio", "no"), a(/dolor/i, "deseable", "no"), a(/paciente cr[ií]tico/i, "deseable", "si")],
  },
  {
    id: "enf-2", person: "enfermeria", lead: /signos vitales|medicaci[oó]n/i,
    text: `Supervisor/a de Enfermería
Importante Sanatorio se encuentra en la búsqueda de Licenciados/as en Enfermería con marcada vocación de liderazgo.
Requisitos Excluyentes
* Formación: Licenciatura en Enfermería (Título y Matrícula Nacional vigente).
* Experiencia: Mínimo de 3 a 4 años en posiciones de supervisión o coordinación en instituciones de salud.
* Conocimientos: Sólida experiencia técnica en Internación General y cuidados críticos.
Principales Responsabilidades
* Supervisar la dotación del personal y la distribución de tareas.
Condiciones de Contratación
* Zona de trabajo: Zona Oeste
* Horario: Lunes a Sabados - Turno Mañana`,
    asks: [a(/licenciatura en enfermer/i, "excluyente", "no"), a(/matr[ií]cula/i, "excluyente", "preguntar"), a(/3 a 4 años/i, "excluyente", "no"), a(/internaci[oó]n general/i, "excluyente", "si"), a(/cuidados cr[ií]ticos/i, "excluyente", "si")],
  },
  {
    id: "enf-3", person: "enfermeria", lead: /historia cl[ií]nica|signos vitales/i,
    text: `Enfermero de Terapia Intensiva
Importante empresa de Salud se encuentra en la busqueda de enfermeros.
Requisitos
Se requiere contar con experiencia comprobable en terapia intensiva de al menos 2 años.
Matrícula Provincial y Nacional vigente.
Manejo de historia clínica electrónica.
Turno Disponible: Turno noche (noche por medio de 21 a 07hs)`,
    asks: [a(/2 años/i, "obligatorio", "si"), a(/matr[ií]cula/i, ["obligatorio", "excluyente"], "preguntar"), a(/historia cl[ií]nica/i, "obligatorio", "si"), a(/turno noche/i, "obligatorio", "preguntar")],
  },
  {
    id: "con-1", person: "contable", lead: /sueldos/i,
    text: `Analista de liquidación de haberes
Dentro de sus tareas se encuentran:
* Incorporar al sistema Tango las novedades del personal para generar la liquidación del mes.
* Generar los archivos para acreditación de remuneraciones y emitir recibos de haberes.
Requisitos:
* Formacion universitaria como contador publico o adm de empresas, no excluyente.
* Experiencia minima de 3 años en tareas similares.
* Conocimiento de la legislacion laboral vigente y actualizaciones en la materia.
* Sera valorada experiencia en sistema TANGO SUELDOS. No excluyente.
Beneficios
Se ofrece trabajo en relacion de dependencia. Jornada full time.`,
    asks: [a(/contador publico/i, "deseable", "no"), a(/3 años/i, "obligatorio", "si"), a(/legislacion laboral/i, "obligatorio", "no"), a(/tango/i, ["deseable", "mencionado"], "si")],
  },
  {
    id: "con-2", person: "contable", lead: /concili/i,
    text: `Analista Contable Semi Senior
Principales tareas y responsabilidades:
- Registración de asientos contables y conciliaciones bancarias.
- Liquidación de impuestos nacionales y provinciales (IVA, Ingresos Brutos, Ganancias) y presentación de declaraciones juradas.
Requisitos:
- Estudiante avanzado/a o graduado/a en Contador Público.
- Experiencia de 2 a 4 años en posiciones similares.
- Conocimiento de normativa impositiva argentina y aplicativos de ARCA.
- Manejo de Excel a nivel intermedio/avanzado y de sistemas de gestión (ERP).
Ofrecemos:
- Modalidad de trabajo remota.`,
    asks: [a(/estudiante avanzado/i, "obligatorio", "si"), a(/2 a 4 años/i, "obligatorio", "si"), a(/arca/i, "obligatorio", "no"), a(/excel/i, "obligatorio", "si"), a(/conciliaciones bancarias/i, "mencionado", "si"), a(/impuestos/i, "mencionado", "si")],
  },
  {
    id: "con-3", person: "contable", lead: /sueldos/i,
    text: `Analista de Liquidación de Sueldos
Con más de 100 años de historia, seguimos creciendo.
Requisitos:
* Formación en Recursos Humanos, Administración de Empresas, Contabilidad o carreras afines.
* Experiencia en liquidación de haberes para dotaciones mayores a 400 personas.
* Manejo avanzado de Tango Gestión, módulo Sueldos (excluyente).
* Sólido manejo de Excel (tablas dinámicas y fórmulas) (excluyente).
* Conocimientos de legislación laboral, convenios colectivos y normativa previsional vigente.`,
    asks: [a(/liquidaci[oó]n de haberes/i, "obligatorio", "si"), a(/tango/i, "excluyente", "si"), a(/excel/i, "excluyente", "si"), a(/legislaci[oó]n laboral/i, "obligatorio", "no"), a(/convenios colectivos/i, "obligatorio", "no")],
  },
  {
    id: "ven-1", person: "ventas", lead: /asesor|stock/i,
    text: `Vendedor/a Encargada de local (indumentaria femenina)
Serán sus principales responsabilidades:
* Atención profesional y personalizada a los clientes.
* Controlar inventarios periódicos.
Son requisitos para el puesto:
* Secundario Completo (Excluyente)
* Experiencia en posiciones de Vendedor/a en Industria Textil (al menos 3 años)
* Vocación de servicio y atención al cliente.
* Buen manejo de Excel y Sistema de Gestión (Open, Lince o similar).
* Se valorará experiencia en venta Mayorista.
Se ofrece:
* Excelente Clima laboral.`,
    asks: [a(/secundario/i, "excluyente", "si"), a(/3 años/i, "obligatorio", "si"), a(/atenci[oó]n al cliente/i, "obligatorio", "si"), a(/excel/i, "obligatorio", "no"), a(/mayorista/i, "deseable", "no")],
  },
  {
    id: "ven-2", person: "ventas", lead: /caja|asesor|stock/i,
    text: `VENDEDORES/AS DE TIENDA - INDUMENTARIA INFANTIL
Principales responsabilidades
* Realizar cobros y operar el sistema de ventas.
* Colaborar con la recepción de mercadería, el control de stock y los inventarios.
Requisitos
* Experiencia mínima de 1 año en atención al público, preferentemente en venta de indumentaria o retail.
* Experiencia en manejo de caja y medios de pago.
* Secundario completo.
* Disponibilidad para trabajar jornada completa, con horarios rotativos, fines de semana y feriados.
* Se valorará experiencia en indumentaria infantil.
Condiciones de la posición
* Modalidad: presencial.`,
    asks: [a(/1 año/i, "obligatorio", "si"), a(/manejo de caja/i, "obligatorio", "si"), a(/secundario/i, "obligatorio", "si"), a(/fines de semana/i, "obligatorio", "preguntar"), a(/infantil/i, "deseable", "no"), a(/control de stock/i, "mencionado", "si")],
  },
  {
    id: "ven-3", person: "ventas", lead: /objetivo|asesor|stock/i,
    text: `Vendedora de Indumentaria femenina
¿Cuáles son los requisitos?
* Contar con al menos 3 años de experiencia previa como vendedora de local de indumentaria femenina (excluyente)
* Contar con habilidades comerciales, vocación de servicio, y un excelente trato interpersonal
* Tener una fuerte orientación al cumplimiento de objetivos (excluyente)
* Estudios secundarios completos (excluyente)
* Contar con disponibilidad full time (lunes a sábados de 10 a 19 hs) (excluyente)
Responsabilidades:
* Asistir en el control de stock y organización de la mercadería
* Colaborar con acciones de visual merchandising
Lugar de trabajo: Capital federal`,
    asks: [a(/3 años/i, "excluyente", "si"), a(/cumplimiento de objetivos/i, "excluyente", "si"), a(/secundarios completos/i, "excluyente", "si"), a(/lunes a s[aá]bados/i, "excluyente", "preguntar"), a(/visual merchandising/i, "mencionado", "no")],
  },
  {
    id: "pro-1", person: "produccion", lead: /autoelevador/i,
    text: `Operario/a de Autoelevador
Requisitos:
Formación: Secundario completo (excluyente).
Experiencia: en posiciones similares, mínimo 2 años.
Carnet de operador de autoelevador vigente (excluyente).
Disponibilidad: para trabajar en turnos rotativos.
Zona de trabajo: Berazategui`,
    asks: [a(/secundario/i, "excluyente", "si"), a(/2 años/i, "obligatorio", "si"), a(/carnet/i, "excluyente", "preguntar"), a(/turnos rotativos/i, "obligatorio", "preguntar")],
  },
  {
    id: "pro-2", person: "produccion", lead: /l[ií]nea de envasado/i,
    text: `OPERARIO
Buscamos para importante empresa del rubro alimenticio con presencia regional en 13 países de Latinoamérica.
Tareas para desarrollar:
* Manejar y controlar las maquinarias y herramientas necesarias para la producción.
* Ejecución de tareas de limpieza de planta.
Requisitos del puesto:
* Secundario completo.
* Residir en zona: Berazategui, Quilmes, Florencio Varela
* Experiencia en manejo de máquinas en línea de producción continua, procesos o similar. Preferentemente en rubro alimenticio.
* Disponibilidad para trabajar en turnos rotativos. Fin de semana.
* Se valoran las personas con iniciativa, autónomas y que saben trabajar en equipo.`,
    asks: [a(/secundario/i, "obligatorio", "si"), a(/residir/i, "obligatorio", "si"), a(/l[ií]nea de producci[oó]n/i, "obligatorio", "si"), a(/turnos rotativos/i, "obligatorio", "preguntar")],
  },
  {
    id: "pro-3", person: "produccion", lead: /autoelevador/i,
    text: `Operario Zona Villa Clara - Eventual
Somos la distribuidora líder en Argentina, a lo largo de nuestros 70 años de historia.
Las tareas a desarrollar serán:
* Preparar pedidos en la línea de producción
* Realizar el control y seguimiento de stock
Requisitos:
* Secundario completo con analítico en mano (excluyente)
* Disponibilidad para trabajar en turnos rotativos mañana tarde / noche
* Vivir en las cercanías de Villa Clara
* Movilidad propia (excluyente)
* Experiencia en manejo de equipos de movimientos (autoelevador y apilador eléctricos(Deseable)
* Conocimiento en depósitos: picking, inventarios.`,
    asks: [a(/secundario/i, "excluyente", "si"), a(/turnos rotativos/i, "obligatorio", "preguntar"), a(/villa clara/i, "obligatorio", "preguntar"), a(/movilidad propia/i, "excluyente", "preguntar"), a(/autoelevador/i, "deseable", "si"), a(/picking/i, "obligatorio", "si")],
  },
];
