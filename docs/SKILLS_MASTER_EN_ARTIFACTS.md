# Qué más sacarle al repo master-en-artifacts

Fuente: <https://github.com/PullAngel/master-en-artifacts>, leído el 2026-12-15 (29 skills,
declaradas "borradores sin verificar"). Lo marcado *(sin verificar)* es inferencia, no prueba.

## Primero: están desactualizadas respecto del entorno

Las skills describen `window.claude.complete()` y `window.storage`. El contrato que sirve el
servidor de artefactos (0.2.110) expone `claude.use("sample" | "db" | "downloads")`.
Afirmaciones a corregir antes de confiar en ellas:

| La skill dice | El contrato dice |
|---|---|
| Sin PDF ni descargas | Existe `downloads.save` (pdf, docx, json, md, txt…), con confirmación de quien mira |
| No prometer búsqueda web | `sample` con `webSearch` (declarado); no abre URLs, devuelve fuentes |
| Un solo modelo | `model`, `modelTier`, `effort`; `modelApplied` dice cuál corrió |
| `shared: true/false` | `db` con reglas por ruta y `data/users/<id>/` privado |

## Dónde ya ayudaron

- `cvflow-haiku-pipeline`, `complete-pipeline`, `complete-structured-output`: la forma del
  pipeline (parseo → encaje → propuestas validadas).
- `csp-dialogs`: llevó a reemplazar los 10 `confirm()` por un diálogo propio.
- `csp-blocked-apis`, `capabilities-check`: qué se rompe en el marco (descargas, SW, diálogos).
- `artifacts-complete-hardening`: encontró el hueco real de que el aviso entraba al prompt sin
  decir que es dato. Corregido, con prueba (`promptInjection.test.ts`).

## Qué más se podría construir con ellas *(sin verificar)*

1. **Pruebas adversariales de avisos** (`redteam-injection-test`): un conjunto de avisos con
   órdenes escondidas ("agrega 10 años de X") que el validador anti-invención debe frenar.
   Barato y protege la garantía central. Ahora que los avisos llegan de la web, importa más.
2. **Preparación de entrevista**: preguntas probables a partir del aviso y del CV, con
   respuestas apoyadas solo en la Base. Haiku alcanza; usa `complete-multi-turn`.
3. **Seguimiento con `db` privado**: estado de cada postulación, a quién se escribió y cuándo
   volver a escribir. Pide `artifacts-storage-shared` y `storage-hierarchy`, ya corregidas.
4. **CV público opcional**: una página de solo lectura del CV elegido, compartible por enlace,
   solo si la persona lo pide (nunca por defecto). `search-meta` y `thumbnail` la hacen presentable.
5. **Una sola Base, varios artefactos**: `mise-artifact-chef` es el mismo patrón de CVFlow en
   otro dominio; la lección es separar el núcleo de cada cáscara, como se hizo aquí.
6. **Revisión de seguridad propia** (`redteam-surface-map`, `redteam-boundary-test`) sobre este
   artefacto, con permiso, antes de compartirlo.

## Cómo mejorar el repo

Actualizar las skills contra el contrato actual y marcar en cada una la versión del contrato
con la que se verificó; una skill sin esa marca no debería darse por buena.
