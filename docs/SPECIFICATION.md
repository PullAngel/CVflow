# CVFlow — Especificación de Producto y Arquitectura

**Versión del documento:** 1.0 · **Estado del producto:** Release Candidate
**Audiencia:** cualquier equipo de desarrollo que construya, mantenga o audite CVFlow, sin contexto previo.

---

## 0. Cómo usar este documento

Este documento es la fuente de verdad del **qué** y el **por qué**. No es un tutorial de código: es el contrato que cualquier implementación debe cumplir. Donde hay una regla de negocio, se expresa como regla verificable (si es posible, como tabla o criterio de aceptación), no como descripción vaga.

Si una futura decisión de diseño contradice algo escrito aquí, este documento debe actualizarse en el mismo cambio — nunca debe quedar desactualizado respecto al comportamiento real.

Documentos relacionados en `docs/`: `ARCHITECTURE.md` (decisiones técnicas y alternativas descartadas), `ROADMAP.md` (fases futuras), `CHANGELOG.md` (historial de cambios).

---

## 1. Resumen ejecutivo

**CVFlow es un sistema local para gestionar postulaciones laborales**, no un generador de plantillas de CV. Su unidad de valor no es "un PDF bonito": es reducir el tiempo entre *ver una oferta* y *haber postulado con un CV honesto y bien dirigido* a menos de cinco minutos, sin sacrificar calidad profesional ni compatibilidad con sistemas ATS.

El usuario mantiene **una única Base Profesional** (su historial real: experiencias, logros, estudios, habilidades). A partir de ella define **Perfiles** — configuraciones reutilizables como "QA", "QA + SQL" o "Ciberseguridad" — que no copian datos, sino que aplican reglas de idioma, tono, prioridad y formato sobre la misma base. Frente a una oferta laboral concreta, una IA analiza la oferta, la compara contra la base y **propone** cambios revisables uno por uno; el usuario decide qué aceptar. Solo entonces se exporta.

Todo ocurre en el dispositivo del usuario. No hay servidor de CVFlow, no hay cuentas, no hay cobro. La única llamada de red es, opcionalmente, a un proveedor de IA con la clave del propio usuario.

---

## 2. Objetivo del producto y métrica de éxito

**Objetivo primario (no negociable):** desde que el usuario pega el texto de una oferta hasta que tiene en sus manos un CV exportado y listo para enviar, **no deben pasar más de cinco minutos** de trabajo activo, asumiendo que la Base Profesional ya existe.

**Métrica de producto:** clics y decisiones necesarias en el camino crítico "oferta pegada → CV exportado". Cada funcionalidad nueva debe evaluarse con la pregunta: *¿esto acerca o aleja al usuario de conseguir trabajo más rápido, con menos esfuerzo o con mayor probabilidad de éxito?* Si la respuesta es "no" o "es ambiguo", la funcionalidad se reconsidera o se pospone.

**Objetivo secundario:** cero fricción de confianza. El usuario debe poder verificar, en cualquier momento, que nada de lo que ve en su CV fue inventado y que sus datos sensibles no salieron de su dispositivo.

---

## 3. Principios de diseño (no negociables)

Estos principios priman sobre cualquier preferencia estética o de conveniencia técnica. Toda funcionalidad nueva se valida contra ellos antes de implementarse.

| # | Principio | Qué implica en la práctica |
|---|---|---|
| P1 | **Local-first** | Todos los datos del usuario viven en su dispositivo (IndexedDB). No existe backend propio. Debe funcionar sin conexión salvo las llamadas a IA. |
| P2 | **Gratuito sin fricción** | Cero cuentas, cero suscripciones, cero pagos obligatorios. El único costo posible es el uso opcional (y con capa gratuita) de la API de un proveedor de IA, pagado por el propio usuario con su propia clave. |
| P3 | **La Base Profesional es la única fuente de verdad** | Ningún CV, carta o correo es un documento independiente. Todo se deriva de la base. Editar la base debe propagarse a todo lo derivado, salvo excepción explícita del usuario. |
| P4 | **La IA nunca inventa** | La IA puede reordenar, resumir y reformular contenido existente. Nunca puede introducir experiencia, tecnología, logro o dato que no exista en la base. Esta regla se aplica dos veces: en el prompt (petición) y en un control local (garantía) con tres salidas: pasa, le pregunta a la persona con su propia línea al lado, o se frena. |
| P5 | **La IA propone, el usuario decide** | Lo único que se aplica solo es el orden de las propias líneas de la persona, a la vista y reversible; «Revisar todo» en Ajustes también lo apaga. Ningún texto se aplica sin su sí. Cada propuesta de la IA se muestra como una unidad revisable — aceptar, rechazar o editar — antes de tocar el CV final. |
| P6 | **Contexto mínimo hacia la IA** | Solo se envía al proveedor de IA la información estrictamente necesaria para la tarea. Nombre completo, teléfono, email, expectativa salarial y notas privadas nunca se incluyen en un prompt, sin excepción. |
| P7 | **Nunca romperse por decisiones externas** | Si el proveedor de IA retira, renombra o cambia el comportamiento de un modelo, la aplicación debe detectarlo, explicarlo con claridad y guiar al usuario a una solución — nunca fallar en silencio ni con un mensaje engañoso. |
| P8 | **Compatibilidad ATS por defecto** | Todo CV exportado debe ser legible por sistemas de seguimiento de candidatos: texto real seleccionable, sin tablas ni columnas ni iconos, metadatos limpios. |
| P9 | **Diez años de mantenibilidad** | Cada decisión de arquitectura se evalúa pensando en que otro equipo, sin contacto con los autores originales, deba entenderla y extenderla. |

