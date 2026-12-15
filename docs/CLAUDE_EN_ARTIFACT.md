# Idea: correr CVFlow como artefacto de Claude, sin API key

Propuesta sin construir ni probar. Está para evaluarla.

## Qué daría

Una página publicada en claude.ai puede preguntarle a Claude con la capacidad
`sample`: sin API key, con el uso de la cuenta de quien la abre y con su permiso
en la primera llamada. Quien no pueda usarla recibe `null` y la página tiene que
seguir funcionando.

## Qué cambia respecto de la PWA

| Hoy | En un artefacto |
|---|---|
| Gemini por `fetch` con clave propia | Bloqueado: no hay llamadas a otros sitios. Se usa `sample` |
| PWA instalable, sin conexión, "Compartir" en Android | No hay service workers ni parámetros en la dirección |
| IndexedDB como único almacén | Funciona por navegador, pero puede faltar. Para datos duraderos está `db` |
| Descarga directa de PDF y DOCX | Requiere la capacidad `downloads`; quien mira confirma, y fuera de la organización no está |
| `confirm()` | Ignorado: hay que hacer los diálogos dentro de la página |
| Varios archivos en `dist/` | Hasta 16 MiB; librerías solo desde los CDN permitidos o incluidas |

## Cómo encajaría

`src/core/ai/AIProvider.ts` ya aísla al proveedor. Haría falta un adaptador
`ai/providers/claude.ts` sobre `sample`, y un build aparte para el artefacto. La
PWA seguiría igual.

## Preguntas para decidir

1. ¿Segunda versión además de la PWA, o reemplazo? Recomendación: además.
2. ¿Dónde quedan los datos? `db` en `data/users/<id>/` es privado, pero deja de
   ser "todo en tu dispositivo", uno de los principios del proyecto.
3. ¿Quién lo usaría? Cada persona necesita cuenta de Claude.
4. Prueba mínima antes de decidir: una página con un aviso, un botón que llama a
   `sample` y la descarga de un PDF, abierta desde el teléfono.
