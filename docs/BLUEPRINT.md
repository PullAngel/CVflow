# CVFlow — Blueprint: Arquitectura y Producto Ideal

**Versión del documento:** 1.0 · **Naturaleza:** documento de diseño objetivo (target), no descripción de lo existente.

---

## 0. Propósito de este documento

`docs/SPECIFICATION.md` describe **lo que el sistema actual hace**, como contrato verificable. Este documento describe **lo que el sistema debería ser** si se diseñara hoy, desde cero, con el mejor criterio técnico y de producto disponible, sin la restricción de "esto ya está construido así". Incluye deliberadamente funcionalidad no implementada todavía.

Este documento se usará después como línea base de una auditoría: cada sección numerada está pensada para responder, módulo por módulo, "¿el proyecto actual cumple esto, lo cumple parcialmente, o no lo tiene?" (la rúbrica de la §9 formaliza esa comparación). Por eso cada recomendación es concreta y verificable — no aspiracional en abstracto.

**Regla de lectura:** cuando una recomendación se aparta de lo obvio o de una alternativa más simple, se explica el porqué. Este documento no es una lista de deseos; cada elección tiene una razón técnica o de producto explícita, incluyendo los casos donde se descarta deliberadamente una opción "de moda" (ej. streaming de tokens) por no ser la mejor opción para este problema concreto.

---

## 1. Visión de producto ideal

CVFlow ideal no se siente como "una herramienta que hay que operar". Se siente como un asistente que ya sabe quién es el usuario profesionalmente y que hace el trabajo pesado sin pedir permiso para cada micro-decisión trivial, reservando la atención del usuario para las decisiones que sí importan (qué dice exactamente su experiencia, qué tono usar frente a esta empresa).

Tres señales de que el producto ideal está logrado:

1. **La primera vez** que alguien abre la app, en menos de dos minutos tiene una Base Profesional razonable — no vacía, no una plantilla, sino la suya, extraída de un CV que ya tenía.
2. **La décima vez** que alguien lo usa, el camino de "vi una oferta" a "generé mi CV" no tiene ninguna decisión que ya haya tomado antes y que el sistema pudiera haber recordado (perfil, tono, formato de archivo).
3. **En cualquier momento**, el usuario puede explicar con confianza por qué su CV dice lo que dice — porque cada palabra que no escribió él mismo fue una propuesta que vio, entendió y aceptó explícitamente.

---

## 2. Principios de diseño ideales

Estos principios extienden — no reemplazan — los ya vigentes en `SPECIFICATION.md` §3 (local-first, gratuito, base como fuente de verdad, la IA nunca inventa, la IA propone y el usuario decide, contexto mínimo, no romperse por decisiones externas, compatibilidad ATS, mantenibilidad a diez años).

| # | Principio nuevo | Justificación |
|---|---|---|
| P10 | **Nunca perder el trabajo del usuario** | Ningún fallo de red, cierre accidental de pestaña o error de la IA debe costarle al usuario más de la última acción explícita que tomó. El estado en progreso se persiste, no solo el estado final. |
| P11 | **Valor sin IA configurada** | La aplicación debe ser útil — generar un CV bien formado a partir de un perfil — incluso si el usuario nunca configura una clave de IA. La IA es un acelerador, no una dependencia dura del producto. |
| P12 | **Toda automatización es visible y reversible antes de exportar** | Se permite pre-aceptar cambios de bajo riesgo para reducir clics (ver §5.4), pero nunca se permite que un cambio llegue al archivo exportado sin haber sido, en algún momento, visible y revocable por el usuario. |
| P13 | **Feedback cuantificado, no solo cualitativo** | Donde sea posible calcular una señal objetiva (compatibilidad con la oferta, longitud estimada, completitud de la base), se muestra un número o indicador, no solo texto descriptivo. Los números generan confianza y permiten decidir más rápido. |
| P14 | **Cada dependencia nueva se justifica contra su costo** | Ninguna librería se incorpora sin comparar explícitamente su aporte contra el costo en tamaño de bundle, superficie de mantenimiento y riesgo de abandono del proyecto upstream. |

---

## 3. Flujo de usuario ideal, de extremo a extremo

