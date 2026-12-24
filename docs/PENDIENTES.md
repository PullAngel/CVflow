# Pendientes y próximos cambios

Lista viva de lo que está decidido y todavía no se hizo, con el detalle suficiente para
retomarlo sin depender de ninguna conversación. Lo hecho se mueve a `CHANGELOG.md`.

Última actualización: 2026-12-24 (rama `dev`).

## 0. Motor de adaptación: etapas 4 a 6

Las etapas 0 a 3 están en `dev` (1.6.0). Antes de seguir, Angel las prueba con avisos reales.

- **Por mirar con Claude real:** si Haiku en esfuerzo alto alcanza o conviene Sonnet
  («Comparar con Sonnet» en la revisión), cuánto tarda y cuántas propuestas se frenan.
- **Etapa 4, control antes de exportar:** relectura del propio PDF, ortografía, meses
  faltantes, siglas, enlaces en certificaciones, «Estricto», foto apagada al empezar y dos
  páginas cuando el contenido responde al aviso.
- **Etapa 5:** cartas y mensajes con hechos del aviso, seguimiento y canal por postulación.
- **Etapa 6:** textos para LinkedIn y `cv.json`.
- **No hecho de la etapa 3:** que la IA deje un hueco `[cifra]` para completar. Por ahora las
  cifras se agregan editando el texto.

## 1. Hecho el 2026-12-18 en `dev`, falta probarlo en pantalla

Estos cuatro cambios están en `CHANGELOG.md` con su detalle. Pasaron `tsc`, `vitest`,
`build` y `build:artifact`, pero no se abrieron en un navegador ni contra Claude real:

- **Estilos de escritura**: 8 predefinidos con ejemplo, estilos propios, predeterminado por
  tipo de texto en Ajustes, estilo por perfil y selector de un solo uso. Decisiones tomadas
  con Angel: 6 a 8 presets; el «Sobre mí» generado llega como cambio a revisar y no pisa
  `summaryOverride`; la guía va en español y se pide escribir en el idioma del perfil.
- **«Deshacer» de la importación** que sobrevive al cambio de pestaña y a recargar.
- **CV en inglés** con traducciones guardadas en la Base y revisadas una por una.
- **Buscar ofertas** en cuatro grupos de fuentes, sin repetidos.

Qué mirar al probar:

- Ajustes › Estilos de escritura: crear, editar, borrar, predeterminado por texto.
- Perfil › «Proponer «Sobre mí» con IA»: ver el antes y después, aceptar o descartar.
- Experiencia › Banco de respuestas › «Redactar con IA»: una pregunta que la Base no responde
  (salario) tiene que volver vacía.
- Adaptar › documentos de postulación › «Estilo de escritura» y «Volver a generar».
- Perfiles › «Versión en inglés» y «Traducciones»: revisar la traducción de un título
  argentino (Tecnicatura) y de un nivel de idioma.
- Buscar: cuánto tarda y cuánto plan gasta con los 4 grupos; si alguno no responde.

Queda para después:

- Estilos para otros textos que se sumen (por ejemplo, el titular).
- El campo `tone` del perfil (formal, neutral, cercano) sigue existiendo y convive con el
  estilo en las propuestas de adaptación. Se podría unificar más adelante.
- Si los 4 grupos de búsqueda gastan demasiado plan o chocan con un límite de uso, bajar a
  dos grupos por defecto.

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
- Preguntar el destino también en otros lugares desde donde se pueda sumar un CV, si aparecen.
- Pasarlo a `main` y al artefacto cuando Angel lo confirme.

## 3. Pendientes anteriores

- **Enlaces a los que Claude no tiene acceso** (LinkedIn y otros portales que bloquean la
  lectura): mejorar el flujo para traer el aviso con menos pasos. Para después.
- **Buscar ofertas**: hecho en `dev` (ver arriba). Límite que queda: la app no puede consultar
  Google ni DuckDuckGo ni abrir LinkedIn por su cuenta, solo usar la búsqueda web de Claude;
  para esos motores ofrece enlaces que la persona abre en su navegador.
- **Búsqueda inversa**: desde el CV hacia una variedad de trabajos.
- **Plantillas visuales** más trabajadas para el CV, como sprint propio.
- **Medir el consumo real de plan** por tarea y ajustar `MOMENTS`.
- **`mirror.ts`**: borrado el 2026-12-18 con su prueba, con el sí de Angel. Nada lo importaba
  desde que existe la copia en la cuenta (`accountSync.ts`).
- **Datos que permanecen y quedan resguardados, con poca fricción** (pedido de Angel,
  2026-12-18): que la Base, los perfiles y el historial de postulaciones no se pierdan si el
  navegador borra los datos o se cambia de dispositivo, sin pasos manuales para la persona.
  Hoy existen el respaldo que se exporta a mano y, solo en el artefacto, la copia en la cuenta.
  **Se trabaja después**, cuando esté lista la skill de Master of Artifacts. Solo anotado.
- **Probar la rama `version-agnostica-api-key-2026-12-18`** con una clave de Gemini real
  (la versión anterior, sin Claude de motor).

## Ramas (2026-12-18)

- `main` y `dev`: la versión con Claude de motor y CVs con foto. `main` despliega en GitHub
  Pages en cada push.
- `version-agnostica-api-key-2026-12-18`: respaldo de la versión sin Claude, con Gemini y
  clave propia (v1.5.0). Se trabajará en el futuro.
