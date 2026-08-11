# Guía para contribuir

¡Gracias por tu interés en CVFlow!

## Antes de empezar
1. Lee `docs/ARCHITECTURE.md` — en especial las reglas de dependencia entre capas y las alternativas ya descartadas (evita reabrir decisiones sin argumentos nuevos).
2. Abre un issue antes de PRs grandes.

## Reglas del código
- **`core/` no importa React, DOM ni el store.** Toda regla de negocio nueva va en `core/`, con tests.
- **Zod-first**: si tocas el modelo, cambia el esquema en `domain/model.ts`; los tipos se infieren. Si el cambio rompe respaldos existentes, incrementa `SCHEMA_VERSION` y añade la migración.
- **Sin `any` en dominio.** `any` solo se tolera en adaptadores de librerías con tipos rotos (ej. pdfmake), confinado y comentado.
- **Privacidad es invariante**: nada nuevo entra a un prompt sin pasar por `redactBase()` o justificación explícita en el PR. El test de redacción debe seguir en verde.
- La IA **propone**, nunca aplica: cualquier feature de IA nueva debe pasar por el flujo de propuestas revisables.

## Añadir un proveedor de IA
1. Crea `src/core/ai/providers/<nombre>.ts` implementando `AIProvider`.
2. Regístralo en `src/core/ai/providers/index.ts`.
3. Listo: Ajustes y el pipeline lo detectan automáticamente.

## Flujo
```bash
npm install
npm run dev
npm test && npm run typecheck   # deben pasar antes del PR
```
Commits: convención `tipo: descripción` (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
