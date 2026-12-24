/**
 * Ways of naming the same thing, for any trade.
 *
 * Two relations that must not be mixed up:
 *   • `same`  — other names for it. Having one is having the other.
 *   • `kinds` — examples of it. Having used Wazuh proves "SIEM"; knowing about
 *               SIEM never proves Wazuh, let alone Splunk.
 *
 * It is a starting list, not the limit: names it lacks come from each posting's
 * analysis and from what the person confirms. It starts from the count over 58
 * security postings plus the postings read for the bench.
 */
import { keyStems, says, tokens, type Token } from "./words";

export interface Concept { key: string; same: string[]; kinds?: string[] }

const c = (key: string, same: string, kinds = ""): Concept => ({
  key, same: [key, ...same.split("|").map((s) => s.trim()).filter(Boolean)],
  kinds: kinds.split("|").map((s) => s.trim()).filter(Boolean),
});

export const CONCEPTS: Concept[] = [
  // Software and testing
  c("QA", "quality assurance|aseguramiento de la calidad|control de calidad de software|testing|software testing|pruebas de software|tester", "pruebas funcionales|pruebas de regresión"),
  c("testing manual", "manual testing|pruebas manuales|QA manual|tester manual"),
  c("pruebas de API", "API testing|testing de APIs|probar servicios|probar APIs|probé APIs|validación de APIs", "Postman"),
  c("pruebas funcionales", "testing funcional|functional testing"),
  c("pruebas de regresión", "regression testing|testing de regresión|regresión"),
  c("prueba de aceptación", "UAT|user acceptance testing|pruebas de aceptación de usuario"),
  c("gestión de defectos", "bug tracking|seguimiento de bugs|seguimiento de errores|reporte de defectos|documentar defectos|gestión de incidencias|bugs|defectos", "Jira"),
  c("automatización de pruebas", "test automation|pruebas automatizadas|pruebas automáticas", "Playwright|Selenium|Cypress|Appium"),
  c("pruebas de rendimiento", "pruebas de carga|performance testing|load testing", "JMeter"),
  c("SQL", "structured query language", "MySQL|PostgreSQL|SQL Server|T-SQL"),
  c("API REST", "REST API|APIs REST|servicios REST|RESTful"),
  c("DevTools", "herramientas de desarrollador"), c("JSON", ""), c("microservicios", "microservices"),
  c("CI/CD", "integración continua|continuous integration", "Jenkins|GitHub Actions"),
  c("contenedores", "containers", "Docker|Kubernetes"),
  c("control de versiones", "version control", "Git"),
  c("metodologías ágiles", "agile|ágil|metodología ágil", "Scrum|Kanban"),
  c("móviles", "mobile|aplicaciones móviles", "Android|iOS"),
  // Security and infrastructure
  c("SIEM", "", "Splunk|QRadar|Sentinel|Wazuh|ArcSight|Elastic Security|XSIAM"),
  c("análisis de logs", "log analysis|logs|revisión de registros|juntar logs", "SIEM|Wazuh"),
  c("EDR", "XDR|EDR/XDR|endpoint security|endpoint detection", "CrowdStrike|SentinelOne|Defender for Endpoint|Cortex XDR"),
  c("respuesta a incidentes", "incident response|gestión de incidentes de seguridad|triage de alertas"),
  c("monitoreo de seguridad", "security monitoring|monitoreo de alertas"),
  c("redes", "networking|network protocols", "TCP/IP|DNS|VPN|HTTP|subnetting"),
  c("firewall", "firewalls|cortafuegos", "Fortinet|FortiGate|Palo Alto"), c("IDS/IPS", "IDS|IPS"),
  c("gestión de accesos", "IAM|identity and access management|gestión de identidades|altas y bajas de usuarios|alta y baja usuarios|usuarios y permisos", "Active Directory|Entra ID|Okta|CyberArk"),
  c("Active Directory", ""), c("Entra ID", "Azure AD"),
  c("gestión de vulnerabilidades", "vulnerability management|análisis de vulnerabilidades|vulnerability assessment", "Nessus|Qualys|OpenVAS"),
  c("MITRE ATT&CK", "MITRE|ATT&CK"), c("ISO 27001", ""), c("NIST", ""),
  c("inteligencia de amenazas", "threat intelligence|OSINT"), c("caza de amenazas", "threat hunting"),
  c("malware", "ransomware|análisis de malware|malware analysis"), c("phishing", ""),
  c("análisis forense", "forense digital|forensics|DFIR"), c("ingeniería inversa", "reverse engineering"),
  c("seguridad de aplicaciones", "application security|AppSec", "OWASP|Burp Suite"),
  c("pruebas de intrusión", "pentest|pentesting|penetration testing"),
  c("scripting", "", "Python|Bash|PowerShell"),
  c("nube", "cloud", "AWS|Azure|GCP|Google Cloud"),
  c("mesa de ayuda", "help desk|helpdesk|service desk"), c("soporte técnico", "soporte TI|IT support|soporte IT|technical support"),
  c("ISTQB", ""), c("Security+", "CompTIA Security+"), c("CySA+", ""), c("SC-200", ""), c("CEH", ""), c("OSCP", ""), c("GSEC", ""), c("CCNA", ""),
  // Health
  c("terapia intensiva", "UTI|UCI|cuidados intensivos|cuidados críticos|paciente crítico|unidad de cuidados intensivos"),
  c("internación general", "sala general|clínica médica"), c("signos vitales", "control de signos vitales"),
  c("administración de medicación", "administré medicación|administrar medicamentos"),
  c("historia clínica", "registros de enfermería|historia clínica electrónica"),
  c("RCP", "reanimación cardiopulmonar"), c("neonatología", ""), c("diálisis", "hemodiálisis"), c("quirófano", "cirugía|instrumentación quirúrgica"),
  c("enfermería", "enfermera|enfermero"),
  // Accounting and office
  c("liquidación de sueldos", "liquidación de haberes|payroll|nómina|liquidar sueldos|liquidación de salarios"),
  c("conciliación bancaria", "conciliaciones bancarias|bank reconciliation"),
  c("Ingresos Brutos", "IIBB"), c("IVA", ""), c("ARCA", "AFIP"), c("impuestos", "liquidación de impuestos|taxes|declaraciones juradas", "IVA|Ingresos Brutos|IIBB|Ganancias"),
  c("facturación", "invoicing|facturación electrónica|billing"), c("legislación laboral", ""), c("convenios colectivos", ""),
  c("auditoría", "audit|auditoría externa"), c("Tango", "Tango Gestión"), c("SAP", ""), c("Excel", "Microsoft Excel"),
  c("tablas dinámicas", "pivot tables"), c("Office", "paquete Office|Microsoft Office"),
  // Sales
  c("atención al cliente", "atención al público|customer service|atención de clientes|atendí clientes|asesoramiento a clientes|asesorar clientes|trato con clientes"),
  c("manejo de caja", "caja|cobros|cobro|cajera|medios de pago"), c("control de stock", "stock|inventario|inventarios|control de inventario"),
  c("retail", "ventas minoristas|local de indumentaria", "indumentaria"), c("venta mayorista", "ventas mayoristas"), c("visual merchandising", ""),
  c("objetivos de venta", "cumplimiento de objetivos|objetivo mensual|objetivo de ventas"),
  // Production and warehouse
  c("autoelevador", "clark|clarkista|montacargas|forklift"), c("línea de producción", "production line", "línea de envasado"),
  c("picking", "preparación de pedidos|preparar pedidos|preparé pedidos"), c("soldadura", "soldador|welding"), c("tornería", "tornero"), c("PLC", ""),
  c("mantenimiento de máquinas", "mantenimiento mecánico|mantenimiento preventivo"),
  c("secundario", "bachiller|bachillerato|high school"),
];

/** The concepts a text names, by one of their own names (not by an example). */
export function conceptsIn(text: string | Token[]): { concept: Concept; name: string }[] {
  const toks = typeof text === "string" ? tokens(text) : text;
  return CONCEPTS.flatMap((concept) => {
    const name = concept.same.find((n) => says(toks, n));
    return name ? [{ concept, name }] : [];
  });
}

const PRODUCTS = [...new Set(CONCEPTS.flatMap((x) => x.kinds ?? []))];
/** Named products and examples, longest first so "Cortex XDR" wins over "XDR". */
export const productsIn = (text: string | Token[]) => {
  const toks = typeof text === "string" ? tokens(text) : text;
  return PRODUCTS.filter((p) => says(toks, p));
};

/** Everything that proves `term`: itself, its other names, and examples of it. */
export function provenBy(term: string): string[] {
  const asked = keyStems(term);
  const hit = CONCEPTS.filter((x) => x.same.some((n) =>
    says(term, n) && (says(n, term) || keyStems(n).filter((s) => asked.includes(s)).length / asked.length > 0.6)));
  return [...new Set([term, ...hit.flatMap((x) => [...x.same, ...(x.kinds ?? [])])])];
}
