# Revisión de diciembre 2026: hallazgos, cambios y planes

Punto de partida para quien revise el proyecto. `main` es la versión publicada (1.2.8); `dev` contiene la 1.4.0, **todavía sin aprobar ni desplegar**.

## Cómo revisarlo

```bash
git checkout dev
npm ci
npm test          # 105 pruebas
npm run build
npm run dev
```

Comparación completa: https://github.com/PullAngel/CVflow/compare/main...dev

Un push a `main` despliega automáticamente en GitHub Pages.

## Qué se hizo

Detalle en `CHANGELOG.md` (1.3.0 y 1.4.0).

- **Validador anti-invención.** El anterior dejaba pasar 5 de 6 invenciones de prueba. La evidencia sale ahora de la base y de lo que escribió el usuario (`src/core/tailor/evidence.ts`).
- Palabras clave de la oferta sin respaldo fuera de los metadatos del PDF/DOCX.
- Campos de listas, confirmación al borrar, avisos en carta y correo.
- Tema claro, iconos SVG, animaciones, inicio en tres pasos.
- Importación de CV (.docx, .txt o texto pegado) con revisión previa (`src/core/import/`).

## Sin verificar

- Nada del flujo de IA se probó contra Gemini real en esta revisión. La importación se probó con la respuesta simulada.
- La importación no se probó con un CV real ni con documentos complejos (columnas, tablas, cuadros de texto).
- El validador es una heurística: una exageración sutil puede pasar.
- PDF y DOCX se generan y abren como archivos válidos; no se revisó su maquetación ni hay pruebas automáticas de la exportación.

## En qué conviene fijarse al revisar

- Falsos positivos y falsos negativos de `evidence.ts`, sobre todo en textos en inglés.
- `redactCvText()`: qué datos personales podrían escaparse (dirección y documento de identidad no se detectan; la pantalla pide borrarlos a mano).
- El texto de la oferta y el del CV llegan a la IA como entrada no confiable.

## Planes

Ninguno está implementado. Los tres primeros son los propuestos como siguiente paso.

| # | Cambio | Por qué | Nota |
|---|---|---|---|
| 1 | Aviso de respaldo tras un mes sin exportar | Los datos viven solo en el navegador | Pequeño |
| 2 | Importar PDF directo | La mayoría de los CV están en PDF | Requiere la dependencia `pdfjs-dist`, cargada solo al importar. Pendiente de aprobación |
| 3 | Estado de cada postulación en Historial (enviada, entrevista, rechazada) | Saber qué versión del CV funciona | |
| 4 | Guardar en la experiencia las respuestas a las preguntas de la IA | No contestarlas en cada oferta | |
| 5 | Mostrar las brechas acumuladas de las ofertas | Orientar el estudio | Después de tener uso real |

Antes de sumar funciones: usarlo con ofertas reales y medir si se cumple el objetivo de menos de cinco minutos.

## Problemas conocidos sin resolver

Detectados en la revisión; salvo que se indique, leídos en el código y no reproducidos.

- Tras generar carta y correo no hay forma de regenerarlos, aunque se edite el CV o la empresa (`TailorExport.tsx`).
- Reexportar en la misma pantalla tras cambiar empresa o nombre de archivo no actualiza el historial (`versionSaved`).
- La versión guardada en el historial no incluye la carta ni el correo.
- El DOCX usa márgenes distintos a los del PDF y `estimate.ts` solo modela el PDF.
- Los enlaces del CV no son clicables y pierden su etiqueta.
- `npm audit` reporta vulnerabilidades en dependencias; no se analizaron.
- Quedan muchos estilos en línea en los componentes.
