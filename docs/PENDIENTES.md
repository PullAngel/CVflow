# Pendientes y próximos cambios

Lista viva de lo que está decidido y todavía no se hizo, con el detalle suficiente para
retomarlo sin depender de ninguna conversación. Lo hecho se mueve a `CHANGELOG.md`.

Última actualización: 2026-12-18 (rama `dev`).

## 1. Estilos de escritura: una capa de personalización de los textos

**Pedido por Angel el 2026-12-18. Es el próximo cambio grande.**

### Qué se quiere

Hoy la IA escribe el «Sobre mí» del CV, la carta de presentación, el correo, el mensaje de
LinkedIn y las respuestas del banco con un tono fijo por perfil (`formal`, `neutral`,
`warm`). Se quiere que la persona elija **cómo suenan** esos textos, con una capa de
personalización que cubra:

- el «Sobre mí» (resumen) del CV;
- la carta de presentación;
- el correo de postulación y el mensaje para LinkedIn;
- las respuestas del banco de respuestas;
- otros contenidos de texto que se sumen después.

Cada contenido se configura por separado, porque un «Sobre mí» técnico y una carta personal
no tienen por qué compartir estilo.

### Cómo se elige

1. **Estilos predefinidos**, a modo de perfiles de escritura. Ejemplos dados por Angel:
   *técnico y puntual*, *personal*, *over-marketing*. Hay que definir más (por ejemplo
   *ejecutivo*, *cercano*, *académico*), cada uno con su descripción corta y un ejemplo
   visible, para que se pueda elegir mirando cómo suena.
2. **Texto libre**, una indicación que la IA interpreta («directo, sin adjetivos, con cifras»).
   Convive con un estilo predefinido: el texto libre se suma o lo afina, no lo reemplaza.
3. **El estilo propio**: la persona puede guardar sus indicaciones como un estilo nuevo con
   nombre y volver a usarlo.

### Dónde vive cada cosa

- **Ajustes** es donde se administra: se crean, editan y borran estilos, y se marca **uno
  predeterminado por tipo de contenido**.
- **Al crear cada texto** (por ejemplo en el paso de documentos de postulación, o al generar
  el «Sobre mí» de un perfil) hay una **pestaña o selector para cambiar el estilo solo esa
  vez**. Llega **ya puesto con el predeterminado**: si la persona no abre ni toca nada, se usa
  ese. Elegir otro no cambia el predeterminado de Ajustes.
- Un perfil de CV puede recordar el estilo que prefiere, como hoy recuerda la foto. Si no
  tiene uno, usa el predeterminado de Ajustes.

### Regla de oro: el estilo nunca debilita el resultado

Angel lo pidió explícito: **todos los estilos siempre apuestan al mejor resultado que un CV
pueda tener y deben servir para pasar los filtros actuales** (ATS y lectura rápida de quien
recluta). Eso se traduce en reglas que **ningún estilo puede saltarse**:

- Compatibilidad ATS: texto plano real, una columna, sin tablas ni iconos, palabras clave de
  la oferta en el vocabulario de la oferta.
- Logros con cifras cuando existen en la Base; nada de adjetivos vacíos.
- Longitud acorde al soporte (resumen corto; carta de una página).
- Un estilo cambia **la voz** (registro, ritmo, persona gramatical, calidez), no el
  **contenido verdadero**.

Por eso *over-marketing* tiene que seguir siendo verificable: puede ser enérgico y
orientado a resultados, pero no puede afirmar nada que no esté en la Base. Aplica sin
excepción el principio de `CLAUDE.md`: **la IA nunca inventa**. El validador
`validateProposals` y la evidencia de `src/core/tailor/evidence.ts` siguen mandando sobre
cualquier estilo. Un estilo mal escrito no puede dejar pasar una tecnología, una cifra o un
puesto que la persona no tiene.

### Privacidad

La indicación de estilo es texto de la propia persona y viaja a la IA con el resto del
prompt. No debe incluir nombre, teléfono, correo ni notas privadas; se avisa en la interfaz,
igual que en el importador de CV. Los estilos se guardan en el dispositivo y entran en el
respaldo (campo opcional, sin subir la versión de Dexie).

### Diseño técnico propuesto

- **Modelo** (`core/domain/model.ts`): `WritingStyleSchema` = `{ id, name, kind: "preset" |
  "custom", appliesTo: ContentKind[], guidance: string, createdAt }` y, en `Settings`,
  `defaultStyles: Partial<Record<ContentKind, string>>` (id del estilo por tipo de
  contenido). `ContentKind` = `"summary" | "coverLetter" | "email" | "linkedin" | "answer"`.
  `Profile.styles?: Partial<Record<ContentKind, string>>` para lo que recuerda cada perfil.
  Todo opcional: lo guardado hoy sigue cargando.
