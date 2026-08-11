# Empezar: del zip a un repositorio privado funcionando

Guía única, de principio a fin. Escrita para hacerse **una sola vez**; después el ciclo diario es solo `npm run dev`.

El repositorio ya viene inicializado con un primer commit, así que los pasos de git empiezan desde ahí.

---

## Requisito previo: Node.js

CVFlow necesita **Node.js 18 o superior**. Para comprobar si ya lo tienes:

```bash
node --version
```

Si responde `v18.x`, `v20.x` o superior, listo. Si dice "command not found" o una versión menor, instala la versión LTS desde <https://nodejs.org>. `npm` viene incluido.

---

## Paso 1 — Ejecutarlo antes de subirlo

Vale la pena confirmar que arranca antes de publicar nada. Dentro de la carpeta del proyecto:

```bash
npm install
```

Descarga las dependencias (un par de minutos la primera vez). Crea `node_modules/`, que está excluido del repositorio a propósito: se regenera desde `package.json`.

```bash
npm test
```

Ejecuta las pruebas del núcleo: el resolver determinista, el validador anti-invención, la taxonomía de errores, la redacción de contexto hacia la IA y las funcionalidades de los dos sprints.

```bash
npm run dev
```

Abre <http://localhost:5173>. Deberías ver CVFlow.

**Primer recorrido sugerido (2 minutos):** Ajustes → *Cargar modo demo* → pestaña Adaptar → *Continuar sin IA* → Exportar. Eso valida el camino completo sin necesidad de clave de IA.

> **Si algo falla aquí**, copia la salida del error completa. Es información útil, no un problema: el proyecto se escribió y verificó por tipos, pero esta es su primera ejecución real con dependencias instaladas.

---

## Paso 2 — Crear el repositorio privado en GitHub

1. Entra a <https://github.com/new>.
2. **Repository name:** `cvflow`
3. **Visibility:** selecciona **Private**.
4. **No marques** ninguna casilla de "Initialize this repository with…" (ni README, ni .gitignore, ni licencia). El proyecto ya trae todo eso; añadirlo desde GitHub provoca un conflicto innecesario en el primer push.
5. **Create repository.**

GitHub te mostrará una página con instrucciones. Ignórala: usa las de abajo, que están adaptadas a este proyecto.

---

## Paso 3 — Conectar y subir

Sustituye `TU-USUARIO` por tu usuario real de GitHub:

```bash
git remote add origin https://github.com/TU-USUARIO/cvflow.git
git branch -M main
git push -u origin main
```

### Sobre la autenticación

GitHub ya no acepta tu contraseña normal desde la línea de comandos. Cuando el `push` pida credenciales:

- **Usuario:** tu nombre de usuario de GitHub.
- **Contraseña:** un **Personal Access Token**, no tu contraseña.

Para generarlo: <https://github.com/settings/tokens> → *Generate new token (classic)* → marca el permiso **`repo`** → copia el token que aparece (solo se muestra una vez).

Alternativa más cómoda si vas a trabajar seguido: instala [GitHub CLI](https://cli.github.com/), ejecuta `gh auth login` una vez y te olvidas del token.

> El token es una credencial: guárdalo en un gestor de contraseñas, nunca en un archivo del proyecto.

Cuando el push termine, recarga tu repositorio en GitHub. Deberías ver los 61 archivos.

---

## Paso 4 — Configurar la IA (opcional pero recomendado)

CVFlow funciona sin IA: *Continuar sin IA* genera y exporta un CV completo desde tu base y las reglas del perfil. La IA aporta el análisis de la oferta y las propuestas de adaptación.

1. Consigue una clave gratuita en <https://aistudio.google.com/apikey>.
2. En CVFlow: **Ajustes → API key**, pégala y sal del campo.
3. La app consultará tu cuenta y listará los modelos disponibles automáticamente. Elige uno y pulsa *Probar conexión*.

La clave se guarda solo en el navegador de ese dispositivo, nunca viaja a ningún servidor de CVFlow (no existe tal servidor) y nunca se incluye en los respaldos exportados.

---

## Paso 5 — Cargar tu información real

Con la app abierta:

1. **Base** → completa tus datos personales y añade tus experiencias, habilidades, educación y cursos. Es la parte que más tiempo lleva, y se hace una sola vez.
2. **Perfiles** → crea al menos uno (por ejemplo "QA"). Puedes aceptar los valores por defecto y ajustar después.
3. **Adaptar** → pega una oferta real y recorre el flujo.

> Los campos marcados como privados (teléfono, email, expectativa salarial, notas) nunca se envían a la IA. Puedes escribir con libertad ahí.

**Haz un respaldo en cuanto tengas tu base cargada:** Ajustes → *Exportar respaldo*. Los datos viven solo en tu navegador; si borras los datos del sitio, se pierden.

---

## Ciclo de trabajo diario

```bash
npm run dev        # levantar la app en desarrollo
npm test           # ejecutar las pruebas
npm run typecheck  # verificar tipos sin compilar
npm run build      # compilar para publicar (genera dist/)
```

### Guardar cambios en el repositorio

```bash
git add -A
git commit -m "Descripción de lo que cambiaste"
git push
```

---

## Publicarlo para usarlo en el teléfono

Ver la sección **"Instalarlo en el teléfono"** del `README.md`. Resumen:

- **Prueba rápida sin publicar:** `npm run dev -- --host`, y abres desde el móvil la dirección `192.168.x.x` que aparece, estando en la misma red Wi-Fi.
- **Instalación real:** `npm run build` y subes `dist/` a cualquier hosting con HTTPS. Si lo publicas en una subcarpeta, compila con `VITE_BASE=/cvflow/ npm run build`.

---

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `npm: command not found` | Node.js no está instalado. Ver el requisito previo arriba. |
| El puerto 5173 está ocupado | `npm run dev -- --port 3000` y abre esa dirección. |
| `remote origin already exists` | Ya habías conectado un remoto: `git remote set-url origin <url-correcta>`. |
| El push pide contraseña y la rechaza | Necesitas un Personal Access Token, no tu contraseña. Ver paso 3. |
| Errores raros tras cambiar de rama o actualizar | `rm -rf node_modules && npm install` regenera las dependencias desde cero. |
| La app instalada en el móvil abre en blanco | Se compiló sin `VITE_BASE` para una subcarpeta. Recompila indicando la ruta. |

---

## Dónde está cada cosa

| Archivo | Para qué |
|---|---|
| `README.md` | Visión general e instalación en el teléfono |
| `docs/SPECIFICATION.md` | Qué hace el sistema hoy, como contrato verificable |
| `docs/BLUEPRINT.md` | Hacia dónde debería evolucionar |
| `docs/ARCHITECTURE.md` | Decisiones técnicas y alternativas descartadas |
| `docs/SPRINT_PLAN.md` | Auditoría y plan de sprints |
| `CHANGELOG.md` | Qué cambió en cada versión |
