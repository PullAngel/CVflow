# CLAUDE.md — Contexto del proyecto CVFlow

Este archivo es lo primero que debés leer al abrir este repositorio. Reemplaza la necesidad de una conversación previa: contiene el estado real, los principios no negociables, y el próximo paso concreto.

---

## Qué es CVFlow

Sistema local-first para gestionar postulaciones laborales. Una **Base Profesional** única (historial real del usuario) alimenta varios **Perfiles** (configuraciones, nunca copias de datos), que se resuelven de forma determinista en un CV, y opcionalmente se adaptan a una oferta concreta mediante una IA que **propone** cambios revisables uno por uno — nunca los aplica sola.

**Objetivo de producto (no negociable):** desde "vi una oferta" hasta "CV exportado", menos de cinco minutos de trabajo activo. Toda decisión de diseño se evalúa contra esto.

Sin servidor propio, sin cuentas, sin cobro. Los datos viven solo en el dispositivo del usuario (IndexedDB). La única llamada de red es, opcionalmente, a un proveedor de IA con la clave del propio usuario.

---

## Estado real ahora mismo

**Versión:** 1.6.0 en `dev`, sin publicar (`main` sigue en la 1.5.0). Motor de adaptación nuevo, etapas 0 a 3 (ver abajo y `CHANGELOG.md`). Falta que Angel lo pruebe con avisos reales y Claude real, y en un teléfono. Siguen las etapas 4 a 6 (ver `docs/PENDIENTES.md`); el texto de abajo sobre la 1.4.0 es historia.

**Esto es lo más importante de todo el archivo:** el proyecto se construyó y verificó extensamente por lectura y por tipos, pero **recién esta semana se ejecutó por primera vez con dependencias reales**, en la máquina del usuario (Windows). Esa primera ejecución encontró y corrigió tres bugs genuinos que ninguna revisión de código había detectado:

1. Un timeout real de la IA se confundía con una cancelación del usuario y quedaba en silencio (corregido en el Sprint 1, con bandera explícita `userCancelled` en vez de inferir de `signal.aborted`).
2. El diff a nivel de palabra de las propuestas marcaba una palabra sin cambios como modificada, porque el tokenizador pegaba cada palabra a su espacio siguiente (`"Postman"` al final de una frase ≠ `"Postman "` en medio de una frase, aunque sea la misma palabra). Corregido separando palabras y espacios en tokens independientes — ver `src/core/tailor/diff.ts`.
3. `npm run build` fallaba por un choque de tipos entre `vite` y `vitest` (dos copias de `Plugin<any>` resueltas por rutas de módulo distintas). Se intentó primero con una referencia de tipos (`/// <reference types="vitest/config" />`), que no alcanzó porque esa forma es de Vitest 3+ y la versión instalada es 2.x. La solución final fue **separar `vite.config.ts` de `vitest.config.ts`** en dos archivos, para que el build nunca dependa de qué versión de Vitest resuelva npm.

**Verificado de punta a punta (v1.4.0).** `npm test` (105/105), `npm run build` y la app corriendo en el navegador: modo demo → CV resuelto → PDF exportado, sin errores de consola. El repositorio vive en `https://github.com/PullAngel/CVflow` (público), con `main` como rama estable y `dev` como rama de trabajo. **Un push a `main` despliega solo** en https://pullangel.github.io/CVflow/ (`.github/workflows/deploy.yml`).

Esa revisión encontró dos defectos más en las dos garantías centrales del producto, y ambos comparten una misma causa: **los tests miraban las funciones aisladas, no el resultado que sale del sistema.**

4. Una habilidad en blanco (`"   "`) en la base desactivaba por completo el firewall anti-invención, porque se comprobaba si el texto era vacío antes de recortar espacios y la cadena vacía es subcadena de todo. Cualquier tecnología inventada pasaba.
5. El nombre completo, el email y el teléfono sí viajaban a la IA en los pasos 2 y 3: `redactBase()` los excluye, pero los prompts serializaban el `ResumeSnapshot` entero, que lleva el bloque de identidad para los exportadores. Corregido con `redactSnapshot()`.