Esta sección narra el camino crítico completo tal como debería sentirse, incorporando cada mejora de las secciones técnicas posteriores. Es la sección más importante del documento: todo lo demás existe para sostener esto.

### 3.1 Primer uso — de cero a Base Profesional utilizable

El mayor costo de entrada de cualquier herramienta de este tipo es la carga inicial de datos. El producto ideal lo resuelve así:

1. **Importar un CV existente.** El usuario sube un PDF o DOCX que ya tiene. El sistema extrae el texto localmente (sin red) y, si hay IA configurada, le pide que estructure ese texto en los campos de la Base Profesional (experiencias, educación, habilidades, etc.).
2. **Pantalla de confirmación de extracción**, ítem por ítem, antes de guardar nada — la extracción es una transcripción asistida, no una generación, pero puede tener errores de interpretación (fechas mal parseadas, logros cortados), así que se trata con el mismo respeto que una propuesta de cambio: el usuario confirma, corrige o descarta cada bloque extraído antes de que entre a la base.
3. Si el usuario no tiene un CV previo o prefiere no importar, puede construir la base manualmente desde un formulario vacío — este camino nunca debe sentirse como una vía de segunda clase.

**Por qué importa:** hoy el costo de "llenar la base desde cero" es el principal obstáculo entre instalar la app y obtener valor. Resolverlo en el primer uso mueve la aguja más que cualquier optimización posterior del flujo de adaptación.

### 3.2 Pantalla de entrada enriquecida (no una pantalla en blanco)

Antes de pegar una oferta, la pantalla de inicio del flujo de adaptación debe mostrar, sin que el usuario lo pida:

- **Medidor de completitud de la Base Profesional** (% de campos recomendados llenos, ver §4.1) — motiva a fortalecer la base antes de necesitarla urgentemente.
- **El último perfil usado, preseleccionado** — la elección de perfil no debería empezar en blanco si el usuario ya tiene un patrón de uso.
- **Detección de texto en el portapapeles**: si al abrir la pantalla el portapapeles contiene un texto que parece una oferta laboral (heurística simple: longitud + densidad de palabras clave típicas de una publicación de empleo), ofrecer un botón de una sola acción "Pegar desde el portapapeles" en vez de forzar el gesto manual de pegar.
- **Punto de entrada desde fuera de la app**: en Android, la app debe registrarse como destino del sistema de compartir (Web Share Target API), de forma que el usuario, desde el navegador o la app de LinkedIn/Indeed, pueda compartir directamente el texto o la URL de una oferta hacia CVFlow, que abre ya en este paso con el contenido precargado. Esto elimina por completo el paso de "copiar, cambiar de app, pegar".

### 3.3 Selección de perfil asistida

Si el usuario tiene más de un perfil, en vez de forzar una elección manual, el sistema sugiere el perfil más afín al texto pegado mediante una comparación ligera entre las palabras clave de la oferta y las habilidades prioritarias de cada perfil (no requiere IA: es una coincidencia léxica local, instantánea, sin costo de red). La sugerencia se muestra preseleccionada pero siempre editable con un toque.

### 3.4 Análisis con progreso legible, no una espera opaca

Mientras la IA procesa, el usuario ve **etapas con significado** ("Leyendo la oferta…" → "Comparando con tu base…" → "Redactando propuestas…"), no un spinner genérico. Esto se implementa como una secuencia de llamadas encadenadas con estado propio (no como streaming de tokens crudo — ver §5.4 para la justificación técnica de por qué el streaming de tokens es la opción equivocada aquí).

Cada llamada en curso debe ser **cancelable** con una acción explícita, para que un usuario que pegó el texto equivocado no tenga que esperar un timeout completo.

### 3.5 Puntaje de compatibilidad, visible de inmediato

En cuanto el análisis termina, antes incluso de mostrar las propuestas de cambio, se muestra un **puntaje de compatibilidad** entre el perfil elegido y la oferta: un porcentaje calculado localmente (sin nueva llamada a IA) a partir de cuántos requisitos detectados están cubiertos por la base (`matched / (matched + missing)`). Es una señal de decisión temprana: si el encaje es bajo, el usuario puede decidir cambiar de perfil o de oferta antes de invertir tiempo revisando propuestas.

