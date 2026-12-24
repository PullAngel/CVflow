<div align="center">

# CVFlow

**De "vi una oferta" a "CV listo para enviar" en menos de cinco minutos.**

Cargás tu historia profesional una vez. CVFlow arma el CV justo para cada aviso,<br>
con una IA que **propone** cambios y **nunca inventa** nada que no hayas hecho.

Gratis · Sin cuentas · Tus datos quedan en tu dispositivo · Código abierto (MIT)

<img src="docs/capturas/01-aviso-y-triage.png" alt="Adaptar: un aviso pegado y, abajo, qué tenés y qué te falta, sin IA" width="820">

</div>

---

## Qué hace

| | |
|---|---|
| 🗂️ **Una sola Base Profesional** | Tu experiencia, logros, estudios, idiomas y habilidades, en un solo lugar. Importás tu CV en PDF, Word o texto y se completa solo. |
| 🎯 **Perfiles, no copias** | "QA", "Ciberseguridad", "English"… Cada perfil es una forma de mostrar la misma Base: idioma, largo, tono y qué va primero. Cambiás un dato y cambia en todos. |
| 🔍 **¿Vale la pena postularse?** | Pegás el aviso y ves, sin IA, qué cumplís, qué te falta y si el aviso tiene señales raras. |
| ✍️ **Propuestas que vos aprobás** | La IA sugiere cambios uno por uno, con el antes y el después. Aceptás, editás o rechazás. Un control en tu dispositivo bloquea lo que tu Base no respalda. |
| 🧭 **Buscar ofertas** | Busca avisos que encajen con tus perfiles en portales y en las páginas de empleo de las empresas. |
| 📦 **Paquete listo** | CV en PDF, Word, Markdown o texto; correo, carta y mensaje para quien recluta; tus respuestas guardadas para los formularios. |

<!-- CAPTURA PENDIENTE: docs/capturas/05-propuestas.png — lista de propuestas con el antes y el después. Necesita la IA activa (clave de Gemini o CVFlow con Claude). -->
> 📷 **Captura pendiente:** propuestas de la IA con el antes y el después.

---

## Dos formas de usarlo

### 1. Dentro de Claude (sin clave, la más fácil)

CVFlow también corre como artefacto de Claude: la IA es tu propio Claude, sin API key ni configuración.

1. Abrí el link de **CVFlow con Claude** que te compartieron, con tu cuenta de claude.ai.
2. Cuando te lo pida, permití que use Claude y la base de datos del artefacto.
3. Listo: seguí los pasos de abajo.

En el artefacto, tus datos se guardan en el navegador y, además, en tu espacio privado de la base del artefacto, que nadie más lee.

> ¿Querés tu propia copia? `npm run build:artifact` genera `dist-artifact/`. Ver [`docs/CLAUDE_EN_ARTIFACT.md`](docs/CLAUDE_EN_ARTIFACT.md).

### 2. En la web (con tu clave gratuita de Gemini)

1. Entrá a **<https://pullangel.github.io/CVflow/>** desde el teléfono o la computadora.
2. Conseguí una clave gratis en <https://aistudio.google.com/apikey>.
3. En **Ajustes › Proveedor de IA**, pegala, elegí un modelo de la lista y tocá *Probar conexión*.

La clave queda solo en tu dispositivo y viaja únicamente a Google, en tus propias llamadas.

> En el teléfono se instala como app: en Chrome, menú ⋮ › **Instalar aplicación** (en iPhone, Safari › Compartir › *Añadir a pantalla de inicio*). Funciona sin conexión.

---

## Cómo se usa, en 5 pasos

**1. Cargá tu CV una vez.** En **Mi perfil › Mis datos**, tocá *Importar CV* y subí tu PDF o Word. Revisá lo que leyó; el medidor te dice qué falta.

<img src="docs/capturas/02-mis-datos.png" alt="Mis datos: el medidor de completitud y la experiencia laboral" width="820">

**2. Creá un perfil.** En **Mi perfil › Perfiles y CV**, armá uno por tipo de puesto. Con *Vista* ves el CV resultante.

<img src="docs/capturas/03-vista-cv.png" alt="Vista previa del CV de un perfil" width="820">