**Lección que conviene no perder:** un test que ejercita la función de redacción prueba la función, no la garantía. La garantía es "esto no aparece en lo que se envía", y hay que afirmarla sobre el texto final del prompt. Lo mismo vale para el resto del sistema.

### Próximo paso inmediato

Después de cualquier cambio no trivial:

```bash
npm test      # todo en verde
npm run build # compila sin errores
```

Y correr la app de verdad (`npm run dev`) antes de darla por terminada.

---

## Principios de diseño no negociables

Cualquier cambio que proponga debe respetar esto, sin excepción:

1. **Local-first.** Todo en el dispositivo del usuario. Cero servidor propio.
2. **Gratuito sin fricción.** Cero cuentas, cero pagos obligatorios de CVFlow.
3. **La Base Profesional es la única fuente de verdad.** Ningún documento generado es independiente. Editar la base se propaga a todo lo derivado.
4. **La IA nunca inventa.** Puede reordenar, resumir, reformular contenido existente. Nunca introduce experiencia, tecnología o dato que no exista en la base. Esta regla se aplica dos veces: en el prompt Y en un validador local (`validateProposals`, con el control en `src/core/tailor/guard.ts`), que tiene tres salidas: pasa, pregunta con la línea de la persona al lado, o frena. Un toque nunca autoriza productos, cifras, años, títulos, matrículas, certificaciones ni nivel de idioma. Es una heurística: la revisión del usuario sigue siendo necesaria.
5. **La IA propone, el usuario decide.** Ningún cambio se aplica sin revisión visible. (Solo los reordenamientos de sus propias líneas llegan pre-aceptados, visibles y revertibles — ver `proposalRisk()`. Un recorte no: puede borrar la única prueba de algo.)
6. **Contexto mínimo hacia la IA.** Nombre completo, teléfono, email, salario y notas privadas nunca se envían a la IA. Ver `redactBase()` en `src/core/prompt/PromptEngine.ts`, cubierto por test.
7. **Nunca romperse por decisiones externas.** Si el proveedor de IA retira un modelo, se detecta, se explica con claridad y se guía a elegir otro (Model Discovery, sin nombres de modelo hardcodeados en ningún lado).
8. **Compatibilidad ATS por defecto.** Una columna, sin tablas ni iconos, texto real seleccionable, metadatos limpios.
9. **Mantenibilidad a diez años.** Código claro por sobre ingenioso. Comentarios que expliquen el *por qué*, no el *qué*.

---

## Motor de adaptación (diciembre de 2026)

`core/match/` arma una tabla: requisito del aviso → línea de la persona que lo prueba → veredicto. De ahí salen el triage, las preguntas, los cambios sin IA (`tailor/localChanges.ts`), lo que se le pide a la IA y la cobertura final (`tailor/coverage.ts`). `src/core/__tests__/bank/` mide el motor con personas ficticias y avisos fijos: no cambies sus etiquetas ni el vocabulario para que una prueba pase, y no ajustes nada a `holdout.ts`. `BANCO=1 npx vitest run src/core/__tests__/bank` muestra el detalle.

---

## Arquitectura — reglas que no se negocian

```
ui  →  state  →  core
```

- **`src/core/`**: toda la lógica de negocio. Nunca importa React, DOM, ni el store de Zustand. Debe ser testeable en Node puro. Si algo en `state/` empieza a tener una regla de negocio propia, se mueve a `core/`.
- **`src/state/`**: capa fina de coordinación (Zustand + Immer). Selectores finos siempre — nunca `useApp()` sin selector; suscribirse al store completo re-renderiza todo con cada tecla.
- **`src/ui/`**: presentación. Llama a `core/` a través de `state/`.

**Puerto de IA (`src/core/ai/AIProvider.ts`):** ningún nombre de modelo hardcodeado en ningún archivo. Los modelos se descubren en tiempo de ejecución (`listModels()`) y el usuario elige un favorito. Agregar un proveedor nuevo (Ollama, OpenAI, Claude) debe requerir solo un archivo nuevo en `ai/providers/` + una línea de registro — si toca algo más, algo está mal diseñado.

**Taxonomía de errores:** todo fallo de IA se clasifica en un código explícito (`config`, `auth`, `forbidden`, `model-unavailable`, `rate-limit`, `bad-request`, `server`, `timeout`, `network`, `empty`, `format`), leyendo tanto el HTTP status como el mensaje del cuerpo — nunca un mensaje genérico ni engañoso. Solo los errores de `format` se reintentan automáticamente, y una sola vez.