### 3.6 Revisión de cambios: menos clics para lo obvio, atención completa para lo que importa

Las propuestas se clasifican por riesgo de forma **determinística** según su tipo (nunca según una "confianza" autorreportada por la IA, que no es una señal confiable — ver §5.4):

- **Bajo riesgo** (reordenar habilidades, reordenar secciones): no cambian ningún hecho, solo la disposición. Llegan **pre-aceptadas**, visibles y con un toque para revertir, pero no exigen una decisión activa del usuario.
- **Riesgo normal** (reescribir texto, incluir/excluir un ítem): requieren decisión explícita, como hoy.

Esta categorización es una preferencia global configurable ("revisar absolutamente todo manualmente" para quien lo prefiera), nunca un comportamiento oculto — preserva P5 y P12 al mismo tiempo que reduce el número de decisiones triviales.

Cada propuesta de reescritura se muestra como **diferencia a nivel de palabra**, no de párrafo completo: solo lo que cambió se resalta, no todo el bloque de texto repetido dos veces. Esto reduce el tiempo de lectura por propuesta y hace más evidente qué se modificó realmente.

### 3.7 Modo manual — valor garantizado sin IA

En cualquier punto del paso de entrada, el usuario puede saltar directo del texto pegado (o incluso sin pegar nada, solo eligiendo un perfil) a la edición final, usando el CV ya resuelto por las reglas del perfil, sin pasar por análisis ni propuestas. Este camino no depende de tener una clave de IA configurada ni de que el proveedor esté disponible — es el piso de funcionalidad garantizado (P11).

### 3.8 Revisión final y exportación de una sola pantalla

Como ya está bien resuelto en el diseño actual (confirmación de perfil, idioma, empresa, nombre de archivo, documentos adicionales en una sola pantalla), este patrón se mantiene como ideal y se refuerza con:

- **Estimador de longitud** en tiempo real mientras se edita (¿el CV cabe en el máximo de páginas configurado en el perfil?), para no descubrir un CV de tres páginas recién al ver el PDF.
- Guardado automático de versión al exportar (ya validado como buen patrón).

### 3.9 Recuperación ante interrupciones

Si el usuario cierra la pestaña o pierde conexión a mitad del flujo, al volver a abrir la app debe encontrar su sesión en progreso — oferta pegada, perfil elegido, propuestas ya revisadas — exactamente donde la dejó, sin tener que empezar de nuevo (P10).

---

## 4. Modelo de datos ideal

Se mantiene el modelo Base → Perfil → Snapshot → Versión ya validado en `SPECIFICATION.md` §5 como correcto, con las siguientes extensiones:

### 4.1 Completitud de la Base Profesional (nuevo, derivado)

Un valor calculado — no almacenado — a partir de la base: proporción de campos recomendados presentes (al menos una experiencia con logros cuantificables, al menos tres habilidades, resumen profesional no vacío, al menos una fuente de educación o certificación). Se usa únicamente para el medidor de la §3.2; no es un campo que el usuario edite directamente.

### 4.2 Sesión de adaptación persistida (nuevo)

La sesión en curso del flujo de adaptación (oferta, perfil, paso actual, análisis, propuestas con su estado) deja de vivir solo en memoria de la interfaz y se persiste incrementalmente en el almacenamiento local, bajo una única entrada activa. Se descarta automáticamente al completar una exportación o al iniciarse una nueva sesión explícitamente. Esto es lo que hace posible P10.

### 4.3 Preparación de esquema para seguimiento de postulaciones (nuevo, sin UI todavía)

Aunque el seguimiento de postulaciones (kanban de estados) es explícitamente una funcionalidad de fase posterior, el modelo de datos ideal ya deja el terreno preparado: cada `Version` puede asociarse opcionalmente a un estado de postulación (`applied | interviewing | offered | rejected | none`) y una fecha. Definir este campo ahora, aunque no se construya la interfaz todavía, evita una migración de esquema disruptiva cuando se implemente.

### 4.4 Regla de identificadores

Ninguna referencia entre entidades debe basarse en posición dentro de un arreglo (índice). Todo vínculo es por `id` estable, generado una sola vez en la creación del ítem. Esto ya se cumple en el diseño actual y debe mantenerse como regla explícita ante cualquier extensión futura (es lo que permitiría, en el futuro, sincronización entre dispositivos sin reescribir el modelo).