**3. Traé el aviso.** En **Adaptar › Una oferta**:
   - **Pegá el texto** del aviso (la forma principal), o
   - **subí una captura** de pantalla del aviso, o
   - en **CVFlow con Claude**, pegá el **link**, solo en portales que se pueden leer: Bumeran, ZonaJobs, Computrabajo Argentina, Get on Board, Lever, Workday y DameTrabajo. LinkedIn, Indeed y Glassdoor no dejan leer sus avisos así: copiá el texto o subí una captura.

Apenas pegás el aviso, sin IA, ves qué tenés, qué te falta y si el aviso tiene señales raras (la captura de arriba).

**4. Revisá las propuestas.** Mirá si vale la pena, respondé lo que la IA pregunte y aceptá o rechazá cada cambio.

**5. Exportá y enviá.** Bajá el CV en PDF o Word, copiá el correo o la carta, y tocá *Guardar como enviada* para llevar tu historial.

<img src="docs/capturas/04-exportar.png" alt="Revisión final: exportar el CV en PDF, DOCX, Markdown o texto" width="820">

### Buscar ofertas

En **Adaptar › Buscar ofertas**, CVFlow busca avisos que encajen con tus perfiles. Por defecto hace **2 búsquedas** que cubren LinkedIn, los portales de Argentina y Latinoamérica, Indeed, Glassdoor, Get on Board y las páginas de empleo de las empresas.

La casilla **Búsqueda profunda optimizada** hace una búsqueda aparte por grupo (hasta 4): encuentra más avisos, pero **gasta más uso de tu plan** y tarda más.

<!-- CAPTURA PENDIENTE: docs/capturas/06-buscar.png — «Buscar ofertas» con los grupos y la casilla de búsqueda profunda. Necesita la IA activa. -->
> 📷 **Captura pendiente:** Buscar ofertas con la casilla de búsqueda profunda.

Las capturas usan el ejemplo de la app (Alex Rivera, ficticio) y un aviso inventado.

### ¿Querés probar sin cargar tus datos?

En **Ajustes › Modo demo**, cargá a "Alex Rivera", un QA ficticio con dos perfiles listos. Lo borrás con un clic.

---

## Lo que CVFlow no hace nunca

- **No inventa.** Puede reordenar, resumir o reformular lo que ya está en tu Base. Una tecnología, título o cifra que no tengas se frena; si solo es otra forma de nombrar algo tuyo, te lo pregunta con tu línea al lado.
- **No cambia tus textos solo.** Lo único que se aplica sin preguntar es el orden de tus propias líneas, y se puede deshacer.
- **No manda tus datos personales a la IA.** Tu nombre completo, email, teléfono, salario y notas privadas quedan fuera de todo lo que se envía.
- **No tiene servidor.** No hay cuentas ni telemetría. Tocá **Ajustes › Exportar respaldo** de vez en cuando: si borrás los datos del navegador, se pierden.

---

## Para desarrolladores

Requisitos: Node.js 20 o superior.

```bash
git clone https://github.com/PullAngel/CVflow.git
cd CVflow
npm install
npm run dev            # http://localhost:5173
```

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del núcleo (Vitest) |
| `npm run typecheck` | Solo tipos |
| `npm run build` | Web y PWA en `dist/` (`VITE_BASE=/CVflow/` para GitHub Pages) |
| `npm run build:artifact` | Artefacto de Claude en `dist-artifact/` |

Un push a `main` publica la web en GitHub Pages (`.github/workflows/deploy.yml`). Guía paso a paso para la primera vez: [`EMPEZAR.md`](EMPEZAR.md).

```
src/
├── core/    Lógica pura, sin React, testeada (dominio, IA, prompts, adaptación, exportar, importar)
├── state/   Store (Zustand + Immer)
└── ui/      Páginas y componentes React
artifact/    Entrada del artefacto de Claude
```

### Documentación

- [`CHANGELOG.md`](CHANGELOG.md): qué cambió en cada versión.
- [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md): qué hace el sistema hoy.
- [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md): hacia dónde va.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): decisiones técnicas y alternativas descartadas.
- [`docs/CLAUDE_EN_ARTIFACT.md`](docs/CLAUDE_EN_ARTIFACT.md): la versión dentro de Claude.
- [`docs/PENDIENTES.md`](docs/PENDIENTES.md): lo que falta.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): cómo contribuir.

## Licencia

[MIT](LICENSE). Usalo, modificalo y compartilo.
