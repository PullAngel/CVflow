# Arquitectura de CVFlow

Este documento explica el diseño, las decisiones importantes y — porque un proyecto a diez años lo necesita — las alternativas que se descartaron y por qué.

## Visión en una frase

Una función pura en el centro, efectos en los bordes:

```
ProfessionalBase ──┐
                   ├─ buildResume() ─→ ResumeSnapshot ─→ export / versión
Profile (reglas) ──┘        ▲
                            │ ChangeProposals (aceptadas)
        IA (analiza y propone; nunca aplica)
```

## El modelo de datos: Base → Perfil → Snapshot → Versión

| Concepto | Qué es | Qué NO es |
|---|---|---|
| **ProfessionalBase** | Única fuente de verdad del usuario | Un CV |
| **Profile** | Reglas + overrides por ítem (referencias por id) | Una copia de los datos |
| **ResumeSnapshot** | CV resuelto y materializado | Algo editable en la base |
| **Version** | Snapshot congelado + análisis + propuestas | Un archivo suelto |

**Invariante central:** editar la base se propaga a todos los perfiles porque los perfiles solo *referencian*; un override (`include: false` o `textOverride`) es la excepción explícita que pide la especificación ("salvo que el usuario indique lo contrario").

Las versiones guardan también el análisis de la oferta y las propuestas con su estado: el historial no es solo "qué CV generé" sino **por qué quedó así** — auditable años después.

## Decisiones y alternativas

### 1. Zod-first: los esquemas son los tipos

Existen tres fronteras donde entran datos no confiables: la respuesta de la IA, la importación de respaldos y datos antiguos en IndexedDB. Definir esquemas Zod e inferir los tipos (`z.infer`) garantiza que la validación en runtime y el tipado en compile-time no puedan divergir jamás.

*Alternativas descartadas:* interfaces TS + validación manual (divergen con el tiempo); io-ts/valibot (ecosistema menor); JSON Schema (peor DX en TS).

### 2. La IA propone diffs con texto final; la aplicación es local

Cada `ChangeProposal` lleva `before`/`after` (u `orderedList`). Aplicar lo aceptado es `applyProposals()`, una función pura sin IA.

*Alternativas descartadas:*
- **La IA devuelve el CV completo reescrito**: opaco, imposible de revisar cambio a cambio, invita a la alucinación.
- **Segunda llamada a la IA para aplicar lo aceptado**: costo extra, latencia, y el resultado puede diferir de lo que el usuario aprobó.

El diseño elegido da revisión WYSIWYG exacta: lo que apruebas es, byte a byte, lo que obtienes.

Caso especial — `include-item` (la IA propone incluir un ítem que el perfil excluye): el texto insertado sale de un **catálogo local** (`buildItemCatalog()`: resolución completa de la base sin exclusiones), nunca del `after` de la IA. Así ni siquiera este tipo de propuesta puede introducir contenido fabricado, y el validador descarta ids inexistentes.

### 3. Validador anti-invención local (mejora sobre la especificación)

"No inventes" en el prompt no es una garantía; es una petición. `validateProposals()` extrae el vocabulario técnico de la base y **descarta** cualquier propuesta cuyo `after` introduzca tecnologías inexistentes, además de aplicar las palabras prohibidas del perfil y el tope `maxAutoChanges`. Las propuestas descartadas se muestran al usuario con el motivo — transparencia, no censura silenciosa.

### 4. Contexto mínimo por construcción, no por disciplina

`redactBase()` en el Prompt Engine es la **única** vista de la base que puede entrar a un prompt. Teléfono, email, nombre, salario, notas privadas y notas de la oferta no están "filtrados": estructuralmente no existen en esa vista. Un test lo verifica y cualquier PR que lo rompa falla en CI.

### 4b. Fiabilidad ante respuestas malformadas

Toda respuesta de la IA pasa por `extractJson` + validación Zod. Si falla, el pipeline reintenta **una vez** devolviendo el error de parseo al modelo con temperatura 0.1; a la segunda falla, el error llega a la UI. Un reintento (no N): cubre la gran mayoría de fallos de formato sin enmascarar problemas reales ni multiplicar el gasto de la cuota gratuita del usuario.

### 4c. Identidad sustituida localmente en cartas y correos

Como el nombre real nunca viaja a la IA (ver 4), los documentos de postulación se generan con los marcadores `[Nombre]`/`[Empresa]` y el pipeline los sustituye **localmente** tras recibir la respuesta. El usuario recibe texto listo para enviar sin ceder identidad al proveedor.

### 5. AIProvider como puerto (hexagonal en miniatura) + Model Discovery

`core/ai/AIProvider.ts` define la interfaz; `providers/gemini.ts` la implementa; `providers/index.ts` es el registry. El pipeline (`tailor/pipeline.ts`) solo conoce el puerto. Añadir Ollama es un archivo de ~60 líneas.

