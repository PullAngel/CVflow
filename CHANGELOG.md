# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es/). Versionado [SemVer](https://semver.org/lang/es/).

## [1.6.0] — el motor responde a lo que pide cada aviso (en `dev`, sin publicar)

Etapas 0 a 3 del plan aceptado por Angel el 2026-12-24. Medido con `src/core/__tests__/bank/`: 6 personas ficticias y 18 avisos.

| Medida | 1.5.0 | 1.6.0 |
|---|---|---|
| Frases falsas que pasan (de 37) | 22 | 0 (2 preguntan) |
| Frases verdaderas frenadas (de 27) | 11 | 0 |
| Requisitos con el veredicto correcto (de 104) | 54 | 102 |
| Primera viñeta responde al aviso (de 18) | 4 | 15 |

Con frases de reserva, escritas después de ajustar y medidas una vez a ciegas: 0 de 19 falsas pasan (antes 6) y 3 de 16 verdaderas se frenaban (antes 2); esos tres casos se corrigieron después.

### Agregado
- **Tabla de requisitos** con la frase del aviso, exigencia, variantes y la línea que lo prueba. «¿Vale la pena?» cuenta aparte obligatorios y deseables y muestra «Puede dejarte afuera»: años, idioma, título, matrícula, permiso, ubicación y turnos.
- **Control de tres salidas**: pasa, pregunta con tu línea al lado, o frena. Lo que confirmas queda en Experiencia › Lo que confirmaste, y se puede quitar.
- **Cambios sin IA**: orden de habilidades, logros y proyectos, titular como objetivo y sumar lo que el perfil oculta y el aviso pide.
- **Preguntas con tres respuestas** (Sí, lo hice; Lo estoy aprendiendo; No). «En formación» sale siempre con su aclaración.
- **Reparación**: lo frenado por sus palabras vuelve a la IA una sola vez.
- **Haiku con esfuerzo alto** al analizar, proponer, reparar y redactar. Ajustes muestra qué modelo respondió, cuánto tardó y cuánto texto viajó. «Comparar con Sonnet» en la revisión.
- «Lo que pide el aviso, en este CV», antes de exportar. Aviso si la oferta y el perfil están en idiomas distintos. Trabajos que cuentan como experiencia, por perfil. Banco de respuestas con permiso, turnos y movilidad.

### Corregido
- Los años se cuentan por rubro. Antes 3 de QA y 6 de comercio daban «9 años».
- Importar no supone: un trabajo sin fecha de fin queda por confirmar (antes «Actualidad») y un idioma sin nivel queda sin nivel (antes «intermedio»).
- «Nunca usé Kubernetes» ya no autoriza Kubernetes. Una cifra de un logro ya no respalda otra afirmación.
- Prohibir «Java» ya no frena «JavaScript». Una reescritura sin destino ya no reemplaza la descripción del puesto.
- El límite de cambios conserva los que más responden al aviso.
- Un trabajo más largo que una hoja ya no pierde texto en el PDF. El trabajo actual va primero.

### Pruebas existentes que cambiaron de expectativa
- `baseModel.test.ts`, grupos de habilidades: «Nmap, Wireshark» pasa a «Wireshark, Nmap», y «Git, SQL» a «SQL, Git». Antes el orden era alfabético; ahora es el que cargó la persona.

## [1.5.0] — la Base guarda lo que trae un CV real (en `dev`, sin publicar)

### Eliminado (2026-12-18, con el sí de Angel)
- `src/core/storage/mirror.ts` y su prueba: la copia en `window.storage` no la importaba nada desde que existe la copia en la cuenta (`accountSync.ts`). El comentario de `memoryDb.ts` que decía que esa copia sobrevivía ahora nombra lo que sí sobrevive: el respaldo exportado y, en el artefacto, la copia en la cuenta.

### Cambiado (2026-12-18, en `dev`, a pedido de Angel: «4 búsquedas me parece mucho, con 2 está bien»)
- **Buscar hace 2 búsquedas por defecto, no 4.** Los mismos cuatro grupos de sitios se reparten en dos búsquedas (`searchBatches`), así que se busca en los mismos lugares con la mitad del uso del plan. Cada búsqueda corre en Sonnet con búsqueda web, la llamada más cara de la app.
- **Casilla «Búsqueda profunda optimizada»**, apagada al empezar, con el aviso de que gasta más uso del plan: una búsqueda aparte por grupo (hasta 4), que encuentra más porque cada una mira menos sitios. Se recuerda entre visitas.
- El grupo de portales pide Computrabajo Argentina como `ar.computrabajo.com`, el que se puede leer con el link.

### Corregido (misma fecha)
- **Dos avisos distintos con el mismo título en la misma empresa se juntaban en uno** (por ejemplo, dos «Vendedor» de la misma cadena en Bumeran, uno por sucursal). Ahora el título y la empresa solo juntan avisos de sitios distintos; en el mismo sitio, otro link es otro aviso.
- Prueba existente ajustada por el cambio de diseño, sin tocar sus afirmaciones: «si un grupo falla, los demás llegan igual» ahora pide la búsqueda profunda (antes, cuatro búsquedas eran lo normal), y su proveedor falso da un sitio distinto a cada resultado (antes los dos resultados de mentira compartían `web.test`, que con la regla nueva cuenta como dos avisos del mismo sitio).

