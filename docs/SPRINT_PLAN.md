# CVFlow — Auditoría (Blueprint vs. Implementación) y Plan de 2 Sprints

**Insumo:** `docs/BLUEPRINT.md` (objetivo) contra el código real en `src/` (estado actual).
**Salida de este documento:** veredicto por ítem + un plan de 2 sprints acotado a la **Fase de endurecimiento del núcleo** (`BLUEPRINT.md` §8), que es la que corresponde ejecutar ahora sin romper el compromiso ya vigente de no tocar seguridad avanzada, integraciones nuevas ni CI todavía.

---

## 1. Auditoría — Flujo de usuario (Blueprint §3)

| # | Ítem | Veredicto | Detalle |
|---|---|---|---|
| 3.1 | Importar CV existente para arrancar la base | **Ausente** | No existe extracción de PDF/DOCX hacia la base. |
| 3.2 | Pantalla de entrada enriquecida (completitud, último perfil, portapapeles, Share Target) | **Ausente** | El perfil seleccionado por defecto es `profiles[0]`, no el último usado ni uno persistido. Sin detección de portapapeles ni Share Target. |
| 3.3 | Selección de perfil asistida por afinidad léxica | **Ausente** | Selección manual únicamente. |
| 3.4 | Progreso por etapas legible + cancelación | **Ausente** | Hoy es un spinner genérico único; sin `AbortController` expuesto a la UI. |
| 3.5 | Puntaje de compatibilidad visible | **Ausente** | `matched`/`missing` existen en `JobAnalysis` pero no se calcula ni muestra ningún porcentaje. |
| 3.6 | Categorización de riesgo + pre-aceptación de cambios de bajo riesgo + diff a nivel de palabra | **Ausente** | Todas las propuestas exigen decisión manual; el diff de propuestas es de bloque completo, no de palabra (`diffLines` solo se usa para comparar versiones). |
| 3.7 | Modo manual sin IA | **Ausente** | El paso `input` está condicionado a tener clave y modelo configurados; no hay salto directo a `edit` con el snapshot resuelto por perfil. |
| 3.8 | Revisión final de una pantalla + estimador de longitud | **Parcial** | La pantalla de revisión final (`TailorExport.tsx`) ya cumple lo esencial; falta el estimador de longitud en tiempo real contra `maxPages`. |
| 3.9 | Recuperación de sesión ante cierre/pérdida de conexión | **Ausente** | La sesión vive solo en memoria del store; se pierde al recargar. |

## 2. Auditoría — Modelo de datos (Blueprint §4)

| # | Ítem | Veredicto | Detalle |
|---|---|---|---|
| 4.1 | Completitud de base (derivado) | **Ausente** | No calculado en ningún lado. |
| 4.2 | Sesión persistida | **Ausente** | Confirmado: `session` no aparece en `storage/db.ts`. |
| 4.3 | Campo reservado para seguimiento de postulaciones | **Ausente** | `Version` no tiene campo de estado de postulación. |
| 4.4 | Identificadores estables, nunca por índice | **Cumple** | Verificado en todo `core/`; ya es la práctica vigente. |

## 3. Auditoría — Arquitectura técnica (Blueprint §5)

| # | Ítem | Veredicto | Detalle |
|---|---|---|---|
| 5.1 | Capas `ui → state → core` | **Cumple** | Regla respetada consistentemente. |
| 5.2 | Selectores finos + inmutabilidad con librería | **Ausente** | `useApp()` se llama sin selector en 16 sitios (suscripción al store completo); actualizaciones anidadas hechas con `spread` manual en el store; sin `immer` en dependencias. |
| 5.3 | Repositorio + migraciones probadas + paginación | **Parcial** | `storage/db.ts` ya expone funciones tipadas por colección (repositorio de facto), pero sin migraciones versionadas probadas ni paginación/virtualización del historial. |
| 5.4 | Salida estructurada nativa, progreso por etapas, caché de análisis, riesgo determinístico, capacidades por proveedor, adaptador Ollama | **Parcial** | El puerto `AIProvider` y la taxonomía de errores están sólidos (P0 de la sesión anterior), pero: sin `responseSchema` (se sigue usando `extractJson` como camino principal, no de reserva), sin caché de análisis, sin categorización de riesgo, sin metadatos de capacidades por proveedor, sin adaptador Ollama. |
| 5.5 | Diff de palabra, fechas localizadas, verificación automatizada de orden ATS del PDF | **Ausente** | `formatPeriod` imprime `YYYY-MM` crudo; sin prueba que re-extraiga el PDF y compare orden. |
| 5.6 | Cifrado (diseño concreto) | **Parcial (por diseño)** | Seam de `serialize`/`deserialize` ya existe; implementación explícitamente diferida — correcto, no es objetivo de este plan. |
| 5.7 | Pirámide de pruebas completa | **Parcial** | Solo nivel unitario (26+ tests en `core/`); sin componentes, integración, e2e, contrato de proveedor, golden files ni rigor reforzado específico del validador anti-invención. |
| 5.8 | Presupuestos de rendimiento con números | **Ausente** | No hay medición ni gate automatizado contra los números del blueprint (aunque el lazy-loading de exportadores ya ayuda estructuralmente). |
| 5.9 | Sistema de diseño formal + formularios declarativos por esquema | **Ausente** | Tokens existen como variables sueltas, no catalogadas; los 6 formularios de `BaseEditor.tsx` son bespoke casi idénticos, sin `FieldSpec`/renderizador genérico. |
| 5.10 | i18n de la interfaz desde el diseño | **Ausente** | Cadenas en español hardcodeadas directamente en JSX. |
| 5.11 | Panel de diagnóstico local | **Ausente** | Sin registro de errores recientes ni exportación de diagnóstico. |
| 5.12 | PWA avanzada (Share Target, atajos, cola en segundo plano) | **Ausente** | Confirmado: nada de esto en `vite.config.ts`. |