---

## 4. Usuarios y casos de uso

**Usuario principal:** una persona buscando empleo activamente, que postula a múltiples ofertas con perfiles profesionales relacionados pero no idénticos (ej. "QA" y "QA + Ciberseguridad"), y que valora tener control total sobre lo que dice su CV.

**Casos de uso cubiertos (v1.0):**
- Cargar y mantener actualizada una Base Profesional completa.
- Definir varios Perfiles con reglas propias de idioma, tono, longitud y prioridades.
- Pegar una oferta y obtener un CV adaptado en minutos, con cada cambio auditable.
- Generar correo de postulación, carta de presentación y mensaje de LinkedIn a partir del mismo CV aprobado.
- Exportar en PDF, DOCX, Markdown y texto plano.
- Consultar, comparar y restaurar versiones anteriores de un CV.
- Usar la aplicación completamente offline salvo el momento del análisis con IA.
- Exportar/importar toda su información como respaldo.

**Explícitamente fuera de alcance (v1.0):** seguimiento del estado de postulaciones (kanban de "aplicado / entrevista / rechazado"), colaboración multiusuario, sincronización entre dispositivos, generación de imágenes o diseño gráfico del CV más allá de lo ATS-seguro. Ver §14.

---

## 5. Modelo de datos

El modelo se define con esquemas de validación (Zod u equivalente) que son simultáneamente la fuente del tipado estático: **el esquema es el contrato**, nunca una interfaz de tipos mantenida por separado.

### 5.1 Entidades principales

```
ProfessionalBase (única instancia)
├─ personal: { fullName, headline, email, phone, location, summary, links[] }
├─ experiences[]: { role, company, location, startDate, endDate|null, summary, achievements[], technologies[], tags[] }
├─ projects[]:    { name, role, url, description, technologies[], tags[] }
├─ education[]:   { institution, degree, field, startDate, endDate|null, notes }
├─ courses[]:     { name, provider, year, url, tags[] }
├─ certifications[]: { name, issuer, year, credentialId, url, tags[] }
├─ languages[]:   { name, level: basic|intermediate|advanced|fluent|native }
├─ skills[]:      { name, category: technical|tool|soft|methodology, level?, years?, tags[] }
├─ interests[]: string[]
├─ availability: string
├─ salary: { amount, currency, period: hour|month|year, notes }   ← privado
└─ notes: string                                                  ← privado

Profile (N instancias)
├─ name, description
├─ rules: {
│   language: es|en
│   maxPages: 1|2|3
│   sectionOrder: SectionId[]           (orden de secciones del CV)
│   hiddenSections: SectionId[]
│   skillPriority: string[]             (nombres de habilidades, en orden)
│   tone: formal|neutral|warm
│   creativity: 0|1|2                   (0=solo reordenar, 2=reformulación libre)
│   maxAutoChanges: 1..30
│   forbiddenWords: string[]
│   atsFormat: strict|standard
│   summaryOverride: string             (vacío = usar el resumen de la base)
│ }
└─ overrides[]: { itemId, include: boolean, textOverride: string }

ResumeSnapshot (resultado resuelto, no editable a mano en la base)
├─ language, fullName, headline, contactLine, links[]
├─ sections[]: { sectionId, title, items[], inline[] }
└─ atsKeywords[]

Version (historial)
├─ profileId, profileName, jobCompany, jobTitle, label, createdAt
├─ snapshot: ResumeSnapshot  (congelado)
├─ analysis: JobAnalysis | null
└─ proposals: ChangeProposal[]  (con su estado final: aceptada/rechazada/editada)
```

`SectionId` = `summary | experience | projects | skills | education | certifications | courses | languages | interests`.

### 5.2 Invariantes que el sistema debe garantizar

1. **Ningún Perfil almacena una copia de un ítem de la base.** Solo referencia por `id` y, opcionalmente, un `textOverride` o `include: false`. Modificar un ítem en la base debe reflejarse en todos los perfiles que lo incluyen, sin excepción, sin acción manual del usuario.
2. **`ResumeSnapshot` es siempre derivable de `(ProfessionalBase, Profile)`.** No debe existir un camino en el que un snapshot contenga información que no provenga de la base o de una propuesta de IA ya validada.
3. **Toda propuesta de la IA (`ChangeProposal`) es autocontenida**: incluye el texto final exacto (`after`) o la lista final ordenada (`orderedList`). Aplicar una propuesta aceptada no debe requerir una segunda consulta a la IA.
4. **Los campos marcados "privado" en 5.1 nunca aparecen serializados en una solicitud a un proveedor de IA**, bajo ninguna circunstancia ni configuración.

