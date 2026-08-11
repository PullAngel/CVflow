# Roadmap

## Fase 1 — Núcleo funcional ✅

## Sprint 1 — Cimientos de fiabilidad ✅ (actual)
- Estado con Immer y selectores finos en toda la interfaz
- Salida estructurada nativa (`responseSchema`) con `extractJson` como red de seguridad
- Sesión de adaptación persistida y recuperable · cancelación de solicitudes
- `ErrorBoundary` por página · modo manual sin IA

## Sprint 2 — Flujo crítico ✅
- Puntaje de compatibilidad · categorización de riesgo con pre-aceptación de reordenamientos
- Diff a nivel de palabra · fechas localizadas · formularios declarativos por esquema
- Estimador de longitud contra `maxPages`

## 1.0.0-rc.1 — Endurecimiento ✅
- Model Discovery: cero nombres de modelo en el código; favorito recordado; recuperación automática si Google retira un modelo
- Taxonomía completa de errores del proveedor (HTTP 4xx/5xx, timeout, red) con mensajes honestos
- Pantalla de revisión final pre-exportación con guardado automático de versión
- Auditoría de privacidad, a11y y fricción de UX

### Fase 1 incluyó:
- Base Profesional completa · Perfiles como configuraciones con reglas y overrides
- Pipeline IA: análisis → preguntas → propuestas tipo changelog → aplicación local
- Validador anti-invención · Contexto mínimo estructural hacia la IA
- Exportación PDF (metadatos limpios) / DOCX / Markdown / texto plano
- Documentos de postulación (correo, carta, LinkedIn) con sustitución local de identidad
- Reintento automático ante JSON malformado de la IA · Edición completa de la base y de textOverride por perfil
- Historial con diff y restauración
- PWA instalable offline · Modo demo · Respaldos JSON · Tests del núcleo

## Fase 2 — Robustez
- Cifrado local opcional (AES-GCM sobre la costura serialize/deserialize)
- Proveedores adicionales: Ollama (100 % local), OpenAI, Claude, OpenRouter
- i18n de la interfaz (extracción de cadenas; hoy la UI es ES y los CVs ES/EN)
- CI en GitHub Actions (typecheck + tests + build)

## Fase 3 — Extensiones
- Estadísticas de postulaciones (ofertas analizadas, keywords más pedidas, brechas de skills recurrentes)
- Sincronización opcional cifrada de extremo a extremo (archivo en el drive del usuario)
- Sistema de plugins (nuevos exportadores y proveedores como paquetes externos)
- Autocompletado de formularios de postulación (Greenhouse/Lever) vía extensión
- Plantillas visuales de PDF adicionales manteniendo compatibilidad ATS
