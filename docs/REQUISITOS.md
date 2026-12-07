# LeetMinder — Requisitos y Stack

## Contexto
Mientras navegas por LeetCode ves problemas que quieres resolver, pero con el tiempo se te olvidan. LeetMinder es una app de escritorio (Linux/GNOME primero; Tauri también compila para Windows y macOS) que guarda esos problemas en una lista de pendientes y la automatiza lo más posible:
- Captura con un clic desde leetcode.com, mediante una extensión del navegador.
- Datos rellenados solos (título, dificultad, tags) desde la API GraphQL de LeetCode.
- Marcado automático de "resuelto" leyendo tus envíos aceptados (con tu username, sin iniciar sesión).
- Recordatorio diario y un ícono en la bandeja del sistema.

El directorio del proyecto está vacío. En la máquina ya están Node 22 y Rust 1.100.

---

## Requisitos funcionales (RF)

**Captura**
- RF1. Agregar un problema pegando su URL (`leetcode.com/problems/<slug>/...`) o solo el slug. La app extrae el slug y llama a GraphQL `question(titleSlug)`, que devuelve `questionFrontendId, title, titleSlug, difficulty, topicTags, isPaidOnly`.
- RF2. Extensión de navegador (Chrome y Firefox, MV3): un botón en las páginas `leetcode.com/problems/*` y en el ícono de la barra que manda el slug a la app de escritorio. Avisa si el problema ya estaba guardado.
- RF3. Al guardar desde cualquier lado se puede poner prioridad (baja/media/alta) y una nota opcional.
- RF4. No se guardan duplicados: el slug es único.

**Gestión del TO-DO**
- RF5. Lista con filtros por estado (pendiente / resuelto / archivado), dificultad, tag y prioridad. Búsqueda por título o número.
- RF6. Orden por prioridad, fecha de agregado o dificultad.
- RF7. Marcar como resuelto o pendiente a mano, editar la nota y la prioridad, archivar y eliminar.
- RF8. Abrir el problema en el navegador con un clic.
- RF9. Estadísticas básicas: pendientes por dificultad y resueltos esta semana.

**Sincronización automática**
- RF10. En Ajustes pones tu username de LeetCode. Cada N minutos (30 por defecto) y al arrancar, la app consulta `recentAcSubmissionList(username, limit: 20)`. Cada pendiente cuyo slug aparezca ahí pasa a "resuelto", con la fecha del envío.
- RF11. Botón "Sincronizar ahora" e indicador de la última sincronización y de errores.

**Recordatorios**
- RF12. Ícono en la bandeja con el número de pendientes. Su menú tiene: Abrir, Sugerencia de hoy, Sincronizar y Salir. Cerrar la ventana minimiza a la bandeja.
- RF13. Notificación diaria a una hora configurable con 1 a 3 problemas sugeridos. Se priorizan por prioridad y luego por antigüedad. Hacer clic abre la app.
- RF14. Opción para que la app arranque al iniciar sesión.

**Datos**
- RF15. Exportar e importar la lista en JSON, como respaldo. Importar fusiona por slug: agrega los nuevos y, en los que ya existen, solo completa lo que falta (nota vacía, metadatos, fecha de agregado anterior, pendiente → resuelto); nunca sobrescribe.

## Requisitos no funcionales (RNF)
- RNF1. Funciona sin conexión: todo vive en SQLite local y solo la captura y la sincronización necesitan red.
- RNF2. Liviana: binario de menos de 15 MB y poca RAM en segundo plano.
- RNF3. La API de LeetCode no es oficial, así que va aislada en un solo módulo (`leetcode.rs`). Si falla, la app sigue funcionando: el problema se guarda solo con el slug y se reintenta después.
- RNF4. Servidor local solo en `127.0.0.1`, con un token de emparejamiento entre la extensión y la app.
- RNF5. Privacidad: no hay cuentas ni nube. Solo se guarda el username público.

---

## Stack

| Capa | Elección |
|---|---|
| Desktop shell | **Tauri 2** |
| Frontend | **React 19 + TypeScript + Vite**, **Tailwind CSS**, **shadcn/ui**, **TanStack Query** (estado de los datos) |
| Backend (Rust) | `rusqlite` (bundled) + migraciones con `rusqlite_migration`, `reqwest` (GraphQL), `tokio` (sync periódico y scheduler), `axum` (servidor local para la extensión), `serde` |
| Plugins Tauri | `tray-icon` (core), `tauri-plugin-notification`, `tauri-plugin-autostart`, `tauri-plugin-opener`, `tauri-plugin-single-instance`, `tauri-plugin-store` (ajustes) |
| Extensión | TypeScript + **WXT** (un solo código para Chrome y Firefox, MV3) |
| Tests | `cargo test` (parser de slugs, repo SQLite, lógica de sync) + **Vitest** (UI) |
| Gestor de paquetes | `npm` (ya está instalado) |

### Por qué Tauri y no Electron
Tauri da bandeja, notificaciones y autostart nativos, y el binario pesa unas 10 veces menos. Además, Rust se encarga del trabajo en segundo plano (sincronización, servidor local) sin tener que mantener un Node escondido.