---

## 6. Arquitectura del sistema

### 6.1 Capas y regla de dependencia

```
ui  →  state  →  core
```

- **`core/`**: toda la lógica de negocio. No importa React, no importa el store de estado, no accede al DOM salvo en los exportadores (borde deliberado del sistema, ver 6.3). Debe ser 100% testeable sin un navegador.
- **`state/`**: una capa fina de coordinación entre la UI y `core/`. No contiene reglas de negocio propias — si una regla vive aquí, es una señal de que debe moverse a `core/`.
- **`ui/`**: componentes de presentación. No implementa lógica de negocio; llama a `core/` a través de `state/`.

Esta regla existe para que `core/` sea portable (reutilizable desde una CLI, una app de escritorio, o tests sin navegador) y para que el negocio se pueda auditar y testear sin levantar interfaz.

### 6.2 Submódulos de `core/` y su responsabilidad única

| Módulo | Responsabilidad | No debe hacer |
|---|---|---|
| `domain/` | Esquemas de datos = tipos + validación | Lógica de negocio |
| `storage/` | Persistencia local (IndexedDB), respaldos | Saber qué es un "perfil" o una "propuesta" en términos de negocio |
| `ai/` | Puerto `AIProvider` + adaptadores por proveedor | Conocer el dominio de CVFlow (recibe mensajes, devuelve texto/modelos) |
| `prompt/` | Construcción dinámica de prompts, redacción de contexto | Llamar directamente a un proveedor |
| `tailor/` | Resolución determinista, validación anti-invención, aplicación de cambios, diff | Tener efectos secundarios de red o UI |
| `export/` | Generación de PDF/DOCX/Markdown/texto plano | Lógica de negocio del CV |
| `demo/` | Datos ficticios completos para el modo demo | — |

### 6.3 Frontera de efectos secundarios

`core/` es puro salvo tres bordes explícitos y documentados: (a) `storage/` accede a IndexedDB, (b) `ai/providers/*` hacen `fetch`, (c) `export/*` usan `document.createElement` para disparar descargas. Ningún otro archivo de `core/` debe tocar el DOM, la red o el almacenamiento.

### 6.4 Extensibilidad exigida

Añadir un nuevo proveedor de IA (OpenAI, Claude, Ollama, OpenRouter) debe requerir **únicamente**: un archivo nuevo en `ai/providers/` que implemente la interfaz `AIProvider`, y una línea de registro en `ai/providers/index.ts`. Ningún otro archivo del proyecto debe necesitar cambios. Este es un criterio de aceptación verificable, no una aspiración.

---

## 7. Especificación funcional por módulo

### 7.1 Base Profesional

**Propósito:** ser la única fuente de verdad de la que se derivan todos los documentos.

**Requisitos funcionales:**
- CRUD completo (crear, editar, eliminar) sobre cada colección listada en 5.1. Editar no debe ser un camino distinto de crear (mismo formulario, precargado).
- Los campos marcados como privados en el modelo deben estar visualmente señalados en la UI (ej. "nunca se envía a la IA") para que el usuario entienda por qué puede escribir libremente ahí.
- **Perfil Vivo:** al agregar un ítem nuevo a cualquier colección de la base, el sistema debe preguntar en qué Perfiles existentes incluirlo, antes de asumir que aplica a todos. Editar un ítem existente **no** debe disparar esta pregunta — solo la creación.
- Ningún campo es obligatorio salvo el mínimo indispensable para que el ítem tenga sentido (ej. una experiencia necesita rol, empresa y fecha de inicio; el resto es opcional).

**Criterios de aceptación:**
- Editar un dato en la base y luego generar el CV de dos perfiles distintos que lo incluyen debe reflejar el cambio en ambos, sin intervención manual.
- Ningún dato de la Base Profesional debe requerir guardar explícitamente vía botón — el guardado es inmediato tras cada edición (autosave), salvo que se decida lo contrario y se documente el motivo.

### 7.2 Gestión de Perfiles

**Propósito:** permitir múltiples "versiones de intención" sobre la misma base sin duplicar datos.

**Requisitos funcionales:**
- Crear, editar, duplicar (opcional) y eliminar perfiles.
- Eliminar un perfil debe advertir que también elimina su historial de versiones asociado (son datos derivados de ese perfil).
- Cada perfil expone, como mínimo, los campos de `rules` listados en 5.1, con valores por defecto razonables (ver tabla siguiente) para que crear un perfil nuevo no exija completar 12 campos antes de ser usable.