**No existe ningún nombre de modelo en el código.** El puerto expone `listModels()`: al configurar la API key, la app consulta al proveedor, filtra modelos compatibles con generación de texto y el usuario elige un favorito que se recuerda por proveedor (`Settings.favoriteModels`). Los errores se clasifican con una taxonomía explícita (`AIErrorCode`); el código `model-unavailable` se detecta leyendo el **mensaje del cuerpo** además del status HTTP (Google reporta modelos retirados con 400/404 y un texto explicativo — clasificar solo por status produce mensajes engañosos). Ante ese código, el store olvida el favorito e invalida la caché de descubrimiento: la app se auto-recupera cuando un proveedor renombra o retira un modelo.

Los mapeos (`mapGeminiError`, `mapTransportError`) y el parseo del descubrimiento (`parseModelList`) son **funciones puras exportadas**, testeadas sin mockear `fetch`; `complete`/`listModels` son cáscaras de transporte finas con timeout de 60 s.

*Alternativa descartada:* SDKs oficiales por proveedor — dependencias pesadas para lo que es una llamada `fetch` con JSON mode; el adaptador propio mantiene el bundle mínimo (crítico en Android de gama media).

### 6. Zustand para estado, sin router

- **Zustand** sobre Context/Redux: API mínima, sin providers anidados, suscripciones selectivas (menos re-renders en móviles modestos). El store es una capa fina de coordinación; **cero reglas de negocio** viven ahí, así que reemplazarlo costaría una tarde.
- **Sin librería de rutas**: cinco vistas de nivel superior y un asistente que es una máquina de estados (`TailorStep`). En una PWA instalada y local, las URLs profundas no aportan; un router agregaría dependencia y complejidad. Si el roadmap trae deep-links, se añade después sin reescribir nada.

### 7. Exportadores con carga diferida

pdfmake (~1 MB) y docx se importan con `import()` dinámico y van en chunks propios (`vite.config.ts → manualChunks`). El arranque de la app nunca paga por ellos.

*Sobre PDF:* pdfmake se eligió frente a `pdf-lib` (layout de texto manual) y `@react-pdf/renderer` (más pesado) porque da texto real seleccionable — requisito ATS — layout declarativo de una columna y control del bloque `info` (título, autor, subject, keywords). Los tipos de pdfmake son laxos; el `any` queda confinado al adaptador, nunca en el dominio.

### 8. Almacenamiento con costura para cifrado

`serialize()`/`deserialize()` en `storage/db.ts` hoy son identidad. Añadir cifrado AES-GCM con passphrase es cambiar esas dos funciones (y un flujo de desbloqueo en UI) — ningún otro módulo se entera. La versión de Dexie es el mecanismo de migración; `SCHEMA_VERSION` viaja en cada respaldo.

### 9. "Perfil Vivo" como exclusiones, no inclusiones

Al agregar un ítem a la base, el diálogo pregunta en qué perfiles incluirlo. Internamente, marcar "no" crea un override `include: false`. Elegir exclusión-por-defecto-incluido (en vez de listas de inclusión) hace que el caso común — "esto va en todos lados" — no genere datos, y que la base siga siendo la verdad por defecto.

### 10. Licencia MIT

Para un proyecto que aspira a ser referencia, la máxima adopción y facilidad de contribución pesan más que el copyleft. AGPL se consideró (protege contra SaaS cerrados) pero desincentivaría forks y adaptaciones — y CVFlow no tiene servidor que proteger.

## Reglas de dependencia entre capas

```
ui  →  state  →  core
core no importa nada de state ni ui, ni de React, ni del DOM*
```

\* Excepción acotada: los exportadores usan `document.createElement("a")` para descargar; son el borde del sistema.

Esta regla es lo que mantiene el núcleo testeable sin navegador y portable (una CLI o una app de escritorio podrían reutilizar `core/` íntegro).

## Rendimiento en móviles de gama media

- Sin frameworks de UI ni CSS-in-JS; una hoja de estilos con design tokens.
- Fuentes del sistema: cero descarga, cero FOUT.
- Chunks pesados fuera de la ruta crítica.
- PWA con precache del shell: funciona 100 % offline salvo las llamadas a la IA.


---

## Sprint 1 — decisiones incorporadas

### Immer para el estado anidado

**Problema.** La sesión de adaptación y el snapshot en edición son estructuras profundas. Actualizarlas con `spread` manual (`{...s, session:{...s.session, job:{...}}}`) funciona hasta que alguien olvida un nivel, y entonces se pierde estado sin ningún error visible.

**Alternativas.** (a) Seguir con spreads y disciplina de revisión — barato pero frágil. (b) Aplanar el estado para que nunca haya anidamiento — distorsiona el modelo para acomodar una limitación de la herramienta. (c) Immer.

