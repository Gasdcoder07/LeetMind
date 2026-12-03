# LeetMinder

Lista de pendientes de problemas de LeetCode para escritorio (Tauri 2 + React).
Requisitos y diseño: [`docs/REQUISITOS.md`](docs/REQUISITOS.md).

## Estado
- [x] **Fase 1 – MVP**: agregar por URL/slug con metadatos de GraphQL, lista con filtros y orden, marcar resuelto, editar nota/prioridad, archivar, eliminar, abrir en el navegador.
- [ ] Fase 2 – Automatización (sync por username, bandeja, notificación diaria, autostart)
- [ ] Fase 3 – Extensión del navegador
- [ ] Fase 4 – Pulido y empaquetado

## Desarrollo
Dependencias del sistema (Fedora): `webkit2gtk4.1-devel openssl-devel libappindicator-gtk3-devel librsvg2-devel`.

```bash
npm install
npm run tauri dev       # app en modo desarrollo
npm test                # tests de UI (Vitest)
cd src-tauri && cargo test                     # tests de Rust
cd src-tauri && cargo test -- --include-ignored  # + test contra la API real de LeetCode
```

La base de datos vive en `~/.local/share/com.leetminder.app/leetminder.db`.

Atajo: **Ctrl+N** abre el diálogo para agregar un problema.