### Corregido (2026-12-18, rama `feat/leer-ofertas`, tras la prueba amplia de 62 links)
- **El HTML de TinyFish llegaba a Claude con todas sus etiquetas.** TinyFish manda la página en el campo `text` aunque sea HTML (lo dice en `format`). `bodyFromResult` ahora respeta ese campo, reconoce HTML por sus etiquetas si falta, y la página se limpia antes del prompt.
- **Un aviso borrado podía leerse como si fuera otro.** Bumeran manda un aviso borrado a `/404`, que muestra otros avisos, y `computrabajo.com.ar` manda al listado. Como ese texto sí está en la página, el control anti-invento no lo frenaba. Nuevo `looksGone`: si la dirección final es una página de error, perdió el id del aviso, o la página dice que el aviso no existe, se corta antes de llamar a Claude con «Este aviso ya no está».
- **Errores del lector en palabras:** se suma el 429 («frenó al lector por demasiados pedidos») y errores que llegan como objeto. (El 999 y el 401 ya se explicaban desde el commit anterior; la prueba amplia corrió contra el commit `9950f4f`, que todavía no leía `errors[]`.)

### Cambiado (misma fecha)
- **Lista de portales:** Bumeran, ZonaJobs, Computrabajo Argentina (`ar.computrabajo.com`), Get on Board, Lever, Workday y DameTrabajo. Sale Knauf IT (sitio de una sola empresa). Rechazados con su motivo: LinkedIn, Indeed, Glassdoor y `computrabajo.com.ar`.
- **Buscar:** los resultados de un sitio rechazado dicen «Ver en LinkedIn» (o el que sea) y que ese aviso se trae copiando el texto o con una captura.

### Cambiado (2026-12-18, rama `feat/leer-ofertas`, a pedido de Angel: «tiene mucha ficción»)
- **Adaptar, en orden de lo que funciona:** «Pegar texto» y «Subir captura» primero; «Link» después y solo para portales confirmados; el marcador «Copiar a CVFlow», plegado al final, para cualquier otro portal (LinkedIn incluido), con una explicación honesta (corre sobre la página que ya está abierta, bien en la computadora, incómodo en el teléfono).
- **Lista de portales confirmados** (`src/core/offer/platforms.ts`; ver arriba la lista vigente): primero ZonaJobs, Bumeran, Computrabajo Argentina, Get on Board y Knauf IT, probados el 2026-12-18 con TinyFish `fetch_content`, el mismo lector que usa el artefacto. Un link de otro sitio no se intenta: se dice por qué y se ofrece texto o captura. LinkedIn (`bot_blocked`, 999) e Indeed (401) se nombran con su motivo. La lista es un dato: para sumar o quitar un portal se edita `CONFIRMED_SITES`.
- **Página abierta sin descripción:** si Claude marca `complete:false` o el aviso trae menos de 12 palabras, se avisa en vez de usar un título y el texto de la empresa (pasó con un aviso de Bumeran).
- Los errores del lector llegan en palabras (`readerError`): «el sitio bloqueó al lector de páginas (error 999)», «el aviso ya no existe en ese sitio».
- **Fuera de la pantalla:** la búsqueda web como respaldo del link (no encontraba los avisos de LinkedIn ni de Indeed; `readOfferLink` queda en `core/` con sus pruebas, sin uso en la interfaz) y Firecrawl (nunca se probó). TinyFish entrega el HTML sin scripts, así que con él el camino JSON-LD no aplica; queda para otro lector.

### Agregado (2026-12-18, rama `feat/leer-ofertas`, sin probar en el Claude real)
- **Leer un aviso con solo el link, abriendo la página de verdad.** El artefacto no puede abrir direcciones (la política de contenido bloquea `fetch` a otros sitios y la búsqueda web de `sample` no abre una URL dada). Ahora «Link del aviso» intenta primero con un conector de la persona en claude.ai que sí abre páginas: TinyFish (`fetch_content`, gratis) o Firecrawl (`firecrawl_scrape`), por la capacidad `mcp`. Si la página trae el bloque schema.org `JobPosting` (JSON-LD), el aviso se arma de ahí sin llamar a Claude; si no, Claude separa el aviso del texto de la página y la respuesta se rechaza si menos del 85% de sus palabras están en ese texto. Un muro de inicio de sesión (LinkedIn `authwall`) o una verificación anti-robots se informan como tales. Sin conector, sigue la búsqueda web de antes. Los argumentos del conector salen de su propio esquema (`describeTool`); antes del primer permiso se usa la entrada que documenta cada servicio. Ver `src/core/offer/pageRead.ts` y `mcpFetcher.ts`.
- **Marcador «Copiar a CVFlow» mejorado:** lee primero el JSON-LD `JobPosting` del portal (texto completo y exacto), conoce las cajas de Indeed (`#jobDescriptionText`, título y empresa) además de las de LinkedIn, arma el link limpio de Indeed (`viewjob?jk=`) y convierte el HTML con `DOMParser`, que no ejecuta nada. Las pruebas ejecutan el marcador contra una página de mentira.

