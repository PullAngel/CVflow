# CVFlow

**Un sistema operativo local para tus postulaciones laborales.** Adapta tu CV a cualquier oferta en menos de cinco minutos, desde tu teléfono o tu escritorio. Gratuito, open source y sin servidores: toda tu información vive en tu dispositivo.

CVFlow no es un generador de CVs. Es una **Base Profesional** estructurada — tu única fuente de verdad — desde la que se derivan CVs por perfil, cartas de presentación, correos y mensajes para LinkedIn, siempre con información real y nunca inventada.

## Cómo funciona

1. **Cargas tu Base Profesional una sola vez**: experiencias, logros cuantificables, proyectos, educación, cursos, certificaciones, idiomas y habilidades.
2. **Creas perfiles** ("QA", "QA + SQL", "Ciberseguridad", "English"...). Un perfil no copia datos: es una configuración con reglas propias — idioma, longitud, tono, prioridad de habilidades, orden de secciones, palabras prohibidas y nivel de creatividad permitido a la IA.
3. **Pegas una oferta laboral.** La IA la analiza, la compara contra tu base, y si le falta información importante, pregunta antes de continuar.
4. **Revisas un changelog de cambios propuestos** — "Moví SQL al resumen", "Resumí la experiencia en Retail" — y aceptas, rechazas o editas cada uno. Nada se aplica sin tu aprobación, y un validador local descarta cualquier propuesta que intente inventar experiencia.
5. **Exportas**: PDF con metadatos limpios y keywords ATS, DOCX, Markdown o texto plano. Y generas correo, carta y mensaje de LinkedIn a juego.

Cada generación queda guardada como una **versión** que puedes comparar, restaurar o eliminar.

## Principios

- **Local primero.** IndexedDB en tu dispositivo. Sin cuentas, sin servidor, sin telemetría. Respaldo completo exportable/importable en JSON.
- **Contexto mínimo hacia la IA.** Tu teléfono, email, expectativa salarial y notas privadas están *estructuralmente* excluidos de todo prompt (ver `redactBase()` — y su test).
- **La IA propone, tú decides.** Las propuestas llegan con el texto final exacto; aplicarlas es una operación local determinista.
- **Nunca inventa.** Contrato anti-fabricación en cada prompt **más** un validador local que descarta propuestas con tecnologías ausentes de tu base.
- **Proveedor de IA desacoplado.** Gemini por defecto (con tu API key gratuita); la interfaz `AIProvider` permite añadir OpenAI, Claude, OpenRouter u Ollama sin tocar la lógica de negocio.

## Instalación

Requisitos: Node.js ≥ 18.

```bash
git clone https://github.com/tu-usuario/cvflow.git
cd cvflow
npm install
npm run dev        # desarrollo en http://localhost:5173
```

Producción y PWA instalable:

```bash
npm run build      # typecheck + build
npm run preview    # sirve dist/ — instálala desde el navegador ("Agregar a pantalla de inicio")
```

Otros comandos: `npm test` (unit tests del núcleo) · `npm run typecheck`.

### Configurar la IA

1. Consigue una API key gratuita de Gemini en <https://aistudio.google.com/apikey>.
2. Pégala en **Ajustes → Proveedor de IA**. La app consultará automáticamente tu cuenta y listará los modelos disponibles (Model Discovery): elige tu favorito y pulsa *Probar conexión*.

No hay ningún modelo fijado en el código: si Google retira o renombra un modelo, CVFlow lo detecta, te lo explica con claridad y te pide elegir otro de la lista actualizada. La clave se guarda solo en tu dispositivo y viaja únicamente en tus llamadas directas al proveedor.

### Modo demo

En **Ajustes → Modo demo** puedes cargar la base ficticia de "Alex Rivera" (QA Engineer) con dos perfiles listos, probar el flujo completo y eliminarlo todo con un clic.


> **¿Primera vez?** Sigue [`EMPEZAR.md`](EMPEZAR.md): guía paso a paso para subirlo a un repositorio privado, ejecutarlo y cargar tus datos.

## Instalarlo en el teléfono

CVFlow es una PWA: no hay tienda de aplicaciones ni instalador. Se publica una vez como sitio estático y se instala desde el navegador. Necesitas una computadora **una sola vez** para compilarlo; después el teléfono es suficiente.

### 1. Compilar (en una computadora)

```bash
npm install
npm test          # opcional pero recomendable la primera vez
npm run build     # genera dist/
```

Si vas a publicarlo en una subcarpeta (típico en GitHub Pages de proyecto, `usuario.github.io/cvflow/`), compila indicando la ruta:

```bash
VITE_BASE=/cvflow/ npm run build
```

Omitir este paso hace que la app instale y luego abra en blanco, porque el manifiesto apunta a una ruta que no existe.

### 2. Publicar

La carpeta `dist/` es un sitio estático: sirve cualquier hosting gratuito con **HTTPS** (requisito para instalar una PWA). GitHub Pages, Netlify, Vercel o Cloudflare Pages funcionan igual de bien; no hay dependencia de ninguno.

### 3. Instalar en Android

1. Abre la URL en Chrome.
2. Menú (⋮) → **Instalar aplicación** / *Añadir a pantalla de inicio*.
3. Queda como una app normal, con ícono propio y funcionando sin conexión.

En iOS el proceso es Safari → Compartir → *Añadir a pantalla de inicio*.

### Probarlo antes de publicar

```bash
npm run dev -- --host
```

Vite mostrará una dirección `http://192.168.x.x:5173`. Desde el teléfono, **en la misma red Wi-Fi**, ábrela para probar la app real en el móvil. No será instalable (falta HTTPS), pero todo lo demás funciona.

### Dónde quedan tus datos

En el navegador del teléfono, en ese dominio. No hay servidor, cuenta ni sincronización: si borras los datos del sitio o desinstalas, se pierden. Usa **Ajustes → Exportar respaldo** con regularidad y guarda el archivo donde prefieras.


## Documentación

- [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) — especificación funcional y técnica completa, sin ambigüedades: la referencia para cualquier equipo que construya o audite el proyecto.
- [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) — diseño ideal objetivo (producto y arquitectura), independiente de lo ya construido: la línea base contra la que se audita hacia dónde evolucionar.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — arquitectura, decisiones técnicas y sus alternativas.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — fases y extensiones planificadas.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — guía para contribuir.

## Estructura

```
src/
├── core/            Lógica de negocio pura (sin React, sin IndexedDB, testeada)
│   ├── domain/      Esquemas Zod = tipos + validación (única fuente de verdad)
│   ├── storage/     IndexedDB (Dexie), respaldos, costura para cifrado futuro
│   ├── ai/          Puerto AIProvider + adaptadores (Gemini)
│   ├── prompt/      Prompt Engine: contexto dinámico y mínimo
│   ├── tailor/      Resolver, validador anti-invención, aplicación de cambios, diff
│   ├── export/      PDF · DOCX · Markdown · texto plano (carga diferida)
│   └── demo/        Datos del modo demo
├── state/           Store de aplicación (Zustand)
└── ui/              Páginas y componentes React
```

## Licencia

[MIT](LICENSE). Úsalo, modifícalo y compártelo libremente.