- **Núcleo** (`core/style/`): los estilos predefinidos como datos; `resolveStyle(kind,
  profile, settings, override?)` que devuelve el estilo efectivo (override de este uso →
  perfil → predeterminado de Ajustes → estilo base «neutral»); y `styleInstruction(style,
  freeText)` que arma la instrucción para el prompt.
- **Prompts** (`core/prompt/PromptEngine.ts`): hoy `tone` sale de `rules.tone`. La instrucción
  de estilo se agrega como un bloque propio y **siempre después** de las reglas
  anti-invención y ATS, con la frase explícita de que no puede contradecirlas. Una prueba
  afirma sobre el texto final del prompt que las reglas siguen presentes con cualquier
  estilo (la lección del proyecto: probar la garantía, no la función).
- **Interfaz**: tarjeta «Estilos de escritura» en Ajustes (lista, crear, editar,
  predeterminado por contenido); selector compacto en cada lugar donde se genera un texto,
  con el predeterminado ya marcado y una vista de cómo suena.
- **Pruebas**: resolución en cascada del estilo; el predeterminado se usa sin tocar nada; un
  override de un solo uso no cambia el predeterminado; un estilo con instrucciones
  maliciosas o contrarias («inventa logros») no altera el bloque anti-invención; los
  estilos viajan en el respaldo y un respaldo viejo sin ellos sigue entrando.

### Preguntas abiertas

- ¿Cuántos estilos predefinidos al empezar? Propuesta: 6 a 8, con ejemplo cada uno.
- ¿El «Sobre mí» generado reemplaza `summaryOverride` del perfil o se propone como un cambio
  más para revisar? Propuesta: como cambio para revisar, igual que el resto, porque «la IA
  propone, la persona decide».
- ¿Estilos distintos en español e inglés? Propuesta: la guía se escribe en español y se pide
  respetar el idioma del perfil.

## 2. Importar CV, banco de fotos y deshacer (en curso en `dev`)

Pedido el 2026-12-18 tras probar el artefacto: importar un CV viejo borró datos y subir una
foto de prueba borró la anterior.

Hecho (ver `CHANGELOG.md`):

- Puntos de restauración automáticos antes de importar, cargar o quitar la demo y quitar una
  foto, con pantalla en Ajustes para volver (viajan en el respaldo y la copia de la cuenta).
- Banco de fotos con recorte, una predeterminada y una elegible por perfil. La foto de un CV
  importado se guarda en el banco sin pisar la actual.
- Plan de importación: qué es nuevo, qué ya está y qué se parece a algo guardado, con destino
  (perfil general, un solo perfil o un perfil nuevo) y completar sin pisar.

Hecho también: la pantalla de importación con destino y revisión por entrada, «Deshacer» al
terminar, «Nuevo perfil desde un CV» en Perfiles y la ayuda de la IA con duplicados dudosos.
Probado en el navegador contra el Claude simulado (importar a un perfil nuevo, ver que solo
tiene lo del CV, volver desde Ajustes).

Falta:

- Probar con un CV real de QA contra el artefacto y contra Claude real.
- El aviso con «Deshacer» se pierde al cambiar de pestaña; el punto sigue en Ajustes.
- Preguntar el destino también en otros lugares desde donde se pueda sumar un CV, si aparecen.
- Pasarlo a `main` y al artefacto cuando Angel lo confirme.

## 3. Pendientes anteriores

- **Enlaces a los que Claude no tiene acceso** (LinkedIn y otros portales que bloquean la
  lectura): mejorar el flujo para traer el aviso con menos pasos. Para después.
- **Buscar ofertas** muestra muy pocas: al menos 5 portales de empleo, LinkedIn Jobs, Google
  y DuckDuckGo, quitando repetidas.
- **Búsqueda inversa**: desde el CV hacia una variedad de trabajos.
- **Plantillas visuales** más trabajadas para el CV, como sprint propio.
- **Medir el consumo real de plan** por tarea y ajustar `MOMENTS`.
- **`mirror.ts`** (copia en `window.storage`) quedó sin uso desde la copia en la cuenta.
  Borrarlo con su prueba requiere confirmación de Angel.
- **Probar la rama `version-agnostica-api-key-2026-12-18`** con una clave de Gemini real
  (la versión anterior, sin Claude de motor).

## Ramas (2026-12-18)

- `main` y `dev`: la versión con Claude de motor y CVs con foto. `main` despliega en GitHub
  Pages en cada push.
- `version-agnostica-api-key-2026-12-18`: respaldo de la versión sin Claude, con Gemini y
  clave propia (v1.5.0). Se trabajará en el futuro.
