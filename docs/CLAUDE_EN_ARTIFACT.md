# CVFlow como artefacto de Claude (sin API key)

Estado: **construido y probado con un Claude simulado; sin probar en el Claude real.**
Rama `artifact`. Se compila con `npm run build:artifact` y sale en `dist-artifact/`.

## Qué es

La misma app (misma Base, mismos validadores, mismas 200+ pruebas) servida dentro de
claude.ai. Claude es el motor, con el uso del plan de quien la abre. No hay clave.

| Pieza | Dónde |
|---|---|
| Adaptador de Claude (`sample` y el `complete()` antiguo) | `src/core/ai/providers/claude.ts` |
| Qué modelo hace cada tarea, tabla visible en Ajustes | `src/core/ai/providers/claudeModels.ts` |
| Búsqueda inversa de ofertas | `src/core/search/reverseSearch.ts`, pestaña **Buscar** |
| Descargas (PDF, DOCX, respaldo) por el host | `src/core/export/save.ts`, `artifactSaver.ts` |
| Almacenamiento: IndexedDB, memoria si lo rechaza, copia en `window.storage` si existe | `src/core/storage/memoryDb.ts`, `mirror.ts` |
| Copia en la cuenta de Claude (capacidad `db`, partes de 80.000 caracteres, respaldo previo) | `src/core/storage/accountSync.ts`, `artifact/main.tsx` |
| Postulaciones con copia del CV usado | `src/core/applications/applications.ts`, Historial |
| Foto del CV (subida o tomada del CV importado) | `src/core/photo.ts`, `src/core/import/pdfImages.ts`, `src/ui/photoImage.ts` |
| Confirmaciones dentro de la página (el sandbox ignora `confirm()`) | `src/ui/dialog.tsx` |
| Arranque propio del artefacto | `artifact/main.tsx`, `vite.artifact.config.ts` |
| Claude simulado para probar en local | `artifact/harness.html` (`npm run dev:artifact`, puerto 5174) |

## Modelos: cuándo Haiku y cuándo Sonnet

Haiku por defecto. Sonnet solo en los momentos declarados en `MOMENTS`:

- **Búsqueda inversa** (siempre Sonnet, con búsqueda web): juzga muchas páginas a la vez.
- **Proponer cambios al CV**: Haiku; Sonnet si se activa en Ajustes.

Se pide el modelo por nombre y el nivel (`quick`/`complex`) como respaldo. Los nombres están
solo en `claudeModels.ts`, a pedido expreso: el resto del código pide un *esfuerzo*.

## Búsqueda inversa

1. De cada Perfil sale un enfoque: rol, 6 habilidades técnicas y nivel. Los Perfiles casi
   iguales se buscan una sola vez.
2. Sonnet busca en la web. **Sale solo eso**: no nombre, contacto, empresas ni estudios
   (hay una prueba sobre el texto final del prompt).
3. Solo se muestran avisos cuyo enlace devolvió la búsqueda; el resto se descarta.
4. Cada aviso se compara con todos los Perfiles; "Adaptar" abre el que mejor encaja.
5. La búsqueda no puede abrir páginas: trae un resumen. Se abre el enlace y se pega el
   texto completo antes de adaptar, y la app lo avisa.

## Lo que NO está verificado

- Que `sample`, la búsqueda web y las descargas respondan así en el Claude real. Se probó
  contra un simulado (`artifact/harness-claude.js`) hecho a partir del contrato 0.2.110.
- Que el navegador de claude.ai deje abrir IndexedDB dentro del marco. Si no, la app
  funciona en memoria y lo avisa.
- Cuántas búsquedas rinde un plan Pro. La página no puede leer el saldo; solo cuenta sus
  propias llamadas (Ajustes → Motor: Claude).
- `window.storage` y `complete()` existen en otro entorno, no en el contrato que se
  verificó; el adaptador los usa si están, sin depender de ellos.

## Foto

Se guarda en la Base como JPEG cuadrado de 320 px (unos 5 a 25 KB), así entra en cada
versión y en la copia de la cuenta sin pasar los topes. Al importar, se busca en la primera
página del PDF (o en la carpeta de imágenes del .docx) la imagen más grande con forma de
retrato. En el navegador pdfjs entrega un `ImageBitmap` que muere al cerrar el documento,
por eso `pdfPhoto` la dibuja antes de cerrarlo. Nunca entra en un prompt: `redactSnapshot`
la quita y una prueba lo comprueba sobre el texto final.

## Pendiente (no hecho)

La lista completa y al día está en `docs/PENDIENTES.md`; lo de abajo es un resumen.

- Medir el consumo real de plan por tarea y ajustar `MOMENTS`.
- Plantillas visuales más trabajadas para el CV.
- Traer avisos de sitios que bloquean la lectura (LinkedIn y otros) con menos pasos.
- Búsqueda de ofertas con más fuentes (portales de empleo, LinkedIn Jobs, buscadores),
  sin duplicados, y búsqueda inversa más variada.
- `mirror.ts` (copia en `window.storage`) quedó sin uso desde la copia en la cuenta.

## Descartado

La capacidad `artifact`: publica una versión nueva de la propia página; guardar ahí los
datos de una persona los dejaría a la vista de quien abra el artefacto.