| Campo | Valor por defecto |
|---|---|
| `language` | `es` |
| `maxPages` | `1` |
| `tone` | `neutral` |
| `creativity` | `1` (reformulación ligera) |
| `maxAutoChanges` | `12` |
| `atsFormat` | `standard` |
| `hiddenSections` | `[interests]` |

**Criterios de aceptación:**
- Un usuario debe poder crear un perfil funcional en menos de 30 segundos aceptando los valores por defecto.
- Debe existir una vista previa del CV resuelto para un perfil sin necesidad de pasar por el flujo completo de adaptación a una oferta.

### 7.3 Editor de perfiles — reglas y overrides por ítem

**Propósito:** dar control fino sin que el usuario tenga que editar la base.

**Requisitos funcionales:**
- Reordenar secciones (arriba/abajo) y ocultarlas/mostrarlas individualmente.
- Definir prioridad de habilidades como lista ordenada; las no listadas siguen en el orden en que la persona las cargó.
- Incluir/excluir ítems de la base específicos por perfil (ej. una experiencia de retail no aparece en el perfil "QA + SQL").
- Permitir un texto alternativo (`textOverride`) por ítem, específico del perfil, sin alterar el texto de la base.
- Definir palabras prohibidas para ese perfil (la IA nunca las usará; ver 7.6).

**Criterios de aceptación:** cambiar el orden o la visibilidad de una sección en el editor debe reflejarse inmediatamente en la vista previa, sin pasos adicionales.

### 7.4 Flujo de adaptación a una oferta (núcleo del producto)

Este es el camino crítico que determina si se cumple el objetivo de cinco minutos. Su especificación debe ser precisa paso a paso.

**Paso 1 — Entrada.** El usuario elige un Perfil y pega el texto completo de la oferta. Campos opcionales (empresa, sitio web, URL, notas personales) están disponibles pero colapsados por defecto para no añadir fricción visual.

**Paso 2 — Análisis (IA).** El sistema envía la oferta y una vista redactada de la base (ver 7.5) al proveedor de IA. El resultado incluye: rol detectado, seniority, habilidades duras/blandas, herramientas, metodologías, palabras clave ATS, responsabilidades, qué requisitos cumple el usuario (`matched`), qué requisitos no están en su base (`missing`), y — si falta información imprescindible — una lista de preguntas.

**Paso 2b — Preguntas (condicional).** Si el análisis devuelve preguntas, se muestran antes de continuar. El usuario puede responderlas o dejarlas en blanco; nunca es un bloqueo duro.

**Paso 3 — Propuestas.** La IA devuelve una lista de cambios propuestos, cada uno con: tipo, sección afectada, descripción en lenguaje humano ("Moví SQL al inicio de habilidades"), motivo, texto antes/después. Cada propuesta pasa por el **validador anti-invención** (7.7) antes de mostrarse; las descartadas se listan aparte con el motivo del descarte, nunca se ocultan en silencio.

**Paso 4 — Revisión.** El usuario acepta, rechaza o edita cada propuesta individualmente, con acciones masivas disponibles ("aceptar todas" / "rechazar todas"). Ninguna propuesta se aplica hasta que el usuario avanza explícitamente.

**Paso 5 — Edición final.** El CV resultante (base + propuestas aceptadas) se muestra en una vista previa fiel al formato de exportación, con edición de texto libre disponible sección por sección.

**Paso 6 — Revisión pre-exportación.** Pantalla final de confirmación: perfil, idioma, empresa, nombre del archivo, y selección de qué documentos adicionales generar (correo / carta / LinkedIn). Ver 7.9.

**Paso 7 — Exportación.** Al exportar en cualquier formato, la versión se guarda automáticamente en el historial (ver 7.10) — el usuario no debe recordar guardar manualmente.

**Criterios de aceptación del flujo completo:**
- Con una Base Profesional ya cargada y una API key configurada, el camino Paso 1 → Paso 7 sin encontrar preguntas ni hacer ediciones manuales debe completarse en **menos de cinco interacciones de usuario** (pegar oferta, analizar, aceptar todas, continuar, exportar).
- En ningún punto del flujo el usuario debe perder su progreso por un error de red o de la IA: los errores deben permitir reintentar sin volver al paso 1.

### 7.5 Prompt Engine — contexto dinámico y mínimo

**Propósito:** construir cada prompt combinando perfil, base, oferta y reglas, sin exponer más información de la necesaria.

**Requisito estructural (no solo de intención):** debe existir una única función de "redacción" que sea el único punto por el que la base puede llegar a un prompt. Esa función debe excluir explícitamente: nombre completo, teléfono, email, ubicación, enlaces, expectativa salarial, disponibilidad, notas privadas y notas de la oferta. Esta exclusión debe estar cubierta por una prueba automatizada que falle si algún dato sensible aparece serializado en el contexto enviado a la IA.