---

## Arquitectura

```
[Extensión navegador] --POST /problems {slug, priority, note}--> [axum 127.0.0.1:27412 + token]
                                                                      |
[UI React] <--tauri invoke/events--> [Core Rust] --> SQLite (app_data_dir/leetminder.db)
                                         |
                                         +--> leetcode.rs --> https://leetcode.com/graphql
                                         +--> scheduler: sync cada 30 min, notificación diaria
                                         +--> tray icon
```

### Modelo de datos (SQLite)
```sql
problems(
  id INTEGER PK, slug TEXT UNIQUE NOT NULL, frontend_id TEXT, title TEXT,
  difficulty TEXT CHECK(difficulty IN ('Easy','Medium','Hard')), is_paid INTEGER,
  priority INTEGER DEFAULT 1,        -- 0 baja, 1 media, 2 alta
  status TEXT DEFAULT 'todo',        -- todo | solved | archived
  note TEXT, source TEXT,            -- manual | extension
  added_at INTEGER, solved_at INTEGER, metadata_ok INTEGER DEFAULT 0
)
tags(id INTEGER PK, slug TEXT UNIQUE, name TEXT)
problem_tags(problem_id, tag_id, PRIMARY KEY(problem_id, tag_id))
```
Los ajustes (username, intervalo de sync, hora de la notificación, token, autostart) van en `tauri-plugin-store`.

### API local para la extensión
- `GET /health`: la extensión lo usa para saber si la app está abierta.
- `GET /problems/:slug`: devuelve `{exists, status}`.
- `POST /problems` con `Authorization: Bearer <token>`.
- CORS solo para los orígenes `chrome-extension://` y `moz-extension://`.
- Si la app está cerrada, la extensión ofrece abrirla con el deep link `leetminder://add?slug=...` (`tauri-plugin-deep-link`).

### Comandos Tauri (UI → Rust)
`list_problems(filter)`, `add_problem(input)`, `update_problem(id, patch)`, `delete_problem(id)`, `sync_now()`, `export_json(path)`, `import_json(path)`. Las estadísticas se calculan en el frontend (`src/lib/stats.ts`), sin comando `get_stats()`. Rust emite el evento `problems-changed` para que la UI se refresque cuando la extensión o la sincronización cambian algo.

---

## Estructura del proyecto
```
LeetMinder/
├── src/                      # React UI
│   ├── components/ (ProblemList, AddProblemDialog, Filters, StatsBar, Settings)
│   ├── lib/api.ts            # wrappers de invoke()
│   └── App.tsx
├── src-tauri/
│   ├── src/
│   │   ├── main.rs / lib.rs  # setup, plugins, tray
│   │   ├── db.rs             # conexión + migraciones + repositorio
│   │   ├── leetcode.rs       # cliente GraphQL (question, recentAcSubmissionList)
│   │   ├── sync.rs           # lógica de auto-resolver
│   │   ├── scheduler.rs      # intervalos + notificación diaria
│   │   ├── server.rs         # axum para la extensión
│   │   └── commands.rs       # #[tauri::command]
│   └── tauri.conf.json
├── extension/                # WXT (Chrome + Firefox)
└── README.md
```

---

## Fases
1. **MVP**: scaffold de Tauri, SQLite, agregar por URL con metadatos de GraphQL, lista con filtros, marcar resuelto a mano, abrir en el navegador.
2. **Automatización**: sincronización por username, bandeja del sistema, notificación diaria, autostart.
3. **Extensión**: servidor axum + token, extensión WXT, deep link de respaldo.
4. **Pulido**: estadísticas, exportar e importar, empaquetado (`.AppImage`, `.rpm` para Fedora y `.deb`).

## Riesgos
- **La API GraphQL de LeetCode no es oficial.** Puede pedir los headers `Referer` y `User-Agent`, tener límites de peticiones o cambiar sin aviso. Se mitiga aislando el cliente, con reintentos y guardando el problema aunque fallen los metadatos.
- **`recentAcSubmissionList` solo devuelve los últimos 20 envíos aceptados.** Si resuelves más de 20 entre dos sincronizaciones, algunos no se marcan solos. Sincronizar cada 30 min y al arrancar lo cubre casi siempre, y queda el marcado manual.
- **Bandeja en GNOME.** GNOME necesita la extensión "AppIndicator" para mostrar íconos de bandeja. Fedora la trae, pero hay que documentarlo.

## Verificación
- `cargo test`: parser de slugs (URLs con `/description/`, `/solutions/`, query strings), repositorio SQLite y sincronización con respuestas GraphQL simuladas.
- `npm run tauri dev`: agregar `https://leetcode.com/problems/two-sum/` y comprobar que aparece "1. Two Sum · Easy · Array, Hash Table".
- Sync: poner tu username, resolver un problema que esté en la lista, pulsar "Sincronizar ahora" y comprobar que pasa a resuelto.
- Extensión: cargarla sin empaquetar en Chrome, abrir un problema, pulsar "Guardar" y comprobar que aparece en la app al instante.
- Bajar la hora de la notificación a 1 minuto en el futuro y comprobar que llega. Comprobar el menú de la bandeja.