**Lectura general:** la base arquitectónica (capas, tipado, puerto de IA, taxonomía de errores) es sólida y no necesita rehacerse. Lo que falta es, mayormente, la capa de fiabilidad de estado/sesión y la capa de UX de alto apalancamiento del flujo crítico — exactamente lo que Blueprint §8 agrupó como "Fase de endurecimiento del núcleo". Ningún hallazgo aquí exige romper la arquitectura existente; todo se construye sobre ella.

---

## 4. Alcance de los 2 sprints

Se ejecuta íntegramente la **Fase de endurecimiento del núcleo** de `BLUEPRINT.md` §8, en el orden de dependencia técnica (primero lo que sostiene al resto, después lo que se apoya en eso). Queda fuera de estos 2 sprints todo lo de fases posteriores (importación de CV, Share Target, cifrado, Ollama, CI, i18n, panel de diagnóstico) — se retoma después, como ya está acordado.

### Sprint 1 — Cimientos de fiabilidad ✅ COMPLETADO

| Ítem | Qué implica | Por qué va primero |
|---|---|---|
| Refactor de estado: selectores finos + `immer` | Eliminar `useApp()` sin selector; adoptar `immer` para toda actualización anidada del store | Todo lo que se construya después toca el store; hacerlo ahora evita rehacer componentes nuevos con el patrón viejo |
| Salida estructurada nativa (`responseSchema`) en el adaptador Gemini | Generar el JSON Schema desde los esquemas Zod existentes y pasarlo a la API; `extractJson` pasa a ser solo reserva | Reduce la tasa de error de formato antes de construir más UX que depende de respuestas de IA fiables |
| Sesión de adaptación persistida | Persistir incrementalmente `session` en IndexedDB; recuperarla al abrir la app; limpiarla al exportar o al iniciar sesión nueva | Es la base de P10; sin esto, cualquier prueba real del flujo en móvil pierde trabajo por un simple cambio de app |
| `ErrorBoundary` por página | Límite de error granular alrededor de las vistas que dependen de IA | Red de seguridad barata; hallazgo ya señalado en la auditoría RC anterior, coherente incluirlo aquí |
| Modo manual sin IA | Acción explícita "Continuar sin IA" desde el paso de entrada, que salta directo a edición con el snapshot resuelto por perfil | Depende del refactor de estado para no duplicar lógica de navegación; habilita P11 |

**Definición de hecho del Sprint 1:** con la clave de IA desconectada deliberadamente, el usuario puede llegar de "elegir perfil" a "CV exportado" sin error. Con la clave conectada, un cierre de pestaña a mitad del flujo no pierde la oferta pegada ni las propuestas ya revisadas. Cero regresiones en los tests existentes.

### Sprint 2 — Flujo crítico de alto apalancamiento ✅ COMPLETADO

| Ítem | Qué implica | Depende de |
|---|---|---|
| Puntaje de compatibilidad | Cálculo local `matched / (matched + missing)`, mostrado apenas termina el análisis, con etiqueta cualitativa | `JobAnalysis` (ya existe) |
| Categorización de riesgo + pre-aceptación de reordenamientos | `reorder-skills`/`reorder-sections` llegan pre-aceptados y visibles; preferencia global para desactivarlo | Sprint 1 (estado limpio) |
| Diff a nivel de palabra en tarjetas de propuesta | Extender `diff.ts` con tokenización por palabra; usarlo en `ProposalCard` para reescrituras | — |
| Fechas localizadas es/en | `formatPeriod` deja de imprimir `YYYY-MM` crudo; usa nombre de mes según idioma del perfil, en resolver y en los 4 exportadores | — |
| Formularios declarativos por esquema de campos | Un `EntityForm<T>` genérico + `FieldSpec[]` por colección, reemplazando los 6 formularios bespoke de `BaseEditor.tsx` | — |
| Estimador de longitud en tiempo real (paso 3.8) | Estimación de páginas contra `maxPages` del perfil, visible durante la edición final | — |

**Definición de hecho del Sprint 2:** el camino "oferta pegada → CV exportado" con un perfil bien configurado requiere, en el caso típico, aceptar solo las propuestas de reescritura (las de reordenamiento ya vienen resueltas); el usuario ve el encaje con la oferta antes de revisar nada; ninguna fecha se exporta en formato crudo; agregar una colección nueva a la base es declarar campos, no escribir un componente.

---

## 5. Explícitamente fuera de estos 2 sprints

Importación de CV existente, sugerencia de perfil por afinidad, detección de portapapeles, Share Target, atajos de PWA, medidor de completitud de base, caché de análisis, adaptador Ollama, cifrado, panel de diagnóstico, i18n de interfaz, pirámide de pruebas completa (componentes/e2e/contrato/golden files), CI. Todo permanece en `BLUEPRINT.md` §8 para las fases siguientes, sin perderse.

---

**Estado:** Sprints 1 y 2 completados (ver `CHANGELOG.md` 1.1.0, 1.1.1 y 1.2.0).

Siguiente fase según `BLUEPRINT.md` §8 (adquisición y hábito): importación de CV existente, sugerencia de perfil por afinidad, detección de portapapeles, Share Target API, medidor de completitud de la base.