**Prompts requeridos (mínimo tres, con contratos separados):**
1. **Análisis de oferta:** oferta + base redactada + reglas del perfil → `JobAnalysis`.
2. **Propuesta de cambios:** CV resuelto + análisis + reglas del perfil (incluye nivel de creatividad, tono, palabras prohibidas, longitud objetivo) → lista de `ChangeProposal`.
3. **Documentos de postulación:** CV aprobado + análisis + puesto → correo, carta, mensaje de LinkedIn, usando marcadores neutros (`[Nombre]`, `[Empresa]`) en lugar de datos reales.

**Contrato de veracidad:** todo prompt que pueda generar contenido debe incluir instrucciones explícitas de que no se puede inventar información, que solo se puede reordenar/resumir/reformular contenido existente, y que la respuesta debe ser JSON estricto sin texto adicional.

### 7.6 Integración con el proveedor de IA

**Requisito no negociable:** **no debe existir ningún nombre de modelo escrito en el código fuente.** Los modelos se descubren dinámicamente.

**Model Discovery:**
- Al configurar una API key por primera vez (o al detectar que no hay modelos en caché), el sistema debe consultar automáticamente la API del proveedor y obtener la lista de modelos disponibles para esa clave.
- Deben mostrarse únicamente los modelos compatibles con generación de texto/contenido (filtrar por la capacidad correspondiente que exponga el proveedor).
- El usuario marca un modelo como favorito; esa preferencia se guarda localmente por proveedor.
- Debe existir una acción manual de "actualizar lista de modelos" además del descubrimiento automático.

**Recuperación automática ante modelos retirados:**
- Si una llamada falla porque el modelo fue retirado, renombrado o ya no existe, el sistema debe: (a) detectarlo específicamente (no como error genérico), (b) olvidar el modelo favorito inválido, (c) invalidar la caché de modelos descubiertos para ese proveedor, (d) explicarle al usuario en lenguaje claro qué ocurrió y guiarlo a elegir otro modelo. La aplicación **nunca** debe quedar en un estado donde siga intentando usar un modelo que el proveedor ya rechaza.

**Taxonomía de errores exigida** (cada código debe mapear a un mensaje distinto y honesto, nunca genérico):

| Código | Causa real | Mensaje al usuario debe comunicar |
|---|---|---|
| `config` | Falta API key o modelo seleccionado | Qué falta configurar y dónde |
| `auth` | Clave inválida o expirada | Que la clave es el problema, no el modelo ni la cuota |
| `forbidden` | Clave sin permisos | Restricción de permisos, no de cuota |
| `model-unavailable` | Modelo retirado/renombrado/inexistente | Qué modelo falló y que debe elegir otro (con acceso directo a hacerlo) |
| `rate-limit` | Límite de uso alcanzado | Que es un límite temporal de uso, con expectativa de tiempo |
| `bad-request` | Solicitud rechazada por otro motivo | El motivo real devuelto por el proveedor, sin adivinar |
| `server` | Error del lado del proveedor | Que no es responsabilidad del usuario ni de su configuración |
| `timeout` | Sin respuesta en el plazo definido | Que se agotó el tiempo de espera, con opción de reintentar |
| `network` | Fallo de conexión | Que es un problema de red, no de la clave ni del modelo |
| `empty` | Respuesta vacía o bloqueada por seguridad | Que no se generó contenido y por qué, si el proveedor lo informa |
| `format` | La IA no devolvió el formato esperado | Que hubo un problema de formato, tras haber reintentado automáticamente una vez |

**Regla de clasificación:** el código de error debe determinarse leyendo tanto el estado HTTP como, cuando exista, el mensaje textual devuelto por el proveedor — un mismo estado HTTP (ej. 400) puede significar cosas distintas (clave inválida vs. modelo retirado) y deben distinguirse.

**Política de reintento:** solo los errores de formato (la IA no devolvió JSON válido según el esquema esperado) deben reintentarse automáticamente, y como máximo una vez, retroalimentando el error de formato al modelo. Errores de configuración, autenticación, permisos, modelo no disponible, límite de uso, red o timeout **no deben reintentarse automáticamente** — duplican costo y latencia sin poder resolver el problema real.

**Timeout:** toda llamada al proveedor debe tener un límite de tiempo explícito, con un error `timeout` diferenciado de un error `network`.

### 7.7 Sistema de propuestas y validador anti-invención

**Propósito:** que "la IA nunca inventa" (P4) sea una garantía estructural, no una promesa del prompt.