---

## 5. Arquitectura técnica ideal

### 5.1 Capas

Se mantiene la regla `ui → state → core`, con `core/` puro y sin conocimiento de React, DOM o del store de estado, ya validada como correcta.

### 5.2 Gestión de estado

- **Selectores finos, nunca el store completo.** Cada componente debe suscribirse solo a los campos que efectivamente usa (`useApp(state => state.session.job.rawText)`), no al store entero. Suscribirse al objeto completo hace que una actualización de cualquier campo — por ejemplo, cada tecla escrita en el texto de la oferta — vuelva a renderizar todos los componentes que usan el store, sin importar si leen ese campo o no.
- **Actualizaciones inmutables con una librería de producción, no con `spread` manual anidado.** Las actualizaciones profundas hechas a mano (`{ ...a, b: { ...a.b, c: { ...a.b.c, d } } }`) son una fuente clásica de bugs sutiles por un nivel de anidamiento olvidado. El estado anidado (sesión de adaptación, snapshot en edición) debe actualizarse con una utilidad de producción para mutación inmutable, no a mano.
- El store sigue siendo una capa fina de coordinación: cero reglas de negocio nuevas deben aparecer ahí; si aparece una, se mueve a `core/`.

### 5.3 Persistencia local

- **Patrón repositorio** sobre la base de datos local: cada colección expone operaciones tipadas (`findById`, `listByProfile`, etc.) en vez de que el resto del código construya consultas directamente contra la base.
- **Migraciones versionadas y probadas**: cada incremento de la versión de esquema va acompañado de una función de migración explícita y de una prueba automatizada que parte de un respaldo con el esquema anterior y verifica el resultado tras migrar. Antes de aplicar una migración destructiva, se genera automáticamente una copia de seguridad interna previa.
- **Paginación/virtualización del historial** a partir de cierto volumen (ej. más de 50 versiones): la lista no debe cargarse completa en memoria ni renderizarse completa en el DOM de forma indiscriminada; se pagina la consulta y se virtualiza la lista larga.

### 5.4 Integración con IA — la parte más profunda de este documento

**Salida estructurada nativa en vez de "pídele amablemente JSON".** El diseño actual pide JSON por instrucción de prompt y lo extrae con una expresión regular como red de seguridad. La versión ideal invierte la prioridad: cuando el proveedor lo soporta (Gemini lo soporta mediante `responseSchema` en la configuración de generación), se le pasa el esquema exacto esperado — derivado automáticamente del esquema de validación del dominio — de modo que el modelo está forzado a decodificación restringida y la probabilidad de una respuesta mal formada cae drásticamente. La extracción por expresión regular queda como *mecanismo de reserva*, no como camino principal, para proveedores sin esta capacidad (ver el adaptador local más abajo).

Esto implica un cambio en el contrato del puerto: en vez de que cada llamador pida texto y luego lo valide, el puerto expone un método que recibe el esquema esperado y devuelve el dato ya validado, delegando en cada adaptador la mejor estrategia disponible para cumplirlo.

**Progreso por etapas, no streaming de tokens — decisión técnica explícita.** Streaming de texto libre funciona bien para chat porque cada fragmento es legible y útil de inmediato. Aquí la salida es JSON estructurado y estricto: un fragmento parcial de JSON no es JSON válido, y renderizar contenido a partir de JSON incompleto exige un parser tolerante a fragmentos con manejo de error constante — complejidad real a cambio de un beneficio marginal, porque de todas formas no se puede *actuar* sobre un dato parcialmente inválido. La alternativa elegida — una secuencia de llamadas con estado de progreso explícito y mensajes por etapa — da la misma sensación de "está pasando algo" con una fracción de la complejidad y sin el riesgo de intentar interpretar JSON roto a mitad de camino.

**Caché de análisis por contenido.** Si el usuario vuelve a analizar el mismo texto de oferta contra el mismo perfil sin que la base haya cambiado desde entonces, el resultado se sirve desde una caché local indexada por un hash del contenido relevante (texto de la oferta + id de perfil + marca de tiempo de la última modificación de la base), evitando gastar cuota gratuita y devolviendo el resultado instantáneamente. Un botón explícito de "reanalizar" fuerza una llamada nueva cuando el usuario lo pide.

