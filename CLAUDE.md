# CLAUDE.md — Contexto del proyecto CVFlow

Este archivo es lo primero que debés leer al abrir este repositorio. Reemplaza la necesidad de una conversación previa: contiene el estado real, los principios no negociables, y el próximo paso concreto.

---

## Qué es CVFlow

Sistema local-first para gestionar postulaciones laborales. Una **Base Profesional** única (historial real del usuario) alimenta varios **Perfiles** (configuraciones, nunca copias de datos), que se resuelven de forma determinista en un CV, y opcionalmente se adaptan a una oferta concreta mediante una IA que **propone** cambios revisables uno por uno — nunca los aplica sola.

**Objetivo de producto (no negociable):** desde "vi una oferta" hasta "CV exportado", menos de cinco minutos de trabajo activo. Toda decisión de diseño se evalúa contra esto.

Sin servidor propio, sin cuentas, sin cobro. Los datos viven solo en el dispositivo del usuario (IndexedDB). La única llamada de red es, opcionalmente, a un proveedor de IA con la clave del propio usuario.

---

## Estado real ahora mismo

**Versión:** 1.2.3. **Sprints 1 y 2 del plan completados** (ver `docs/SPRINT_PLAN.md` y `CHANGELOG.md`).

**Esto es lo más importante de todo el archivo:** el proyecto se construyó y verificó extensamente por lectura y por tipos, pero **recién esta semana se ejecutó por primera vez con dependencias reales**, en la máquina del usuario (Windows). Esa primera ejecución encontró y corrigió tres bugs genuinos que ninguna revisión de código había detectado:

1. Un timeout real de la IA se confundía con una cancelación del usuario y quedaba en silencio (corregido en el Sprint 1, con bandera explícita `userCancelled` en vez de inferir de `signal.aborted`).
2. El diff a nivel de palabra de las propuestas marcaba una palabra sin cambios como modificada, porque el tokenizador pegaba cada palabra a su espacio siguiente (`"Postman"` al final de una frase ≠ `"Postman "` en medio de una frase, aunque sea la misma palabra). Corregido separando palabras y espacios en tokens independientes — ver `src/core/tailor/diff.ts`.
3. `npm run build` fallaba por un choque de tipos entre `vite` y `vitest` (dos copias de `Plugin<any>` resueltas por rutas de módulo distintas). Se intentó primero con una referencia de tipos (`/// <reference types="vitest/config" />`), que no alcanzó porque esa forma es de Vitest 3+ y la versión instalada es 2.x. La solución final fue **separar `vite.config.ts` de `vitest.config.ts`** en dos archivos, para que el build nunca dependa de qué versión de Vitest resuelva npm.

**Última acción tomada:** se corrigió (3) y se subió como v1.2.3. **Todavía no se confirmó que `npm run build` pase con este último cambio** — es lo primero que hay que verificar.

### Próximo paso inmediato

```bash
npm install   # si no se hizo ya en esta máquina
npm test      # debería dar 69/69
npm run build # debería compilar sin errores — esto es lo que falta confirmar
```

Si `npm run build` pasa: el proyecto queda verificado de punta a punta por primera vez. Reportarlo al usuario y preguntar si sigue con el repositorio en GitHub o con la siguiente fase de desarrollo.

Si falla: leer el error completo, no asumir la causa, corregir, volver a correr los tres comandos. **No declarar el proyecto "listo" sin haber visto pasar estos tres comandos.**

---

## Principios de diseño no negociables

Cualquier cambio que proponga debe respetar esto, sin excepción:

1. **Local-first.** Todo en el dispositivo del usuario. Cero servidor propio.
2. **Gratuito sin fricción.** Cero cuentas, cero pagos obligatorios de CVFlow.
3. **La Base Profesional es la única fuente de verdad.** Ningún documento generado es independiente. Editar la base se propaga a todo lo derivado.
4. **La IA nunca inventa.** Puede reordenar, resumir, reformular contenido existente. Nunca introduce experiencia, tecnología o dato que no exista en la base. Esta regla se aplica dos veces: en el prompt Y en un validador local (`src/core/tailor/proposals.ts`, `validateProposals`) que es la garantía real, no el prompt.
5. **La IA propone, el usuario decide.** Ningún cambio se aplica sin revisión visible. (Los reordenamientos de bajo riesgo llegan pre-aceptados desde el Sprint 2, pero siguen siendo visibles y revertibles — ver `proposalRisk()`.)
6. **Contexto mínimo hacia la IA.** Nombre completo, teléfono, email, salario y notas privadas nunca se envían a la IA. Ver `redactBase()` en `src/core/prompt/PromptEngine.ts`, cubierto por test.
7. **Nunca romperse por decisiones externas.** Si el proveedor de IA retira un modelo, se detecta, se explica con claridad y se guía a elegir otro (Model Discovery, sin nombres de modelo hardcodeados en ningún lado).
8. **Compatibilidad ATS por defecto.** Una columna, sin tablas ni iconos, texto real seleccionable, metadatos limpios.
9. **Mantenibilidad a diez años.** Código claro por sobre ingenioso. Comentarios que expliquen el *por qué*, no el *qué*.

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
| `docs/SPRINT_PLAN.md` | Auditoría Blueprint-vs-implementación y el plan de sprints (1 y 2 completados). |
| `CHANGELOG.md` | Historial real de cambios, incluyendo los bugs encontrados en ejecución real — no editorializado. |
| `EMPEZAR.md` | Guía de instalación y primer uso, para humanos. |

**Antes de escribir código nuevo:** leer `docs/SPRINT_PLAN.md` (para no repetir trabajo) y la sección relevante de `docs/BLUEPRINT.md` (para saber si lo que se va a construir ya tiene una decisión de diseño tomada).

---

## Qué NO hacer todavía

El usuario fue explícito: **producto núcleo terminado antes que funciones avanzadas.** No implementar sin que el usuario lo pida explícitamente:

- Cifrado en reposo (el diseño concreto ya está en `BLUEPRINT.md` §5.6, pendiente de construir)
- Adaptador Ollama u otros proveedores de IA nuevos
- CI/CD, GitHub Actions
- Sincronización entre dispositivos, plugins de terceros
- Internacionalización de la interfaz (hoy solo el **contenido del CV** soporta es/en; los textos de la app están en español)

Si detectás una mejora pequeña que no aumenta la complejidad pero sí el producto (como pasó con `headlineOverride` en el Sprint 2), está bien proponerla e implementarla — pero avisando por qué, no en silencio.

---

## Siguiente fase según el Blueprint (cuando el usuario la pida)

`docs/BLUEPRINT.md` §8, "Fase de adquisición y hábito": importar un CV existente (PDF/DOCX) para arrancar la Base Profesional automáticamente — es la mejora de mayor impacto de todo el documento, porque hoy llenar la base desde cero es el principal obstáculo entre instalar la app y obtener valor. También: sugerencia de perfil por afinidad léxica, detección de portapapeles, Web Share Target API para Android, medidor de completitud de la base.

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
