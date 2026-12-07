<div align="center">

<img src="public/LOGO.png" alt="Logo de LeetMinder" width="120" />

# LeetMinder

**Tu lista de pendientes de LeetCode, en el escritorio.**
Guarda los problemas que quieres resolver, ordénalos por prioridad y deja que LeetMinder
los marque como resueltos cuando los termines.

[![Release](https://img.shields.io/github/v/release/Gasdcoder07/LeetMind?include_prereleases&label=descargar&color=45d6a0&labelColor=0f3d2c)](https://github.com/Gasdcoder07/LeetMind/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/Gasdcoder07/LeetMind/ci.yml?branch=master&label=CI&color=2fb383&labelColor=0f3d2c)](https://github.com/Gasdcoder07/LeetMind/actions/workflows/ci.yml)
![Plataformas](https://img.shields.io/badge/Linux%20·%20macOS%20·%20Windows-208a63?labelColor=0f3d2c)
![Tauri 2](https://img.shields.io/badge/Tauri-2-176548?labelColor=0f3d2c)

[Descargar](#-instalación) · [Cómo se usa](#-cómo-se-usa) · [Extensión](#-extensión-del-navegador) · [Preguntas frecuentes](#-preguntas-frecuentes) · [Desarrollo](#%EF%B8%8F-desarrollo)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/captura-oscura.png" />
  <img src="docs/assets/captura-clara.png" alt="Ventana principal de LeetMinder con la lista de problemas pendientes" width="760" />
</picture>

</div>

---

## ✨ Qué hace

| | |
|---|---|
| 📝 **Lista de pendientes** | Pega la URL o el *slug* de un problema y LeetMinder trae el número, el título, la dificultad y los tags. |
| 🚩 **Prioridades y notas** | Marca cada problema como prioridad baja, media o alta y anota la idea que quieres probar. |
| 🔎 **Filtros y búsqueda** | Filtra por estado, dificultad, prioridad o tag, ordena como quieras y busca con <kbd>/</kbd>. |
| 🔄 **Sincronización automática** | Con tu usuario de LeetCode, los problemas que resuelvas allí se marcan como resueltos aquí. |
| 🔔 **Recordatorio diario** | Una notificación a la hora que elijas con tus pendientes más prioritarios. |
| 🔥 **Racha** | Cuenta los días seguidos que resuelves algo. |
| 🧩 **Extensión del navegador** | Un botón en la página de cada problema para agregarlo sin salir de LeetCode. |
| 🗂️ **Bandeja del sistema** | Vive en la bandeja con un contador de pendientes y puede arrancar al iniciar sesión. |
| 📴 **Funciona sin conexión** | Tus datos están en tu equipo. Si LeetCode no responde, el problema se guarda igual y los datos se completan después. |
| 💾 **Respaldo** | Exporta e importa tu lista en JSON. |
| 🌗 **Tema claro y oscuro** | Sigue al del sistema o elige uno. |

---

## 📥 Instalación

Descarga el instalador de tu sistema desde la página de
**[Releases](https://github.com/Gasdcoder07/LeetMind/releases)**.

| Sistema | Archivo | Notas |
|---|---|---|
| 🐧 **Linux** | `.AppImage`, `.deb` o `.rpm` | El `.AppImage` no se instala: dale permiso de ejecución (`chmod +x LeetMinder*.AppImage`) y ábrelo. |
| 🍎 **macOS** (Apple Silicon e Intel) | `.dmg` | La app no está firmada por Apple. La primera vez: clic derecho sobre LeetMinder › *Abrir* › *Abrir*. |
| 🪟 **Windows** | `-setup.exe` o `.msi` | El `-setup.exe` no pide permisos de administrador. Si aparece SmartScreen: *Más información* › *Ejecutar de todas formas*. |
| 🧩 **Extensión** | `.zip` de Chrome y de Firefox | Están en la misma release. Ver [Extensión del navegador](#-extensión-del-navegador). |

> [!NOTE]
> **GNOME (Linux)** no muestra íconos de bandeja por defecto. Activa la extensión
> **AppIndicator and KStatusNotifierItem Support** (en Fedora ya viene instalada; actívala en la app *Extensiones*).

---

## 🚀 Cómo se usa

### 1. Agrega problemas

<img src="docs/assets/captura-agregar.png" alt="Diálogo «Nuevo problema» con los campos URL, prioridad y nota" width="420" align="right" />

Pulsa el botón **+** (o <kbd>Ctrl</kbd>+<kbd>N</kbd>) y pega cualquiera de estas formas:

- `https://leetcode.com/problems/two-sum/`
- `https://leetcode.com/problems/two-sum/description/`
- `two-sum`

Elige la prioridad, añade una nota si quieres y guarda. LeetMinder busca el resto de los datos en LeetCode.

Si no hay conexión, el problema se guarda con su *slug* y aparece el botón para reintentar; los datos también
se completan solos la próxima vez que abras la app.

<br clear="right" />

### 2. Organiza tu lista

- **Filtros**: Pendientes / Resueltos / Archivados, dificultad, prioridad y tag.
- **Orden**: por prioridad, más recientes o por dificultad.
- **Casilla**: marca un problema como resuelto (o vuelve a dejarlo pendiente).
- **Archivar**: quita de la vista lo que ya no te interesa sin borrarlo.
- **Eliminar**: aparece la opción **Deshacer** durante unos segundos, por si te equivocaste.
- **Abrir en LeetCode**: lleva al problema en tu navegador.

### 3. Conecta tu usuario de LeetCode

<img src="docs/assets/captura-ajustes.png" alt="Ajustes con el usuario de LeetCode y el intervalo de sincronización" width="420" align="right" />

Abre **Ajustes** (⚙️) y, en la pestaña **Usuario**, escribe tu **usuario de LeetCode** y elige cada cuánto sincronizar.
Cuando resuelvas en LeetCode un problema de tu lista, LeetMinder lo marcará como resuelto.
También puedes forzarlo con el botón de sincronizar.

Solo se leen tus envíos **públicos**: no hace falta contraseña ni iniciar sesión.

En **Recordatorios** activas el **recordatorio diario**, eliges la hora y cuántas sugerencias
(1 a 3) quieres. En **General** están **Arrancar al iniciar sesión**, la **extensión del navegador**
y el **respaldo**.

<br clear="right" />

### 4. Déjalo en la bandeja

Cerrar la ventana **no cierra la app**: sigue en la bandeja del sistema con el número de pendientes.
Desde el menú del ícono puedes abrirla, pedir la **sugerencia de hoy**, **sincronizar ahora** o **salir**.
Si no ves el ícono, vuelve a abrir LeetMinder y aparecerá la ventana.

### ⌨️ Atajos de teclado

| Atajo | Acción |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | Agregar un problema |
| <kbd>/</kbd> | Buscar por título o número |
| <kbd>J</kbd> / <kbd>K</kbd> (o <kbd>↓</kbd> / <kbd>↑</kbd>) | Siguiente / anterior |
| <kbd>X</kbd> | Marcar como resuelto |
| <kbd>Enter</kbd> | Abrir en LeetCode |
| <kbd>E</kbd> | Editar nota y prioridad |
| <kbd>A</kbd> | Archivar |
| <kbd>Supr</kbd> | Eliminar |
| <kbd>Esc</kbd> | Quitar la selección |

---

## 🧩 Extensión del navegador

Con la extensión aparece un botón en cada problema de leetcode.com para agregarlo a LeetMinder.
Funciona en Chrome (y navegadores basados en Chromium) y en Firefox.

1. **Instálala** desde los `.zip` de la [release](https://github.com/Gasdcoder07/LeetMind/releases):
   - **Chrome**: descomprime el `.zip`, abre `chrome://extensions`, activa el *Modo desarrollador* y pulsa *Cargar descomprimida*.
   - **Firefox / Zen**: abre `about:debugging#/runtime/this-firefox` › *Cargar complemento temporal* y elige el `manifest.json` (o el `.zip`).
2. **Empareja** la extensión con la app: en LeetMinder ve a **Ajustes › General › Extensión del navegador**, copia el
   token y pégalo en las opciones de la extensión.
3. **Listo**: abre cualquier problema en LeetCode y usa el botón.

Si la app está cerrada, la extensión ofrece **«Abrir LeetMinder y agregar»**: abre la app y agrega el problema
de una vez (el navegador te pedirá permiso para abrir el enlace `leetminder://`).

> [!TIP]
> La extensión solo habla con la app en tu propio equipo (`127.0.0.1`). Nada sale a internet salvo las consultas
> de LeetMinder a LeetCode.

---

## ❓ Preguntas frecuentes

<details>
<summary><b>¿Dónde se guardan mis datos?</b></summary>

En tu equipo, en una base de datos SQLite:

- **Linux**: `~/.local/share/com.leetminder.app/`
- **macOS**: `~/Library/Application Support/com.leetminder.app/`
- **Windows**: `%APPDATA%\com.leetminder.app\`

Ahí están `leetminder.db` (tus problemas) y `settings.json` (tus ajustes). No hay cuentas ni servidores propios.
</details>

<details>
<summary><b>¿Por qué un problema que resolví no se marcó solo?</b></summary>

- Revisa que tu usuario de LeetCode esté bien escrito en **Ajustes**.
- LeetCode solo muestra públicamente tus **últimos 20 envíos aceptados**. Si resolviste muchos problemas
  desde la última sincronización, algunos pueden quedar fuera: márcalos a mano.
- Solo cuentan los envíos **posteriores** a cuando agregaste el problema a la lista.
</details>

<details>
<summary><b>¿Cómo paso mi lista a otro equipo?</b></summary>

En **Ajustes › General › Respaldo**, usa **Exportar** para guardar un `.json` e **Importar** en el otro equipo.
La importación **fusiona**: agrega los problemas nuevos y completa los que ya tenías, sin borrar ni sobrescribir nada.
</details>

<details>
<summary><b>Cerré la ventana y la app sigue abierta.</b></summary>

Es intencional: queda en la bandeja para sincronizar y avisarte. Para salir del todo usa **Salir** en el menú del ícono.
</details>

<details>
<summary><b>La extensión dice que el token no es válido.</b></summary>

Si regeneraste el token en Ajustes, el anterior deja de funcionar. Copia el nuevo y pégalo otra vez en las opciones de la extensión.
</details>

---

## 🛠️ Desarrollo

LeetMinder está hecho con **[Tauri 2](https://tauri.app)** (backend en Rust) y **React 19 + TypeScript** (Vite),
con Tailwind v4 y componentes de shadcn/ui.

```text
src/          Frontend en React (UI, hooks de TanStack Query, helpers con tests)
src-tauri/    Backend en Rust: SQLite, cliente de LeetCode, sincronización, bandeja,
              notificaciones, API local para la extensión y deep link leetminder://
extension/    Extensión del navegador (WXT + React, MV3 para Chrome y Firefox)
docs/         Requisitos, pendientes y proceso de release
```

### Requisitos

- [Node.js](https://nodejs.org) 22 y [Rust](https://rustup.rs) estable.
- Dependencias del sistema de Tauri ([guía oficial](https://tauri.app/start/prerequisites/)). En Fedora:
  ```bash
  sudo dnf install webkit2gtk4.1-devel openssl-devel libappindicator-gtk3-devel librsvg2-devel
  ```

### Comandos

```bash
npm install
npm run tauri dev       # app en modo desarrollo
npm test                # tests de UI (Vitest)
npm run build           # chequeo de tipos (tsc) + build del frontend
npm run tauri build     # paquetes de la plataforma actual en src-tauri/target/release/bundle/

cd src-tauri && cargo test                       # tests de Rust (sin red)
cd src-tauri && cargo test -- --include-ignored  # + tests contra la API real de LeetCode
```

### Extensión

```bash
cd extension
npm install
npm run build           # Chrome  → .output/chrome-mv3
npm run build:firefox   # Firefox → .output/firefox-mv3
npm test
npm run check           # chequeo de tipos
```

Para cargarla sin empaquetar: en Chrome, *Cargar descomprimida* → `extension/.output/chrome-mv3`; en Firefox,
*Cargar complemento temporal* → `extension/.output/firefox-mv3/manifest.json`.

La extensión habla con la app por `http://127.0.0.1:27412`. Para probar el deep link a mano en Linux:

```bash
xdg-open 'leetminder://add?slug=two-sum&priority=2'
```

### Documentación

- [`docs/REQUISITOS.md`](docs/REQUISITOS.md): requisitos, modelo de datos y plan por fases.
- [`docs/PENDIENTES.md`](docs/PENDIENTES.md): lo que falta, incluidas las verificaciones manuales.
- [`docs/RELEASE.md`](docs/RELEASE.md): cómo se publica una versión.
- [`CLAUDE.md`](CLAUDE.md): resumen de la arquitectura.

### Estado

- [x] **Fase 1 – MVP**: agregar por URL/slug, lista con filtros y orden, resolver, notas, prioridades, archivar y eliminar.
- [x] **Fase 2 – Automatización**: sincronización por usuario, bandeja con contador, notificación diaria y autostart.
- [x] **Fase 3 – Extensión del navegador**: API local, extensión y deep link `leetminder://` (falta la verificación manual).
- [x] **Fase 4 – Pulido**: respaldo en JSON y releases para Linux, macOS y Windows (falta la verificación manual).

---

<div align="center">
<sub>LeetMinder no está afiliado a LeetCode.</sub>
</div>