**Categorización de riesgo determinística, no confianza autorreportada.** Pedirle al modelo que reporte "qué tan seguro está" de una propuesta no es una señal confiable — un modelo puede reportar alta confianza en una alucinación. La clasificación de riesgo (§3.6) se calcula en código propio, a partir del *tipo* de cambio (reordenar nunca pierde información; reescribir sí puede alterar significado), no de una autoevaluación del modelo.

**Capacidades explícitas por proveedor.** El puerto `AIProvider` declara qué soporta cada proveedor (salida estructurada nativa, streaming, cantidad máxima de contexto) como metadatos, para que el resto del sistema adapte su estrategia sin bifurcaciones de código específicas de un proveedor fuera de su propio adaptador.

**Adaptador local (Ollama) — diseño concreto para cuando se implemente.** Servidor por defecto en `http://localhost:11434`; detección de si el modelo local seleccionado soporta modo JSON; dado que los modelos locales suelen ser menos consistentes que los modelos de frontera en seguir un esquema estricto, este adaptador depende más del mecanismo de reserva por expresión regular y del reintento único ya definido en la taxonomía de errores — el puerto ya está diseñado para tolerar esa diferencia sin cambios en el resto del sistema.

### 5.5 Generación de documentos

- **Diferencia a nivel de palabra** para las propuestas de reescritura en la interfaz de revisión (hoy la comparación línea a línea del historial es adecuada para comparar versiones completas, pero una propuesta individual merece granularidad de palabra para minimizar lo que el usuario tiene que releer).
- **Fechas con formato localizado según el idioma del perfil** ("marzo de 2023" / "March 2023") en vez de mostrar el formato interno ISO (`2023-03`) directamente en el documento exportado — es a la vez más profesional y sigue siendo perfectamente interpretable por un sistema ATS.
- **Verificación automatizada del orden de lectura del PDF**: como parte de la batería de pruebas, el texto exportado a PDF se vuelve a extraer programáticamente y se compara contra el orden esperado del snapshot — una regresión que rompa la legibilidad ATS (por ejemplo, un cambio de maquetación que reordene visualmente el texto sin darse cuenta) se detecta antes de publicarse, no la reporta un usuario meses después.

### 5.6 Seguridad — diseño concreto para el cifrado diferido

Aunque el cifrado en reposo sigue siendo una funcionalidad de fase posterior (no se implementa junto con este documento), su diseño ideal debe quedar definido para no toparse con decisiones incompatibles más adelante:

- **Algoritmo:** AES-256-GCM vía la Web Crypto API nativa del navegador (sin dependencias externas de criptografía).
- **Derivación de clave:** a partir de una frase de acceso elegida por el usuario, mediante PBKDF2 con una sal aleatoria almacenada (no secreta) y un número de iteraciones alineado con las recomendaciones vigentes de OWASP al momento de implementarse.
- **Alcance de la clave en memoria:** la clave derivada vive solo en memoria durante la sesión activa; nunca se persiste en claro. Un cierre de sesión por inactividad (tiempo configurable, con un valor por defecto razonable) exige volver a introducir la frase de acceso.
- **Advertencia irrenunciable en la interfaz:** al activar el cifrado, el usuario debe confirmar explícitamente que entiende que, al ser un sistema local sin servidor, perder la frase de acceso significa pérdida total e irrecuperable de sus datos — no hay "recuperar contraseña" posible por diseño.

### 5.7 Calidad de código y pruebas — la pirámide completa