**Requisitos del control (`core/tailor/guard.ts`, local, sin IA, sobre cada texto antes de mostrarlo):**
1. Leer el texto completo, en minúsculas o mayúsculas y de cualquier oficio, y compararlo con las líneas de la persona.
2. **Frenar** productos, tecnologías, cifras, años, títulos, matrículas, certificaciones y niveles de idioma sin respaldo. Un toque nunca los autoriza: se escriben en la Base. Una cifra tiene que salir del mismo ítem y del mismo contexto.
3. **Preguntar** cuando la palabra dudosa está junto a algo que sí es de la persona, mostrando su línea. «Sí, es así» queda en `base.equivalences`, atado a esa línea: si la línea cambia o se borra, deja de valer.
4. Una respuesta negativa («nunca usé X») no respalda X. Lo que se está aprendiendo solo aparece con «en formación».
5. Rechazar palabras prohibidas del perfil, comparadas como palabras enteras.
6. Una reescritura sin destino, o cuyo «antes» no coincide con una línea del CV, se descarta.
7. `maxAutoChanges` conserva las propuestas que más responden al aviso, no las primeras.
8. «Incluir» solo inserta contenido de la Base, por su `id`. Un `id` inexistente se descarta.
9. Lo frenado por sus palabras vuelve a la IA una sola vez, y lo corregido pasa por el mismo control.

**Cambios sin IA (`core/tailor/localChanges.ts`):** orden de habilidades, logros y proyectos, titular «Objetivo: puesto» e inclusión de lo que el perfil oculta y el aviso pide. Los trabajos siempre van por fecha, el actual primero. Un cargo que se tuvo nunca se modifica.

**Tabla de requisitos (`core/match/`):** cada requisito lleva la frase del aviso, su exigencia (excluyente, obligatorio, deseable o mencionado), la línea que lo demuestra y un veredicto. `matched` y `missing` salen de esta tabla, no de la IA. Permiso, turnos, movilidad y ubicación se comparan en el dispositivo y no forman parte de lo que la app agrega a los envíos.

**Requisito de transparencia:** las propuestas descartadas por el validador deben mostrarse al usuario junto con el motivo del descarte. Nunca deben desaparecer en silencio — eso generaría desconfianza sobre por qué el CV final no coincide con lo esperado.

**Aplicación de cambios aceptados:** debe ser una operación puramente local y determinista (sin nueva llamada a IA). Lo que el usuario aprobó, byte a byte, es lo que debe obtener.

### 7.8 Editor final

**Requisitos funcionales:**
- Alternar entre vista previa (fiel al resultado exportado) y edición de texto libre.
- Edición por sección: resumen, cuerpo de cada ítem, viñetas individuales (agregar y eliminar viñetas, no solo editar las existentes).
- Ninguna viñeta vacía dejada por el usuario debe llegar a ningún formato de exportación.

### 7.9 Pantalla de revisión final pre-exportación

**Propósito:** un único lugar de confirmación rápida antes de generar archivos, para minimizar errores tontos (nombre de archivo por defecto sin sentido, exportar sin haber puesto el nombre de la empresa, etc.).

**Debe mostrar y permitir editar en la misma pantalla:**
- Perfil seleccionado (solo lectura, informativo).
- Idioma del CV (solo lectura, informativo).
- Empresa (editable — se usa en carta, correo y nombre de archivo sugerido).
- Nombre del archivo a exportar (editable, con un valor por defecto sensato precompuesto).
- Selección de qué documentos adicionales generar: correo (sí/no), carta (sí/no), mensaje de LinkedIn (sí/no).
- Los botones de exportación (PDF, DOCX, Markdown, texto plano).

**Criterio de aceptación:** debe ser posible llegar de esta pantalla a un archivo descargado con una sola acción adicional, y la versión debe quedar guardada en el historial automáticamente al exportar por primera vez en esa sesión — sin un paso de "guardar" separado que el usuario pueda olvidar.

### 7.10 Exportación

**Formatos obligatorios:** PDF, DOCX, Markdown, texto plano.

**Requisitos de compatibilidad ATS (aplican a PDF y DOCX):**
- Una sola columna; prohibidas las tablas para maquetar contenido, los iconos y las imágenes decorativas.
- Texto real y seleccionable (nunca texto rasterizado como imagen).
- Metadatos limpios y correctos: título, autor, idioma, palabras clave (tomadas del análisis de la oferta), sin ruido adicional.
- Viñetas simples, tipografías estándar.

**Requisito de nombre de archivo:** debe derivarse de forma segura para el sistema de archivos (sin caracteres inválidos), editable por el usuario en la pantalla de revisión final (7.9), con un valor por defecto que combine nombre del candidato y empresa cuando esté disponible.

**Rendimiento:** las librerías de exportación (PDF/DOCX) deben cargarse de forma diferida (solo cuando el usuario exporta), nunca deben formar parte de la carga inicial de la aplicación.

### 7.11 Documentos de postulación (correo, carta, LinkedIn)

**Requisitos funcionales:**
- Generados a partir del CV ya aprobado por el usuario, nunca de la base completa sin filtrar.
- El nombre real del candidato y el nombre de la empresa se insertan **localmente**, después de recibir la respuesta de la IA — la IA solo debe ver marcadores neutros. Esto mantiene la garantía de contexto mínimo (P6) también en esta funcionalidad.
- Cada documento debe poder copiarse al portapapeles con una sola acción.

### 7.12 Historial y versionado