---

## Dónde está cada cosa

| Archivo | Para qué sirve |
|---|---|
| `docs/SPECIFICATION.md` | Qué hace el sistema **hoy**, como contrato verificable. Leer antes de asumir cómo funciona algo. |
| `docs/BLUEPRINT.md` | Hacia dónde **debería** evolucionar — visión ideal de producto y arquitectura, independiente de lo ya construido. Incluye funcionalidad no implementada todavía, con justificación técnica de cada elección. |
| `docs/ARCHITECTURE.md` | Decisiones técnicas ya tomadas y alternativas descartadas, con el razonamiento. Antes de proponer un cambio de arquitectura, revisar si ya se consideró y por qué se descartó. |
| `docs/REVISION_2026-12.md` | Última revisión: qué cambió en `dev`, qué falta verificar, planes y problemas conocidos. |
| `docs/SPRINT_PLAN.md` | Auditoría Blueprint-vs-implementación y el plan de sprints (1 y 2 completados). |
| `CHANGELOG.md` | Historial real de cambios, incluyendo los bugs encontrados en ejecución real — no editorializado. |
| `EMPEZAR.md` | Guía de instalación y primer uso, para humanos. |

**Antes de escribir código nuevo:** leer `docs/SPRINT_PLAN.md` (para no repetir trabajo) y la sección relevante de `docs/BLUEPRINT.md` (para saber si lo que se va a construir ya tiene una decisión de diseño tomada).

---

## Qué NO hacer todavía

El usuario fue explícito: **producto núcleo terminado antes que funciones avanzadas.** No implementar sin que el usuario lo pida explícitamente:

- Cifrado en reposo (el diseño concreto ya está en `BLUEPRINT.md` §5.6, pendiente de construir)
- Adaptador Ollama u otros proveedores de IA nuevos
- Más CI/CD (ya existe solo el despliegue a GitHub Pages)
- Sincronización entre dispositivos, plugins de terceros
- Internacionalización de la interfaz (hoy solo el **contenido del CV** soporta es/en; los textos de la app están en español)

Si detectás una mejora pequeña que no aumenta la complejidad pero sí el producto (como pasó con `headlineOverride` en el Sprint 2), está bien proponerla e implementarla — pero avisando por qué, no en silencio.

---

## Siguiente fase según el Blueprint (cuando el usuario la pida)

La importación de CV, el medidor de completitud, el triage y el compartir desde Android ya están. Del `docs/BLUEPRINT.md` §8 queda: sugerencia de perfil por afinidad léxica y detección de portapapeles. Del plan de mejoras queda el seguimiento de postulaciones enviadas.

También pendiente y ya identificado con datos reales: **secciones personalizadas** — un CV real de prueba (ciberseguridad) tenía secciones ("Cybersecurity Practice", "Community") que no mapean limpiamente a los `SectionId` actuales. Documentado como hueco real, no resuelto todavía.

---

## Cómo trabajar en este proyecto

- **Ejecutar, no solo leer.** Este proyecto tiene una historia reciente de bugs que solo aparecieron al correr `npm test` / `npm run build` de verdad. Después de cualquier cambio no trivial, correr los tres comandos antes de darlo por terminado.
- **Verificar contra documentación oficial las decisiones de configuración de herramientas** (como pasó con Vite/Vitest) en vez de asumir por patrón conocido — las versiones importan.
- **Cada test nuevo debe poder fallar de verdad.** Si escribís una aserción, tiene que estar basada en el comportamiento real del código, no en lo que "debería" pasar — el bug del diff de palabra se coló porque el test original tenía una expectativa razonable pero el código no la cumplía; se detectó corriendo, no leyendo.
- **Comandos:**
  ```bash
  npm install
  npm run dev          # servidor de desarrollo
  npm test             # suite de pruebas (vitest)
  npm run typecheck    # solo tipos, sin compilar
  npm run build        # build de producción (genera dist/)
  ```
- El usuario prefiere explicaciones breves y directas de *qué* se hizo y *por qué*, no narración de cada paso intermedio.