| Nivel | Qué cubre | Herramienta típica |
|---|---|---|
| **Unitario** | Lógica pura de `core/`: resolver, validador anti-invención, taxonomía de errores, redacción de contexto | Ya presente y correcto como enfoque; debe mantenerse como base de la pirámide |
| **Contrato** | Una batería de pruebas compartida que **cualquier** adaptador de `AIProvider` nuevo debe pasar (maneja bien cada código de error, respeta el timeout, expone capacidades correctamente) | Suite de pruebas parametrizada, ejecutada contra cada adaptador registrado |
| **Componentes** | Comportamiento de componentes de interfaz aislados (formularios, tarjetas de propuesta) sin levantar la app completa | Testing Library |
| **Integración** | El flujo de adaptación completo con un `AIProvider` simulado (sin red real) | Testing Library + mocks del puerto |
| **Extremo a extremo** | El camino crítico completo (§3) en un navegador real, incluyendo instalación como PWA | Playwright |
| **Archivos dorados (golden files)** | Salidas deterministas del resolver y de los exportadores de texto/Markdown comparadas contra una salida de referencia guardada, para detectar regresiones de formato | Snapshot testing |
| **Rigor reforzado en el validador anti-invención** | Por ser el componente que sostiene la promesa de confianza del producto (P4), merece un nivel de prueba más exigente que el resto del código — casos límite de vocabulario, mutaciones deliberadas del texto de entrada para confirmar que el validador las detecta | Casos de prueba ampliados, revisión de cobertura específica de este módulo |

### 5.8 Presupuestos de rendimiento (números concretos, no aspiraciones vagas)

| Métrica | Objetivo |
|---|---|
| JavaScript crítico (no diferido) | < 150 KB comprimido |
| Tiempo hasta interactivo, gama media Android simulada | < 3 segundos |
| Puntaje de rendimiento (herramienta estándar de auditoría web), móvil | ≥ 90 |
| Puntaje de PWA (instalable, funciona offline) | 100 |
| Operación típica de lectura/escritura en almacenamiento local | < 50 ms, para que la interfaz nunca se perciba bloqueada |
| Fragmentos pesados de exportación (generador de PDF/DOCX) | Cero peso en la carga inicial; solo se descargan al exportar |

### 5.9 Sistema de diseño formal

- **Tokens documentados** (ya presentes como variables de color/espaciado) elevados a un catálogo formal versionado, con escala tipográfica y de espaciado explícitas, no solo valores sueltos.
- **Formularios declarativos por esquema de campos** para las colecciones simples de la Base Profesional (habilidades, cursos, certificaciones, idiomas, proyectos, educación): en vez de un componente de formulario bespoke casi idéntico por cada colección, un renderizador genérico que recibe una lista de especificaciones de campo (`{ clave, etiqueta, tipo, opciones, requerido }`) y produce el formulario, con validación y guardado compartidos. Esto reduce a la mitad o menos el código de formularios sin perder tipado fuerte, y hace que agregar una colección nueva sea declarar sus campos, no escribir un componente nuevo.
- **Componente de confirmación propio** para toda acción destructiva, sustituyendo cualquier diálogo nativo del navegador — consistencia visual y mejor ergonomía táctil en móvil.

### 5.10 Internacionalización desde el diseño

Aunque el alcance actual de la interfaz sea un único idioma, la arquitectura ideal extrae cada cadena de texto de la interfaz a un catálogo de mensajes desde el principio (no como refactor posterior), usando formato ICU para pluralización y variables. El **idioma del CV generado** (ya soportado: español/inglés) es una decisión de producto distinta del **idioma de la interfaz de la aplicación**, y ambos deben poder evolucionar independientemente.

### 5.11 Observabilidad local, sin telemetría

Un panel de diagnóstico dentro de Ajustes que muestre los últimos errores ocurridos (código de error, marca de tiempo, sin ningún dato personal) y permita copiarlos como texto para adjuntar a un reporte de error en GitHub. Esto da a los mantenedores del proyecto open source la información que necesitan para depurar sin comprometer el principio de cero telemetría.

### 5.12 Capacidades avanzadas de PWA

- **Web Share Target API** (ya descrita en §3.2) para recibir texto compartido desde otras apps.
- **Atajos de aplicación** (manifest `shortcuts`) para que, desde un mantenimiento prolongado sobre el ícono en Android, el usuario acceda directamente a "Nueva postulación" sin pasar por la pantalla principal.
- **Cola de solicitudes de IA en segundo plano**: si el usuario inicia un análisis y pierde conexión, la solicitud queda en cola y se reintenta automáticamente al recuperar conectividad, notificando al usuario cuando el resultado esté listo, en vez de simplemente fallar.

---