**Requisitos funcionales:**
- Cada generación exportada queda registrada como una versión independiente, con el snapshot del CV, el análisis de la oferta y el estado final de cada propuesta (para poder responder no solo "qué CV generé" sino "por qué quedó así").
- Comparación entre dos versiones mediante diferencias línea a línea, mostrando qué se agregó y qué se quitó.
- Restaurar una versión debe devolver al usuario al editor con ese contenido cargado, listo para volver a exportar o ajustar.
- Eliminar una versión debe pedir confirmación explícita, sin excepción.

### 7.13 Almacenamiento local, respaldos e importación

**Requisitos funcionales:**
- Toda la información del usuario persiste en almacenamiento local del navegador (IndexedDB o equivalente), organizada de forma que sea sencillo introducir cifrado en el futuro sin rediseñar el resto del sistema (una capa de serialización aislada).
- El esquema de datos debe incluir un número de versión para permitir migraciones futuras sin perder datos existentes.
- Exportar un respaldo completo como archivo descargable (formato abierto, ej. JSON), que incluya base, perfiles y versiones, y que **nunca** incluya claves de API.
- Importar un respaldo debe validarse estructuralmente antes de aplicarse (rechazar archivos corruptos o de otra procedencia con un mensaje claro) y **debe pedir confirmación explícita antes de reemplazar los datos actuales**, dado que es una operación destructiva.

### 7.14 Ajustes

**Requisitos funcionales:**
- Configuración del proveedor de IA activo, su clave y su modelo favorito (con Model Discovery integrado, ver 7.6).
- Prueba de conexión explícita que confirme si la configuración actual funciona, antes de que el usuario dependa de ella en medio de una postulación.
- Modo demo: cargar de un solo clic una Base Profesional ficticia completa con al menos un par de perfiles de ejemplo, y poder eliminarla de un solo clic para empezar desde cero. Debe estar disponible solo cuando la base está vacía, para no arriesgar pisar datos reales del usuario.
- Exportar/importar respaldos (ver 7.13).
- Una acción explícita de "borrar todos los datos" que elimine absolutamente todo, incluidas las claves de API guardadas — su etiqueta y su comportamiento deben coincidir exactamente; no debe existir una acción que diga "borrar todo" y en la práctica conserve algo.

---

## 8. Requisitos no funcionales

### 8.1 Rendimiento y mobile-first

- Diseño mobile-first: la experiencia en un teléfono Android de gama media es el caso base, no una adaptación posterior del diseño de escritorio.
- Cero frameworks de UI pesados y cero CSS-in-JS: hoja de estilos propia con tokens de diseño reutilizables.
- Tipografías del sistema operativo (sin descarga de fuentes web) para eliminar el parpadeo de carga de texto.
- Cualquier dependencia pesada (generadores de PDF/DOCX) debe cargarse de forma diferida, fuera de la ruta crítica de arranque.

### 8.2 PWA e instalación

- La aplicación debe ser instalable sin depender de una tienda de aplicaciones.
- El armazón de la aplicación (interfaz, lógica, estilos) debe funcionar completamente sin conexión; únicamente las llamadas al proveedor de IA requieren red.
- Debe incluir manifiesto con íconos en los tamaños estándar requeridos por Android e iOS, nombre corto y color de tema coherente con el diseño.

### 8.3 Responsive

- Navegación adaptada al tamaño de pantalla: barra inferior de pestañas en móvil, barra lateral en escritorio, con el mismo conjunto de funcionalidades disponible en ambos casos — ninguna función debe ser exclusiva de un tamaño de pantalla.

### 8.4 Accesibilidad

- Todo botón que solo contenga un ícono debe tener una etiqueta accesible descriptiva.
- Los diálogos modales deben identificarse como tales para tecnologías de asistencia y ser navegables por teclado.
- Los mensajes de resultado de una acción (éxito o error) deben anunciarse a lectores de pantalla, no depender únicamente del color.
- El contraste de color del tema debe cumplir un nivel razonable de legibilidad tanto en el modo oscuro de la interfaz como en la vista previa del documento (fondo claro).

### 8.5 Privacidad y seguridad

- Ningún dato personal del usuario sale de su dispositivo salvo en las llamadas directas al proveedor de IA que el propio usuario configuró, y únicamente con el contexto mínimo definido en 7.5.
- No existe telemetría, analítica de uso ni publicidad de ningún tipo.
- Las claves de API se almacenan únicamente en el dispositivo del usuario y nunca se incluyen en un respaldo exportable.
- El cifrado en reposo de los datos locales es una mejora deseable pero no bloqueante para v1.0 (ver §14); la arquitectura debe dejar preparado el punto de extensión para incorporarlo sin rediseño.

### 8.6 Compatibilidad ATS

Ver el detalle completo en 7.10. Como requisito transversal: cualquier funcionalidad nueva de exportación o diseño visual debe pasar primero por la pregunta "¿un sistema ATS puede seguir leyendo esto como texto estructurado?".

---

## 9. Manejo de errores y estados