### Agregado (2026-12-18, en `dev`)
- **Estilos de escritura.** Ocho estilos con ejemplo (Claro y profesional, Técnico y puntual, Personal y cercano, Enérgico y orientado a resultados, Ejecutivo, Académico y formal, Historia de cambio de carrera, Mínimo y directo) y estilos propios. Se elige uno predeterminado por texto en Ajustes («Sobre mí», carta, correo, mensajes de LinkedIn, respuestas del banco), un perfil puede preferir otro y al generar se puede cambiar solo esa vez, con una indicación extra opcional. El bloque de estilo va siempre después de las reglas contra inventar y ATS y dice que no puede contradecirlas; el control local revisa el resultado igual (pruebas sobre el texto final del prompt). Viajan en el respaldo; un respaldo viejo sigue cargando.
- «Proponer «Sobre mí» con IA» en cada perfil: llega como cambio a revisar (antes y después, editable, bloqueado si trae algo que la experiencia no respalda) y no reemplaza el resumen propio hasta aceptarlo.
- «Redactar con IA» en el banco de respuestas: versión corta y larga a revisar antes de guardar. Si la experiencia no dice lo que la pregunta pide (salario, disponibilidad), vuelve vacía en vez de suponerlo.
- **CV en inglés de verdad.** Antes, un perfil en inglés traducía títulos, fechas y niveles, pero el contenido seguía en español. Ahora la Base guarda una traducción por texto (titular, resumen, puestos, logros, proyectos, estudios, habilidades, idiomas, intereses), y el CV en inglés la usa. «Versión en inglés» crea la copia del perfil; «Traducciones» propone con IA lo que falta, con glosario fijo para títulos argentinos (Tecnicatura → Associate Degree, Licenciatura → Bachelor's…) y niveles de idioma. Cada traducción se revisa antes de guardarse: una que agrega una cifra o una tecnología que el original no tiene no se puede aceptar. Empresas, instituciones y tecnologías no se traducen.
- **Buscar ofertas en más fuentes.** Cuatro grupos, cada uno una búsqueda aparte en paralelo: LinkedIn Empleos; Bumeran, ZonaJobs y Computrabajo; Indeed, Glassdoor y GetOnBrd; y la web general (páginas de empleo de empresas, Lever, Greenhouse…). Se elige dónde buscar; si un grupo falla, los demás llegan y se avisa cuál no respondió. Un mismo aviso en dos portales sale una vez, con «También en…». Enlaces para abrir la misma búsqueda en Google, DuckDuckGo, LinkedIn e Indeed desde el navegador, porque la app no puede consultarlos.

### Corregido (2026-12-18, en `dev`)
- El aviso con «Deshacer» de la importación se perdía al cambiar de pestaña; ahora queda hasta deshacer, cerrarlo o borrar ese punto, también al recargar.
- Buscar descartaba el id que algunos portales ponen en la dirección (Indeed `jk`, LinkedIn `currentJobId`): todos los avisos de Indeed contaban como la misma página.

### Agregado (importar sin perder nada, en `dev`)
- Puntos de restauración: antes de importar un CV, cargar o quitar la demo o quitar una foto, se guarda una copia de la Base y los perfiles (los últimos 8). En Ajustes se puede volver a cualquiera; volver también guarda lo que se deja. Viajan en el respaldo y en la copia de la cuenta.
- Banco de fotos con recorte (arrastrar y acercar): varias fotos con nombre, una predeterminada y una elegible por perfil desde el paso de exportar. Agregar una foto, o traer la de un CV, ya no reemplaza la actual.
- Plan de importación: cada entrada del CV se marca nueva, ya guardada o parecida a una guardada; por defecto se agrega lo nuevo, se omite lo igual y se completa lo parecido (suma logros y tecnologías que faltaban, sin pisar nada). La IA, con solo títulos, ayuda a decidir las dudosas. El destino puede ser el perfil general, un solo perfil o un perfil nuevo.

### Agregado (versión artefacto)
- Pantalla de saludo cada vez que se abre CVFlow: 4 s, con botón «Saltar ✕» (también se cierra con toque, Enter o Escape). Con "reducir movimiento" dura lo mismo, sin animación.
- Foto para el CV: se sube en Mi perfil o se toma del CV importado (PDF o .docx, leída en el dispositivo). Se guarda como JPEG de 320 px, va solo dentro del PDF y el DOCX, nunca a la IA (prueba sobre el texto final de los prompts). Cada perfil elige si la usa, desde el paso de exportar.
- CV más prolijo para quien lo lee: color de acento en titular y títulos, línea bajo cada sección, enlaces cortos y que se pueden tocar, etiqueta del grupo de habilidades en negrita, foto a la derecha del nombre. Un título de sección o de puesto ya no queda solo al pie de una página. Sigue siendo una columna con texto real.
- Cuatro pestañas con subpestañas (Mi perfil, Adaptar, Historial, Ajustes) y flecha de volver.
- Historial > Postulaciones: estados, próximo paso con fecha, "Para hacer" y revisión de seguimiento con IA (solo envía puesto, empresa, estado, fechas y próximo paso). Cada postulación guarda una copia del CV usado ("Ver CV usado", PDF), que sobrevive aunque borres la versión.
- Adaptar desde texto, link (búsqueda web, solo si la fuente coincide), capturas (hasta 4) o LinkedIn con marcador; lista de lo que el aviso pide; aviso vencido marcado.
- Buscar: oculta avisos cerrados, sin fecha o de más de 30 días y dice cuántos; filtros guardados.
- Importar CV: normaliza claves y fechas; opción de quitar los datos de ejemplo.
- Copia completa en tu cuenta de Claude (partes de 80.000 caracteres) con respaldo previo; "Tus datos": guardar ahora, volver atrás, borrar todo.

### Agregado
- Versión como artefacto de Claude, sin API key (`npm run build:artifact`, ver `docs/CLAUDE_EN_ARTIFACT.md`): Haiku como motor y Sonnet en momentos declarados.
- Búsqueda inversa de ofertas: Claude busca en la web avisos que encajan con tus CV, sin enviar nombre, contacto, empresas ni estudios, y se adapta el CV más parecido. Solo se muestran avisos con enlace devuelto por la búsqueda.
- Confirmaciones dentro de la página en vez de `confirm()`, que el sandbox ignora.
- Los archivos exportados salen por un único punto, para poder guardar desde un marco que no permite descargas.
- Almacenamiento en memoria si el navegador rechaza IndexedDB, y copia opcional en `window.storage`.
- El aviso y lo escrito por la persona llegan a la IA marcados como datos, no instrucciones (con prueba).
- Grupos de habilidades con nombre propio; el CV los muestra un renglón por grupo.
- Idiomas: nivel MCER (A1 a C2) y certificado.
- Estudios: recibido, en curso o sin terminar.
- Sección "Práctica y comunidad". Los perfiles existentes la muestran sin tocarlos.
- Sinónimos por habilidad, para el encaje futuro. No salen en el CV, no viajan a la IA ni respaldan texto.
- El importador llena grupos, MCER, certificado, estado y práctica. Lo que el CV no dice se descarta.
- La revisión previa a importar va agrupada por sección.
- Aviso cuando el texto pegado parece mezclado por columnas.
- Banco de respuestas para los formularios: corta y larga, variante por Perfil y botón de copiar. Va en el respaldo y no se envía a la IA.
- Paquete de postulación: pedido de referido, mensaje a quien recluta y "¿por qué esta empresa?"; la carta pasa a opcional. Las respuestas del banco que el aviso menciona salen primero.
- "Ya la envié" anota la postulación y el contacto en el historial.
- El encaje lee los requisitos con las palabras del aviso y muestra los que no puede evaluar.
- Triage del aviso sin IA: tus límites, señales de aviso poco serio y encaje con sinónimos, separando lo que tienes de lo que no. Avisos guardados para decidir después.
- Compartir un aviso desde Android abre CVflow con el texto cargado.
- Importar el CV directamente desde PDF, leído en el dispositivo (`pdfjs-dist`, cargado solo al usarlo).
- Medidor de completitud de la experiencia, con lo próximo a completar.
- Las respuestas a las preguntas de la IA se pueden guardar en el banco; aparecen escritas cuando las repite.
- Reimportar completa los datos nuevos de entradas que ya estaban, sin pisar lo escrito.

### Cambiado
- Los enlaces del CV llevan su etiqueta delante.

## [1.4.0] — importar tu CV y animaciones

### Agregado
- **Importar CV** desde .docx, .txt o texto pegado. Nombre, correo, teléfono y enlaces se separan en el dispositivo antes de enviar nada; lo que la IA devuelve se contrasta con el original y el usuario marca qué entra. Nunca pisa ni duplica datos existentes. Crea un perfil "General" si no hay ninguno.
- Animaciones suaves de entrada y de interacción, desactivadas con "reducir movimiento".

## [1.3.0] — el firewall anti-invención no cumplía, e interfaz corporativa

### Corregido
- **El validador dejaba pasar tecnologías y cifras inventadas** (Kubernetes, Docker, Python, "90%"): eximía toda palabra con mayúscula inicial, no miraba números, aceptaba coincidencias parciales ("Java" autorizaba "JavaScript") y daba por bueno el `before` escrito por la propia IA. La evidencia sale ahora solo de la base y de lo que el usuario escribió (`core/tailor/evidence.ts`). Es una heurística: no garantiza detectar toda exageración.
- Las inflaciones de rol ("lideré", "experto") se marcan y "Aceptar todos" no las incluye.
- Las palabras clave de la oferta ya no se escriben en los metadatos del PDF/DOCX si la base no las respalda.
- Carta, correo y LinkedIn avisan de términos que no están en la base.
- Una respuesta a las preguntas de la IA ya cuenta como evidencia.
- Campos de listas (enlaces, intereses, prioridades, palabras prohibidas) borraban el separador al teclear.
- Eliminar experiencia pide confirmación.

### Cambiado
- Tema claro corporativo, iconos SVG, "Base" pasa a llamarse "Experiencia" y el inicio vacío muestra los tres pasos.

## [1.2.8] — "Probar conexión" no podía pasar nunca

El botón de prueba pedía `maxOutputTokens: 10`. En cualquier modelo actual, que razona antes de responder y cobra ese razonamiento contra el mismo presupuesto que el texto visible, esos 10 tokens se agotan pensando: la prueba reportaba fallo para un modelo que funcionaba perfectamente. El `maxOutputTokens` por defecto subido en 1.2.6 no lo salvaba, porque el llamador lo pisaba explícitamente.

Esto además reencuadra el diagnóstico de 1.2.6: el `MAX_TOKENS` original venía probablemente de este botón, no del análisis de una oferta. Subir el default de 8192 a 65536 sigue siendo correcto (los modelos con razonamiento necesitan margen), pero no era la causa de lo que se estaba reportando.

### Corregido
- **"Probar conexión" ya no impone tope de tokens.** No encarece nada: se factura por tokens realmente producidos, y la respuesta es una palabra.
- **El mensaje de `MAX_TOKENS` ya no culpa al largo de la oferta.** La misma ruta se dispara en la prueba de conexión, donde no hay ninguna oferta: mandaba al usuario a recortar algo que nunca fue el problema. Ahora nombra la causa real (el modelo gastó su presupuesto razonando) y ofrece la acción que sí corresponde: elegir un modelo que razone menos.

### Cambiado
- La forma de la petición de prueba se movió del componente de Ajustes a `src/core/ai/providers/`, con tests. Codifica conocimiento del proveedor —"no limitar los tokens"—, así que no pertenecía a la capa de presentación; suelta en el componente, nada impedía que alguien volviera a poner un tope.

### Añadido
- **La versión se muestra en Ajustes.** Sin esto no había forma de saber, desde el dispositivo, qué build estaba corriendo realmente — y un service worker puede servir uno viejo en silencio, lo que ya costó una vuelta entera persiguiendo un bug que estaba corregido y desplegado.

## [1.2.7] — las correcciones no llegaban al dispositivo

Un bug ya corregido y desplegado seguía reproduciéndose en el teléfono. No era el fix: era la entrega. El mensaje de error que veía el usuario era literalmente el texto de la versión anterior, lo que probó que el código nuevo nunca llegó a ejecutarse.

Causa: `registerType: "autoUpdate"` sugiere que la app se actualiza sola, pero el script que inyectaba el plugin solo *registraba* el service worker. Al desplegarse una versión nueva, esta se instalaba y tomaba control — mientras la pestaña abierta seguía ejecutando el JavaScript que ya había cargado. La corrección recién aparecía en la *segunda* recarga, y nada avisaba de hacerla. En una PWA instalada, que puede quedar abierta días sin una sola navegación, podía no llegar nunca.

### Corregido
- **La app ahora se recarga sola cuando una versión nueva toma control** (`registerSW({ immediate: true })` desde `virtual:pwa-register`, en `src/main.tsx`). Es la ruta de auto-actualización real del plugin, que escucha `activated` y recarga cuando el worker es una actualización.
- **Chequeo periódico de versión cada hora** para la PWA instalada, que de otro modo no se enteraría de una versión nueva sin navegar.

> Nota: este arreglo no puede auto-instalarse en dispositivos que ya tienen la versión anterior — el service worker viejo no sabe recargarse. Hace falta una limpieza manual una única vez (cerrar la app y borrar los datos del sitio, o reinstalar la PWA). A partir de ahí, las actualizaciones son automáticas.

## [1.2.6] — respuesta vacía por agotar tokens "pensando"

Encontrado probando `gemini-3.6-flash` recién elegido a mano tras el fix anterior: "Gemini no devolvió contenido (motivo: MAX_TOKENS)". No es un problema del modelo elegido — es un comportamiento nuevo de toda la familia Flash/Pro actual (2.5 en adelante), que "piensa" antes de responder y factura ese razonamiento contra el mismo `maxOutputTokens` que el texto visible. El límite anterior (8192, el default desnudo de la API) le alcanzaba al razonamiento y no le dejaba nada al JSON de salida.

### Corregido
- **`maxOutputTokens` por defecto subido de 8192 a 65536** (el techo que aceptan estos modelos), en `src/core/ai/providers/gemini.ts`. Sin costo cuando la respuesta es corta — se factura por tokens realmente producidos —, y elimina el modo de falla cuando no lo es.
- **Mensaje específico cuando de todas formas se agota** (una oferta laboral pegada excepcionalmente larga podría repetirlo incluso con el nuevo límite): en vez del genérico "Gemini no devolvió contenido (motivo: MAX_TOKENS)", ahora explica la causa real y qué hacer — recortar la oferta a lo esencial.
- La extracción de texto de la respuesta se aisló en `extractResponseText()`, función pura, siguiendo el mismo patrón que `mapGeminiError` — así quedó cubierta por tests sin necesitar mockear `fetch`.

## [1.2.5] — el modelo por defecto elegía siempre el más viejo

Encontrado en el primer uso real con una API key: CVFlow preseleccionó `gemini-2.5-flash`, que Google ya no habilita para claves nuevas. La taxonomía de errores hizo bien su trabajo (lo reportó como `model-unavailable`, con el mensaje de Google y la indicación de elegir otro), pero la preselección no debería haber llegado ahí.

### Corregido
- **El default se quedaba con el Flash más antiguo disponible.** Model Discovery devuelve la lista ordenada alfabéticamente por etiqueta, así que tomar la primera coincidencia de `/flash/` elegía "Gemini 2.5 Flash" incluso teniendo "Gemini 3.6 Flash" a la vista. El default envejecía solo con cada versión que publicaba Google, hasta caer en un modelo retirado. Ahora `pickDefaultModel()` compara: Flash completo antes que Pro o Lite, estable antes que preview (los preview traen límites de uso más ajustados, justo lo que rompe el objetivo de cinco minutos), y versión más alta gana — comparada como número, para que la 10 no quede por detrás de la 9 como pasa al comparar texto. Sigue sin haber ningún nombre de modelo fijado en el código.
- La regla vivía en `src/ui/pages/Settings.tsx`, dentro del componente. Se movió a `src/core/ai/providers/`, que es donde la arquitectura pide que esté la lógica de negocio, y por eso ahora tiene tests.

## [1.2.4] — verificación completa y dos fugas encontradas leyendo lo que de verdad se envía

Primera verificación de punta a punta: `npm test`, `npm run build` y la app corriendo en el navegador (modo demo → CV resuelto → PDF exportado). El build de 1.2.3 quedó confirmado. La revisión posterior encontró dos defectos reales en las dos garantías centrales del producto — ninguno lo detectaba la suite existente, porque los tests miraban las funciones aisladas y no el resultado que efectivamente sale del sistema.

### Corregido
- **Una entrada en blanco en la base desactivaba por completo el firewall anti-invención.** `baseVocabulary()` comprobaba si el texto era vacío *antes* de recortar espacios, así que una habilidad llamada `"   "` (trivial de crear sin querer en el editor) entraba al vocabulario como `""`. Como la cadena vacía es subcadena de cualquier token, `t.includes(v)` daba verdadero para todo y **cualquier** tecnología inventada pasaba la validación. Test que lo reproduce: una base con una habilidad en blanco dejaba pasar "Kubernetes" y "AWS". Se recorta antes de comprobar, y las coincidencias parciales ahora exigen términos de 3+ caracteres, para que una habilidad de dos letras como "Go" no valide "Google", "Django" ni "MongoDB".
- **El nombre completo, el email y el teléfono viajaban a la IA en los pasos 2 y 3.** `redactBase()` los excluye con cuidado, pero `buildProposalPrompt` y `buildCompanionPrompt` serializaban el `ResumeSnapshot` entero — y un snapshot lleva el bloque de identidad (`fullName`, `contactLine` con email · teléfono · ubicación, y `links`) porque los exportadores lo necesitan para renderizar el CV. El test existente solo comprobaba `redactBase()` aislada, nunca el texto final del prompt. Se añadió `redactSnapshot()` y se usa en ambos prompts. Nada aguas abajo necesitaba esos campos: las propuestas referencian ítems por id, y los documentos de postulación ya se escribían contra los marcadores `[Nombre]`/`[Empresa]` que se sustituyen localmente al recibir la respuesta.
- **Comparador de ordenamiento inconsistente** en la experiencia laboral: `(b.startDate > a.startDate ? 1 : -1)` nunca devolvía 0, así que ante dos empleos iniciados el mismo mes afirmaba a la vez que *a* va antes que *b* y que *b* va antes que *a*. El orden resultante quedaba a criterio del algoritmo de `sort`. Ahora usa `localeCompare`, que devuelve 0 y preserva el orden de la base.

### Añadido
- Tests de privacidad sobre el **texto real de los tres prompts** (no sobre las funciones de redacción aisladas), que fallan si el nombre, el email o el teléfono aparecen en lo que se envía.
- `apple-touch-icon` y metadatos de app web en `index.html`: sin ellos, "Agregar a inicio" en iOS no usa el icono del manifiesto.
- `.claude/launch.json` para levantar el servidor de desarrollo desde el entorno de Claude Code.

## [1.2.3] — el fix anterior no alcanzaba: configuración separada en vez de referencia de tipos

La corrección 1.2.2 (`/// <reference types="vitest/config" />`) no eliminó el error, solo lo redujo a "el campo `test` no existe en `UserConfigExport`". Motivo: esa forma de referencia es válida desde Vitest 3; la versión instalada (`vitest ^2.1.8`) documenta `types="vitest"` para ese mismo propósito. La forma correcta depende de qué versión mayor de Vitest termine resolviendo npm, lo cual no es algo que este proyecto controle ni deba tener que adivinar.

### Cambiado
- **`vite.config.ts` y `vitest.config.ts` separados.** La configuración de build/dev y la de pruebas ya no comparten un único `defineConfig`. `vite.config.ts` solo necesita los tipos de `"vite"` — nunca puede romperse por una versión de Vitest ni por una copia anidada de `vite` dentro de `node_modules/vitest/`. `vitest.config.ts` importa `defineConfig` de `"vitest/config"` sin ningún plugin de Vite, así que tampoco hereda el conflicto de tipos. Vitest descubre `vitest.config.ts` automáticamente; no hizo falta tocar el script `test` de `package.json`.

## [1.2.2] — build roto por un problema conocido de tipos entre Vite y Vitest

`npm run build` falló con un muro de errores `TS2769: No overload matches this call` sobre `vite.config.ts`. Causa: en el Sprint 1 se importó `defineConfig` desde `"vitest/config"` en vez de `"vite"`, para tipar el bloque `test`. En una instalación real, npm puede resolver una copia de `vite` anidada dentro de `node_modules/vitest/` distinta de la del nivel superior; TypeScript entonces trata tipos estructuralmente idénticos (`Plugin<any>`) como incompatibles porque provienen de dos rutas de módulo distintas. Es un problema conocido y documentado por el propio equipo de Vitest, no un error de configuración de esta instalación.

### Corregido
- `vite.config.ts` vuelve a importar `defineConfig` desde `"vite"`, con una referencia de tipos (`/// <reference types="vitest/config" />`) que añade el campo `test` a `UserConfig` por fusión de declaraciones — el mecanismo que la documentación de Vitest recomienda exactamente para este caso, en vez de importar `defineConfig` desde `"vitest/config"`.

## [1.2.1] — primer bug encontrado en ejecución real

La primera corrida real de `npm test` (69 tests) encontró un defecto genuino que ninguna revisión por lectura había detectado.

### Corregido
- **Diff a nivel de palabra marcaba palabras sin cambios como modificadas.** El tokenizador pegaba cada palabra con su espacio siguiente, así que una palabra que solo cambiaba de posición en la frase (de ser la última, sin espacio detrás, a quedar en medio, con espacio detrás) se convertía en un token literalmente distinto y se mostraba como quitada y vuelta a agregar. Ejemplo real: al aceptar una propuesta que añadía texto después de "Postman", la palabra "Postman" en sí aparecía tachada aunque no había cambiado. Se separaron palabras y espacios en tokens independientes; ahora una palabra solo se marca como cambiada si realmente cambió.

## [1.2.0] — Sprint 2: flujo crítico

### Añadido
- **Puntaje de compatibilidad.** Apenas termina el análisis, y antes de revisar ninguna propuesta, se muestra qué proporción de los requisitos detectados respalda la base. Se calcula localmente desde el análisis ya recibido: sin llamada extra, sin gastar cuota. Permite abandonar temprano una oferta con encaje bajo en vez de descubrirlo tras diez minutos de edición.
- **Pre-aceptación de cambios sin riesgo.** Los reordenamientos (habilidades y secciones) llegan ya aceptados: no alteran ningún dato, solo la disposición. Siguen visibles, marcados y revertibles con un toque. La clasificación es determinista por *tipo* de cambio, nunca por una "confianza" que el modelo reporte sobre sí mismo — un modelo puede estar muy seguro de una alucinación. Se puede desactivar en Ajustes.
- **Diff a nivel de palabra** en las tarjetas de propuesta: solo se resalta lo que cambió, en vez de mostrar el texto viejo y el nuevo completos y obligar a releer la misma frase dos veces.
- **Fechas legibles y localizadas.** El CV exportado ya no muestra el formato interno (`2023-10`), sino "Oct 2023" / "Oct 2023" según el idioma del perfil, con "Actualidad"/"Present" para puestos vigentes y sin duplicar periodos de un solo año.
- **Estimador de longitud en vivo** durante la edición, contra el límite de páginas del perfil. Un CV que desborda se ve mientras se edita, no al abrir el PDF.
- **Titular propio por perfil (`headlineOverride`).** La misma persona se presenta distinto según el puesto objetivo, y el titular es la primera línea que lee un reclutador. Sin esto, cambiar de perfil dejaba un título obsoleto justo en el dato que más debe coincidir con la oferta.
- **Fixture realista de pruebas**: una base con dos perfiles derivados (QA en español, ciberseguridad en inglés) modelada sobre un par de CVs reales de la misma persona — exactamente la tesis del producto. Datos de contacto anonimizados: el repositorio es público.

### Cambiado
- **Formularios declarativos por esquema de campos.** Seis formularios casi idénticos (habilidades, proyectos, educación, cursos, certificaciones, idiomas) se reemplazaron por un `EntityForm` genérico más una declaración de campos por colección. Agregar una colección pasa a ser una entrada de datos, no un componente nuevo; y todas las etiquetas quedan en un solo archivo, que es donde las necesitaría una traducción de la interfaz.
- Constantes del estimador derivadas de la geometría real del exportador (A4, márgenes de 44pt, interlineado de 9,5pt) en vez de estimadas a ojo. La calibración inicial daba dos páginas para un CV real de una sola página.

### Corregido
- El fixture de pruebas declaraba `salary.amount` como número cuando el esquema lo define como texto: habría fallado al validarse en tiempo de ejecución. Se añadió un test que valida el fixture contra el esquema para que cualquier deriva futura falle de forma explícita.

## [1.1.1] — QA del Sprint 1

Revisión crítica del Sprint 1 antes de continuar. Seis defectos encontrados y corregidos; ninguno era detectable por el verificador de tipos.

### Corregido
- **Un timeout real quedaba silenciado.** La detección de "petición cancelada" se apoyaba en `signal.aborted`, pero el deadline de 60 s aborta esa misma señal: un timeout genuino se trataba como cancelación del usuario y no mostraba ningún mensaje, dejando la pantalla aparentemente congelada. Ahora la intención del usuario se registra con una bandera explícita.
- **Selector que rompía React 18.** `s.session.analysis?.questions ?? []` construía un array nuevo en cada llamada; `useSyncExternalStore` exige una referencia estable y esto podía derivar en un bucle de renders. El selector ahora devuelve el objeto almacenado y la derivación ocurre fuera.
- **Carrera en el autosave de sesión.** Al descartar una sesión no se cancelaba la escritura pendiente, de modo que un guardado en cola podía ejecutarse *después* del borrado y resucitar la sesión que el usuario acababa de descartar.
- **Aislamiento de re-render inefectivo.** `InputStep` seguía suscrito al texto completo de la oferta, así que se re-renderizaba con cada tecla y anulaba el propósito de haber aislado el campo. Ahora se suscribe solo a si el campo está vacío. Lo mismo en los campos opcionales, que dependían de la identidad del objeto `job`.
- **Nombre de archivo obsoleto.** Si el usuario completaba la empresa en la pantalla de revisión final —que existe justamente para eso— el nombre sugerido no se actualizaba. Ahora sigue a la empresa hasta que el usuario escribe uno propio.
- **Test de estado ubicado en `core/`**, violando la regla de capas que el resto del proyecto respeta. Movido a `src/state/__tests__`.

### Cambiado
- Configuración de Vitest explícita (`environment`, `include`) en vez de depender de valores por defecto implícitos.
- La sección de documentos de postulación se extrajo a su propio componente: tiene estado y ciclo de vida propios, y mantenerla en línea complicaba la lectura del paso de exportación sin beneficio.
- Test nuevo de round-trip de la sesión persistida: guarda contra la pérdida silenciosa de datos al recargar, que es el riesgo real de persistir estado.

## [1.1.0] — Sprint 1: cimientos de fiabilidad

### Añadido
- **Modo manual sin IA.** Un botón “Continuar sin IA” genera y exporta el CV resuelto solo con la base y las reglas del perfil. La aplicación ahora es útil aunque el usuario nunca configure una API key o el proveedor esté caído.
- **Sesión de adaptación persistida.** La oferta pegada, el análisis y las propuestas ya revisadas se guardan de forma incremental en IndexedDB y se recuperan al volver a abrir la app. Cerrar la pestaña o quedarse sin batería ya no cuesta el trabajo en curso.
- **Salida estructurada nativa (constrained decoding).** Se envía a Gemini un `responseSchema` por tipo de respuesta, de modo que el modelo está obligado a producir JSON conforme en vez de que se le pida amablemente. `extractJson` pasa a ser red de seguridad, no camino principal.
- **Cancelación de solicitudes en curso.** El análisis y la generación de documentos pueden abortarse al instante, sin esperar el timeout de 60 s.
- **`ErrorBoundary` por página.** Un fallo de render deja de producir pantalla en blanco: el resto de la app sigue usable y el detalle del error puede copiarse para un reporte.
- **Capacidades declaradas por proveedor** (`meta.capabilities`), para que el pipeline se adapte sin ramificaciones específicas de un proveedor fuera de su adaptador.
- El perfil usado por última vez se recuerda y queda preseleccionado.
- Tests nuevos: paridad entre los esquemas de respuesta y los esquemas Zod del dominio, validación de la sesión persistida, y modo manual.

### Cambiado
- **Estado con Immer.** Las actualizaciones anidadas del store dejan de escribirse como cadenas de `spread` manual, una fuente clásica de errores silenciosos cuando se olvida un nivel.
- **Selectores finos en toda la interfaz.** Ningún componente se suscribe al store completo: escribir en el texto de la oferta ya no re-renderiza páginas enteras.
- La sesión persistida se valida con Zod al leerse; una sesión corrupta o de un build anterior se descarta en vez de romper el arranque.

## [1.0.0-rc.1] — 2026-07-19

### Corregido
- **Integración con Gemini rediseñada por completo.** Un modelo retirado por Google (p. ej. el error "This model is no longer available to new users") se mostraba engañosamente como "Límite del plan gratuito alcanzado". Ahora los errores se clasifican leyendo el estado HTTP **y** el mensaje real del cuerpo (taxonomía: `config`, `auth`, `forbidden`, `model-unavailable`, `rate-limit`, `bad-request`, `server`, `timeout`, `network`, `empty`, `format`), con mensajes accionables y nunca engañosos.
- El tipo de propuesta `include-item` era un no-op: ahora inserta el contenido real de la base mediante un catálogo local (`buildItemCatalog`), nunca texto generado por la IA.
- El reintento automático ante JSON malformado ya no se dispara para errores de transporte o credenciales (antes duplicaba llamadas fallidas como un 401).
- Importar un respaldo ya no reemplaza los datos sin confirmación previa.
- "Borrar todos los datos" ahora borra realmente todo, incluida la API key (antes la conservaba).
- Estado obsoleto (stale closures) en Ajustes al guardar resultados de descubrimiento; el descubrimiento ya no se dispara por cada tecla de la API key (ahora: al salir del campo o manualmente).

### Añadido
- **Model Discovery.** No existe ningún nombre de modelo fijado en el código. Al configurar la API key, la app consulta la API de Google, lista solo modelos compatibles con `generateContent`, autoselecciona un favorito razonable y lo recuerda. Si el modelo desaparece en el futuro, se detecta (`model-unavailable`), se olvida el favorito, se invalida la caché y se guía al usuario a elegir otro: la app nunca se rompe porque Google renombró un modelo.
- Timeout de 60 s en todas las llamadas al proveedor, con mensaje diferenciado de los fallos de red.
- **Pantalla de revisión final antes de exportar**: perfil, idioma, empresa y nombre de archivo editables, selección de documentos a generar (correo / carta / LinkedIn) y exportación en un solo lugar. La versión se guarda automáticamente en el historial al exportar (un clic menos, nada que olvidar).
- Botón directo "Abrir Ajustes" cuando falta API key o modelo.
- Tests de la taxonomía de errores de Gemini, del parseo de Model Discovery y de `extractJson` (26 tests en total).
- `CHANGELOG.md` (este archivo).

### Cambiado
- `AIProvider` ahora expone `listModels()`; `Settings` almacena `favoriteModels` y `discoveredModels` por proveedor (migración transparente: los respaldos antiguos siguen importando; solo hay que volver a elegir modelo).
- "Aceptar/Rechazar todos" actualiza las propuestas en una sola operación de estado.
- Accesibilidad: `role="dialog"` en modales, `aria-label` en botones de icono, `role="status"` en mensajes de resultado.

## [0.1.0] — versión inicial
- Base Profesional, perfiles como configuraciones, pipeline de adaptación con changelog revisable, validador anti-invención, exportación PDF/DOCX/MD/TXT, documentos de postulación, historial con diff, PWA offline, modo demo y respaldos JSON.