## 6. Requisitos no funcionales ideales (resumen transversal)

- **Accesibilidad:** nivel WCAG 2.1 AA como objetivo explícito y verificable — no una intención genérica. Incluye: navegación completa por teclado de todo el asistente de adaptación, atrapamiento de foco correcto en modales, contraste de color mínimo 4.5:1 en todo texto, respeto a la preferencia de movimiento reducido del sistema, regiones en vivo para todo mensaje de estado asíncrono.
- **Responsive/mobile-first:** el diseño se concibe primero para el caso más restringido (móvil de gama media) y se expande hacia escritorio, nunca al revés.
- **Compatibilidad ATS:** además de las reglas ya vigentes (una columna, sin tablas ni iconos, metadatos limpios), se suma la verificación automatizada de orden de lectura descrita en §5.5.
- **Privacidad:** se mantienen sin excepción los principios ya vigentes (contexto mínimo, sin telemetría, claves solo locales), reforzados por el diseño concreto de cifrado de §5.6 cuando se implemente.

---

## 7. Calidad de código y gobernanza del proyecto

- **Registro de decisiones de arquitectura (ADR) por archivo individual**, en vez de que todo el razonamiento viva concentrado en un único `ARCHITECTURE.md` cada vez más largo. Cada decisión relevante nueva se documenta en su propio archivo corto, numerado, con el problema, las alternativas consideradas y la elección — más fácil de mantener y de proponer vía una contribución externa puntual.
- **Integración continua ideal** (a implementar cuando el proyecto pase a esa fase, no antes): en cada cambio propuesto, ejecutar automáticamente verificación de tipos, la batería completa de pruebas, una comprobación de tamaño máximo de los fragmentos críticos de JavaScript, y una prueba de extremo a extremo mínima del camino crítico — de forma que ninguna contribución pueda romper el objetivo de los cinco minutos sin que alguien lo note antes de fusionarla.
- **Plantillas de incidencia y de contribución** que guíen a quien reporta un problema a incluir exactamente lo que un mantenedor necesita (pasos, comportamiento esperado, datos del panel de diagnóstico de §5.11 si aplica).

---

## 8. Hoja de ruta ideal por fases

Esta reorganización no cambia el compromiso ya asumido de no implementar seguridad avanzada, integraciones nuevas o automatización de infraestructura antes de tener un producto núcleo terminado — lo que hace es ordenar, dentro de ese mismo compromiso, qué mejoras de este documento pertenecen a cada etapa.

**Fase de endurecimiento del núcleo** (siguiente etapa inmediata): modo manual sin IA, sesión persistida y recuperable, selectores finos de estado, salida estructurada nativa para reducir errores de formato, puntaje de compatibilidad, categorización de riesgo con pre-aceptación de cambios de bajo riesgo, diferencia a nivel de palabra, formato de fechas localizado, formularios declarativos por esquema.

**Fase de adquisición y hábito** (siguiente etapa después): importación de CV existente como arranque de la base, sugerencia de perfil, detección de portapapeles, Share Target API, atajos de aplicación, medidor de completitud de la base.

**Fase de robustez avanzada** (ya contemplada en el roadmap general del proyecto): cifrado con el diseño concreto de §5.6, adaptador Ollama con el diseño concreto de §5.4, integración continua, paginación/virtualización a escala, panel de diagnóstico.

**Fase de expansión** (más adelante): seguimiento de postulaciones sobre el campo de esquema ya reservado en §4.3, sincronización entre dispositivos habilitada por la disciplina de identificadores estables de §4.4.

---

## 9. Rúbrica de auditoría

Para cada punto de este documento, la auditoría posterior debe clasificarlo en uno de tres estados, sin términos intermedios ambiguos:

- **Cumple** — implementado tal como se especifica aquí, verificable en el código actual.
- **Parcial** — existe una versión del concepto, pero con una diferencia material respecto a lo descrito (debe indicarse cuál).
- **Ausente** — no implementado.

La auditoría debe recorrer, como mínimo, cada subsección numerada de §3, §4 y §5 de este documento, produciendo un veredicto por ítem y, para todo lo que no sea "Cumple", una recomendación concreta de qué cambiar — no una descripción general del problema.
