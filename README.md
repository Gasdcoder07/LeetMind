# LeetMinder

Lista de pendientes de problemas de LeetCode para escritorio (Tauri 2 + React).
Requisitos y diseño: [`docs/REQUISITOS.md`](docs/REQUISITOS.md).

## Estado
- [x] **Fase 1 – MVP**: agregar por URL/slug con metadatos de GraphQL, lista con filtros y orden, marcar resuelto, editar nota/prioridad, archivar, eliminar, abrir en el navegador.
- [x] **Fase 2 – Automatización**: sincronización por username (los pendientes resueltos en LeetCode se marcan solos), ícono en la bandeja con contador, notificación diaria con sugerencias y arranque con la sesión.
- [x] Fase 3 – Extensión del navegador: API local, extensión y deep link `leetminder://` (falta la verificación manual).
- [x] Fase 4 – Pulido: exportar e importar la lista en JSON (Ajustes › General › Respaldo) y releases para Linux, macOS y Windows con GitHub Actions (falta la verificación manual).

## Instalación
Los instaladores están en [Releases](https://github.com/Gasdcoder07/LeetMind/releases):

- **Linux**: `.AppImage` (`chmod +x` y ejecutar), `.deb` o `.rpm`.
- **macOS** (Apple Silicon e Intel): `.dmg`. La app no está firmada con un certificado de Apple: la primera vez,
  clic derecho sobre LeetMinder › *Abrir* › *Abrir*.
- **Windows**: `-setup.exe` (no pide permisos de administrador) o `.msi`. Si aparece SmartScreen:
  *Más información* › *Ejecutar de todas formas*.
- **Extensión**: los `.zip` de Chrome y Firefox de la misma release.

Cómo se genera una release: [`docs/RELEASE.md`](docs/RELEASE.md).

## Desarrollo
Dependencias del sistema (Fedora): `webkit2gtk4.1-devel openssl-devel libappindicator-gtk3-devel librsvg2-devel`.

```bash
npm install
npm run tauri dev       # app en modo desarrollo
npm test                # tests de UI (Vitest)
cd src-tauri && cargo test                     # tests de Rust
cd src-tauri && cargo test -- --include-ignored  # + test contra la API real de LeetCode
npm run tauri build     # paquetes de la plataforma actual en src-tauri/target/release/bundle/
```

La base de datos vive en `~/.local/share/com.leetminder.app/leetminder.db`.

### Extensión del navegador
Está en `extension/` (WXT, MV3, Chrome y Firefox) y habla con la app por `http://127.0.0.1:27412`.

```bash
cd extension
npm install
npm run build           # Chrome  → .output/chrome-mv3
npm run build:firefox   # Firefox → .output/firefox-mv3
npm test
```

- **Chrome**: `chrome://extensions` → Modo desarrollador → *Cargar descomprimida* → `extension/.output/chrome-mv3`.
- **Firefox / Zen**: `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal* → `extension/.output/firefox-mv3/manifest.json`.

Luego copia el token desde **Ajustes → Extensión del navegador** en la app y pégalo en las opciones de la extensión.

Si la app está cerrada, la extensión ofrece «Abrir LeetMinder y agregar»: usa el enlace `leetminder://add?slug=…`, que arranca la app y agrega el problema. Para probarlo a mano: `xdg-open 'leetminder://add?slug=two-sum&priority=2'`.

### Bandeja del sistema en GNOME
GNOME no muestra íconos de bandeja por defecto: instala la extensión
**AppIndicator and KStatusNotifierItem Support** (en Fedora viene incluida; actívala en *Extensiones*).
Cerrar la ventana la oculta en la bandeja; para salir usa **Salir** en el menú del ícono.
Si no ves el ícono, volver a lanzar LeetMinder muestra la ventana oculta.

Atajo: **Ctrl+N** abre el diálogo para agregar un problema.