**Elección:** Immer, vía el middleware oficial de Zustand. Las recetas se leen como mutaciones y producen actualizaciones inmutables; el coste es una dependencia madura y pequeña. Además da *structural sharing*, del que depende la optimización del autosave (abajo).

### Persistencia de la sesión como frontera no confiable

La sesión en curso se persiste en IndexedDB para que ningún cierre de pestaña cueste trabajo. Al leerse **se valida con Zod**, igual que un respaldo importado: una sesión escrita por un build anterior debe poder descartarse limpiamente en vez de romper el arranque.

Los campos `busy` y `error` quedan deliberadamente fuera de lo persistido: una sesión restaurada nunca está “en vuelo”, y resucitar un mensaje de error viejo confundiría al usuario.

El autosave vive como *suscriptor* del store, no dentro de cada acción — así ninguna acción nueva puede olvidarse de guardar. Está protegido por dos filtros: comparación de referencia (barata, posible gracias a Immer) y luego debounce.

### Salida estructurada: por qué los esquemas del proveedor se escriben a mano

Ver el encabezado de `core/ai/responseSchemas.ts` para el razonamiento completo. En resumen: derivarlos automáticamente exigiría leer `_def` de Zod, que no es API pública y cambia entre versiones mayores — mala apuesta a diez años. Además el dialecto del proveedor es un artefacto genuinamente distinto (soporta un subconjunto de JSON Schema, sus `description` son *prompt engineering*, y omite a propósito los campos que asigna el código local como `id` y `status`).

La deriva entre ambos se previene con un test de paridad que construye un fixture desde cada esquema de respuesta y lo valida contra el esquema Zod correspondiente. Zod sigue siendo la única autoridad sobre qué se *acepta*; esta capa solo mejora la probabilidad de acertar a la primera.

### Modo manual como piso garantizado

`startManual()` resuelve el CV directamente desde base + reglas del perfil y salta a edición. Sin red, sin clave, sin propuestas. Es lo que hace que el producto tenga valor incluso cuando la IA no está disponible, y convierte a la IA en un acelerador y no en una dependencia dura.


---

## Sprint 2 — decisiones incorporadas

### Riesgo por tipo de cambio, no por confianza autorreportada

Pre-aceptar cambios reduce clics, pero solo es aceptable si no puede alterar hechos. La clasificación se calcula en `proposalRisk()` a partir del **tipo** de propuesta: reordenar mueve contenido existente y no puede introducir, quitar ni reformular una sola afirmación; todo lo que toque redacción o inclusión sigue siendo una decisión deliberada.

Se descartó explícitamente pedirle al modelo que reporte su propia confianza: un modelo puede estar completamente seguro de una fabricación, así que la autoevaluación no es una señal de seguridad.

### Fechas con tabla explícita en vez de `Intl`

`Intl.DateTimeFormat` es la opción obvia y es la equivocada aquí. Los nombres abreviados de mes varían entre versiones de ICU y plataformas — septiembre en español sale como "sept" o "sep" según el runtime —, de modo que el PDF exportado diferiría entre el teléfono y el portátil del usuario, y los tests de salida serían inestables por motivos ajenos al código. Veinticuatro cadenas compraron determinismo en todo entorno.

### Formularios declarativos por esquema de campos

Seis colecciones simples tenían seis componentes de formulario casi idénticos. Ahora cada colección **declara sus campos** y un `EntityForm` genérico los renderiza. El genérico está acotado a `{ id: string }` y cada `key` se valida contra las claves de la entidad, así que un nombre de campo mal escrito es un error de compilación y no una entrada silenciosamente ignorada.

Alternativa descartada: generar los formularios desde los esquemas Zod por introspección. Mismo motivo que en `responseSchemas.ts` — depender de `_def` no es API pública y envejece mal.

### Estimador de longitud: constantes derivadas, no estimadas

Las constantes de maquetación se derivan de la geometría real del exportador (A4 595×842pt, márgenes de 44pt, cuerpo de 9,5pt con interlineado 1,35) y se recortan ligeramente por debajo del máximo teórico. El sesgo es deliberado hacia "esto es más largo de lo que crees": avisar de un desborde que en realidad cabe cuesta un vistazo, mientras que no avisar de uno real cuesta un CV de dos páginas en una postulación de una.

### `headlineOverride`: un hueco detectado con datos reales

Probar con dos CVs reales de la misma persona reveló que el titular —la primera línea que lee un reclutador— solo existía en la base, sin override por perfil. Cambiar de perfil dejaba un título obsoleto justo en el campo que más debe coincidir con la oferta. Es un campo, se resuelve en el mismo punto que `summaryOverride`, y no añade complejidad estructural.
