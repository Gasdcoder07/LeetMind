# LeetMinder — Flujo de release

Hay dos workflows de GitHub Actions en `.github/workflows/`:

- **`ci.yml`** (push a `master`, PR y manual): en Linux (Ubuntu 22.04), macOS y Windows corre `npm test`,
  `npm run build` y `cargo test`. Aparte, la extensión corre `npm test` y `npm run check`. Es la prueba de que
  la app compila y pasa los tests en las tres plataformas.
- **`release.yml`** (tag `v*` o manual): genera los instaladores y deja la release en **borrador**.

## Qué se publica

| Plataforma | Archivos |
|---|---|
| Linux (x86_64) | `.AppImage`, `.deb`, `.rpm` |
| macOS universal (Apple Silicon + Intel) | `.dmg`, `.app.tar.gz` |
| Windows (x64) | `-setup.exe` (NSIS, sin admin), `.msi` |
| Extensión | `…-chrome.zip`, `…-firefox.zip`, `…-sources.zip` (fuentes, las pide AMO) |

## Pasos

1. **Subir la versión** (la misma en los tres archivos; `tauri.conf.json` la toma de `package.json`):
   - `package.json`
   - `src-tauri/Cargo.toml` (y luego `cd src-tauri && cargo check` para actualizar `Cargo.lock`)
   - `extension/package.json`

   Usar versiones `X.Y.Z` simples: el `.msi` de Windows no acepta sufijos de texto como `-rc.1`.
2. **Commit y tag**:
   ```bash
   git commit -am "chore: release v0.2.0"
   git tag v0.2.0
   git push && git push --tags
   ```
3. **Actions** (pestaña *Actions* › *Release*):
   1. `create-release` comprueba que las tres versiones coinciden con el tag (si no, falla sin compilar nada)
      y crea la release en borrador con notas generadas a partir de los commits/PR.
   2. En paralelo: `build` (Linux, macOS universal, Windows) sube los instaladores, y `extension` sube los zips.
      Tarda unos 15–25 minutos; macOS universal es el más lento porque compila dos arquitecturas.
4. **Revisar el borrador** en *Releases*: que estén todos los archivos, editar las notas, probar al menos un
   instalador y pulsar **Publish release**.

También se puede lanzar a mano: *Actions* › *Release* › *Run workflow*, con el tag (si no existe, se crea sobre
el commit de la rama elegida).

### Si algo falla
```bash
gh release delete v0.2.0 --cleanup-tag --yes   # borra el borrador y el tag remoto
git tag -d v0.2.0                              # y el tag local
```
Corregir, hacer commit y repetir desde el paso 2. Si solo falló una plataforma, *Re-run failed jobs*
vuelve a subir sus archivos a la misma release.

## Firma de código (pendiente)

Sin firma, los instaladores funcionan pero el sistema avisa:

- **macOS**: la app va firmada ad-hoc (`bundle.macOS.signingIdentity = "-"`), así que no sale «está dañada», pero
  sí «desarrollador no identificado». Primera vez: clic derecho sobre LeetMinder › *Abrir* › *Abrir*
  (o *Ajustes del Sistema › Privacidad y seguridad › Abrir igualmente*).
- **Windows**: SmartScreen muestra «Windows protegió su PC» › *Más información* › *Ejecutar de todas formas*.

Para firmar:
- **macOS** (cuenta de Apple Developer): exportar el certificado *Developer ID Application* como `.p12`, guardarlo
  en base64 en el secret `APPLE_CERTIFICATE`, junto con `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`,
  `APPLE_ID`, `APPLE_PASSWORD` (contraseña de app) y `APPLE_TEAM_ID`, y descomentar ese bloque `env` en
  `release.yml`. `tauri-action` firma y notariza solo.
- **Windows**: con un certificado de firma de código, importarlo en un paso previo y configurar
  `bundle.windows.certificateThumbprint` (o `signCommand` para firmar en la nube) en `tauri.conf.json`.