Toda operación asíncrona visible al usuario (análisis con IA, generación de propuestas, generación de documentos, exportación, importación de respaldo, descubrimiento de modelos) debe implementar explícitamente los cuatro estados siguientes; ninguno es opcional:

| Estado | Requisito |
|---|---|
| **Carga** | Indicador visual inmediato al iniciar la operación; nunca una pantalla congelada sin señal de que algo está ocurriendo. |
| **Éxito** | Confirmación clara del resultado, con el siguiente paso evidente. |
| **Error** | Mensaje específico según la causa real (ver taxonomía de 7.6 para errores de IA); nunca un mensaje genérico tipo "algo salió mal" cuando se conoce la causa. Debe ofrecer una acción de recuperación (reintentar, corregir configuración, etc.), no solo informar. |
| **Vacío** | Cuando una lista no tiene elementos (sin perfiles, sin versiones, sin propuestas), debe explicar por qué está vacía y qué acción tomar — nunca un espacio en blanco sin contexto. |

**Requisito de resiliencia:** un error en cualquier paso del flujo de adaptación (§7.4) debe permitir reintentar ese paso sin perder el trabajo ya hecho en pasos anteriores (oferta pegada, perfil elegido, respuestas ya dadas).

---

## 10. Criterios de aceptación para la versión 1.0

La versión 1.0 se considera lista para publicarse cuando cumple, verificablemente, lo siguiente:

1. Los comandos estándar de instalación, desarrollo, pruebas y compilación se ejecutan sin errores en un entorno limpio.
2. Todas las pruebas automatizadas de la lógica de negocio pasan, cubriendo como mínimo: el resolver determinista (§5.2, invariante 2), el validador anti-invención (§7.7), la redacción de contexto hacia la IA (§7.5), y la taxonomía de errores del proveedor de IA (§7.6).
3. Se ha completado al menos una prueba manual del flujo completo (§7.4) contra un proveedor de IA real, cubriendo: análisis exitoso, clave inválida, y modelo no disponible — verificando que cada caso produce el mensaje correcto de la tabla en 7.6.
4. Los doce módulos funcionales listados en §7 están implementados según su especificación, sin funcionalidades a medio terminar visibles al usuario.
5. La aplicación es instalable como PWA y el armazón funciona sin conexión.
6. No existen mensajes de error genéricos o engañosos en ningún punto identificado de la taxonomía de errores de IA.
7. Ninguna operación destructiva (borrar perfil, borrar versión, importar respaldo, borrar todos los datos) ocurre sin confirmación explícita del usuario.
8. La documentación (README, ARCHITECTURE, ROADMAP, este documento) refleja fielmente el comportamiento real del sistema.

Si alguno de estos puntos no se cumple, el proyecto no debe etiquetarse como 1.0 — puede publicarse como versión candidata (release candidate) con el punto pendiente documentado explícitamente, nunca en silencio.

---

## 11. Fuera de alcance para 1.0 (Fase 2 y posteriores)

Estas funcionalidades son válidas y están en el roadmap, pero **no deben implementarse antes de que la v1.0 cumpla el §10 completo**, para no diluir el foco en un producto terminado:

- Cifrado en reposo de los datos locales.
- Proveedores de IA adicionales que requieran ejecución local (ej. Ollama) — la interfaz ya lo permite sin cambios estructurales, pero la implementación concreta es Fase 2.
- Integración continua / automatización de despliegue.
- Sincronización entre dispositivos.
- Sistema de plugins de terceros.
- Seguimiento del estado de postulaciones (kanban).
- Internacionalización completa de la interfaz de la aplicación (hoy solo el **contenido del CV** soporta español/inglés; los textos de la interfaz misma están en español).
- Plantillas visuales adicionales de CV, siempre que se mantenga la compatibilidad ATS como requisito no negociable de cualquier plantilla nueva.

---

## 12. Glosario

| Término | Significado en este proyecto |
|---|---|
| **Base Profesional** | La única fuente de verdad de datos del usuario; nunca un CV en sí misma. |
| **Perfil** | Una configuración de reglas y excepciones aplicada sobre la Base Profesional; no una copia de datos. |
| **Snapshot** | El resultado de resolver una Base Profesional con un Perfil: un CV materializado, listo para editar o exportar. |
| **Propuesta (Change Proposal)** | Una unidad de cambio sugerida por la IA, revisable individualmente antes de aplicarse. |
| **Redacción de contexto** | El proceso de excluir estructuralmente datos sensibles antes de que cualquier información llegue a un prompt de IA. |
| **Model Discovery** | El mecanismo por el cual la aplicación consulta al proveedor de IA qué modelos existen para la clave del usuario, en lugar de tener nombres de modelo fijos en el código. |
| **ATS** | Applicant Tracking System — software usado por reclutadores para leer y filtrar CVs automáticamente; determina buena parte de las restricciones de formato de exportación. |
| **Validador anti-invención** | Componente local, sin IA, que revisa cada propuesta antes de mostrarla y descarta cualquiera que introduzca información no presente en la base del usuario. |
