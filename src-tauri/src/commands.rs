//! Comandos Tauri (UI → Rust).

use crate::backup::{self, ImportSummary};
use crate::db::{Db, NewProblem, Problem, ProblemFilter, ProblemPatch, Tag};
use crate::error::AppError;
use crate::leetcode::{self, LeetCodeClient};
use crate::settings::{self, Settings};
use crate::sync::{self, SyncStatus};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, RwLock};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tokio::sync::Notify;

pub const PROBLEMS_CHANGED: &str = "problems-changed";

pub struct AppState {
    pub db: Db,
    pub leetcode: LeetCodeClient,
    pub settings: RwLock<Settings>,
    pub sync_status: Mutex<SyncStatus>,
    /// Una sola sincronización a la vez.
    pub sync_lock: tokio::sync::Mutex<()>,
    /// Despierta al scheduler cuando cambian el usuario o el intervalo.
    pub wake_sync: Notify,
    /// Token que exige `POST /problems` en la API local.
    pub pairing_token: RwLock<String>,
    /// La API local está escuchando (si el puerto estaba ocupado, no).
    pub server_listening: AtomicBool,
}

impl AppState {
    pub fn new(db: Db, leetcode: LeetCodeClient, settings: Settings, pairing_token: String) -> Self {
        Self {
            pairing_token: RwLock::new(pairing_token),
            server_listening: AtomicBool::new(false),
            db,
            leetcode,
            settings: RwLock::new(settings),
            sync_status: Mutex::new(SyncStatus::default()),
            sync_lock: tokio::sync::Mutex::new(()),
            wake_sync: Notify::new(),
        }
    }

    /// Copia de los ajustes actuales (no se debe retener el lock a través de un `.await`).
    pub fn settings(&self) -> Settings {
        self.settings.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub fn pairing_token(&self) -> String {
        self.pairing_token.read().unwrap_or_else(|e| e.into_inner()).clone()
    }
}

/// Avisa a la UI de que la lista cambió (extensión, sync, reintentos o la propia UI)
/// y refresca el contador de la bandeja.
pub fn changed(app: &AppHandle) {
    let _ = app.emit(PROBLEMS_CHANGED, ());
    crate::tray::update(app);
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddProblemInput {
    /// URL de LeetCode o slug.
    pub input: String,
    #[serde(default = "default_priority")]
    pub priority: i64,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
}

fn default_priority() -> i64 {
    1
}

/// Guarda un problema. Si LeetCode no responde se guarda solo con el slug (RNF3)
/// y los metadatos se reintentan después con `retry_metadata`.
pub async fn add_problem_impl(state: &AppState, input: AddProblemInput) -> Result<Problem, AppError> {
    let slug = leetcode::parse_slug(&input.input).ok_or_else(|| {
        AppError::Invalid("No reconozco esa URL. Usa leetcode.com/problems/<slug>/ o el slug.".into())
    })?;
    if state.db.get_by_slug(&slug)?.is_some() {
        return Err(AppError::Duplicate(slug));
    }

    let meta = match state.leetcode.question(&slug).await {
        Ok(Some(meta)) => Some(meta),
        Ok(None) => return Err(AppError::UnknownProblem(slug)),
        Err(e) => {
            eprintln!("[leetcode] sin metadatos para {slug}: {e}");
            None
        }
    };

    let source = match input.source.as_deref() {
        Some("extension") => "extension",
        _ => "manual",
    };
    let problem = state.db.insert_problem(&NewProblem {
        slug,
        priority: input.priority,
        note: input.note,
        source: source.into(),
    })?;
    match meta {
        Some(meta) => state.db.set_metadata(problem.id, &meta),
        None => Ok(problem),
    }
}

/// Reintenta los metadatos de los problemas guardados sin ellos. Devuelve cuántos se completaron.
pub async fn retry_metadata_impl(state: &AppState) -> Result<usize, AppError> {
    let mut fixed = 0;
    for (id, slug) in state.db.missing_metadata()? {
        match state.leetcode.question(&slug).await {
            Ok(Some(meta)) => {
                state.db.set_metadata(id, &meta)?;
                fixed += 1;
            }
            Ok(None) => eprintln!("[leetcode] «{slug}» no existe en LeetCode"),
            // Sin red: no tiene sentido seguir con el resto ahora.
            Err(e) => {
                eprintln!("[leetcode] reintento fallido para {slug}: {e}");
                break;
            }
        }
    }
    Ok(fixed)
}

#[tauri::command]
pub async fn add_problem(app: AppHandle, state: State<'_, AppState>, input: AddProblemInput) -> Result<Problem, AppError> {
    let p = add_problem_impl(&state, input).await?;
    changed(&app);
    Ok(p)
}

#[tauri::command]
pub fn list_problems(state: State<'_, AppState>, filter: Option<ProblemFilter>) -> Result<Vec<Problem>, AppError> {
    state.db.list(&filter.unwrap_or_default())
}

#[tauri::command]
pub fn list_tags(state: State<'_, AppState>) -> Result<Vec<Tag>, AppError> {
    state.db.list_tags()
}

#[tauri::command]
pub fn update_problem(app: AppHandle, state: State<'_, AppState>, id: i64, patch: ProblemPatch) -> Result<Problem, AppError> {
    let p = state.db.update(id, &patch)?;
    changed(&app);
    Ok(p)
}

#[tauri::command]
pub fn delete_problem(app: AppHandle, state: State<'_, AppState>, id: i64) -> Result<(), AppError> {
    state.db.delete(id)?;
    changed(&app);
    Ok(())
}

#[tauri::command]
pub async fn retry_metadata(app: AppHandle, state: State<'_, AppState>) -> Result<usize, AppError> {
    let n = retry_metadata_impl(&state).await?;
    if n > 0 {
        changed(&app);
    }
    Ok(n)
}

/// Respaldo de toda la lista en JSON (RF15). Devuelve el JSON y cuántos problemas lleva.
pub fn export_json_impl(state: &AppState) -> Result<(String, usize), AppError> {
    let backup = backup::build(state.db.list(&ProblemFilter::default())?, crate::db::now_secs());
    let json = serde_json::to_string_pretty(&backup)
        .map_err(|e| AppError::File(format!("no se pudo generar el respaldo: {e}")))?;
    Ok((json, backup.problems.len()))
}

/// Importa un respaldo fusionándolo con la lista (ver `backup`).
pub fn import_json_impl(state: &AppState, json: &str) -> Result<ImportSummary, AppError> {
    state.db.import(&backup::parse(json)?)
}

#[tauri::command]
pub fn export_json(state: State<'_, AppState>, path: String) -> Result<usize, AppError> {
    let (json, count) = export_json_impl(&state)?;
    std::fs::write(&path, json).map_err(|e| AppError::File(format!("no se pudo escribir {path}: {e}")))?;
    Ok(count)
}

#[tauri::command]
pub fn import_json(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<ImportSummary, AppError> {
    let json = std::fs::read_to_string(&path).map_err(|e| AppError::File(format!("no se pudo leer {path}: {e}")))?;
    let summary = import_json_impl(&state, &json)?;
    if summary.added + summary.merged > 0 {
        changed(&app);
        // Los que llegaron sin metadatos se piden ya a LeetCode, sin bloquear la importación.
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let state = app.state::<AppState>();
            if let Ok(n) = retry_metadata_impl(&state).await {
                if n > 0 {
                    changed(&app);
                }
            }
        });
    }
    Ok(summary)
}

/// Valida y aplica los ajustes nuevos. Devuelve los ajustes normalizados y si hay que
/// despertar al scheduler (cambió el usuario o el intervalo de sincronización).
pub fn update_settings_impl(state: &AppState, new: Settings) -> Result<(Settings, bool), AppError> {
    let new = new.normalized()?;
    let mut current = state.settings.write().unwrap_or_else(|e| e.into_inner());
    let wake = current.username != new.username || current.sync_interval_min != new.sync_interval_min;
    *current = new.clone();
    Ok((new, wake))
}

/// El autostart lo decide el sistema (`~/.config/autostart/LeetMinder.desktop`): si el
/// usuario lo borra a mano, los ajustes lo reflejan.
#[tauri::command]
pub fn get_settings(app: AppHandle, state: State<'_, AppState>) -> Settings {
    let s = state.settings();
    match app.autolaunch().is_enabled() {
        Ok(autostart) => Settings { autostart, ..s },
        Err(_) => s,
    }
}

/// Activa o desactiva el arranque con la sesión (RF14) si cambió.
fn apply_autostart(app: &AppHandle, enabled: bool) -> Result<(), AppError> {
    let launcher = app.autolaunch();
    let current = launcher.is_enabled().map_err(|e| AppError::Settings(e.to_string()))?;
    if current == enabled {
        return Ok(());
    }
    let result = if enabled { launcher.enable() } else { launcher.disable() };
    result.map_err(|e| AppError::Settings(format!("no se pudo cambiar el arranque automático: {e}")))
}

#[tauri::command]
pub fn update_settings(app: AppHandle, state: State<'_, AppState>, settings: Settings) -> Result<Settings, AppError> {
    let normalized = settings.normalized()?;
    apply_autostart(&app, normalized.autostart)?;
    // Primero se guarda en disco: si falla, los ajustes en memoria no cambian.
    settings::save(&app, &normalized)?;
    let (saved, wake) = update_settings_impl(&state, normalized)?;
    if wake {
        state.wake_sync.notify_one();
    }
    Ok(saved)
}

#[tauri::command]
pub async fn sync_now(app: AppHandle) -> Result<usize, AppError> {
    sync::run(&app).await
}

#[tauri::command]
pub fn get_sync_status(state: State<'_, AppState>) -> SyncStatus {
    state.sync_status.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

/// Datos para emparejar la extensión del navegador (se muestran en Ajustes).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingInfo {
    pub token: String,
    pub port: u16,
    pub listening: bool,
}

fn pairing_info(state: &AppState) -> PairingInfo {
    PairingInfo {
        token: state.pairing_token(),
        port: crate::server::PORT,
        listening: state.server_listening.load(Ordering::Relaxed),
    }
}

#[tauri::command]
pub fn get_pairing_info(state: State<'_, AppState>) -> PairingInfo {
    pairing_info(&state)
}

/// Crea un token nuevo: la extensión emparejada con el anterior deja de poder agregar.
#[tauri::command]
pub fn regenerate_token(app: AppHandle, state: State<'_, AppState>) -> Result<PairingInfo, AppError> {
    let token = settings::generate_token();
    // Primero se guarda en disco: si falla, sigue valiendo el anterior.
    settings::save_token(&app, &token)?;
    *state.pairing_token.write().unwrap_or_else(|e| e.into_inner()) = token;
    Ok(pairing_info(&state))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Cliente apuntando a un puerto cerrado: simula LeetCode caído.
    pub(crate) fn offline_state() -> AppState {
        AppState::new(
            Db::open_in_memory().unwrap(),
            LeetCodeClient::with_endpoint("http://127.0.0.1:9/graphql"),
            Settings::default(),
            "t".repeat(64),
        )
    }

    fn input(s: &str) -> AddProblemInput {
        AddProblemInput { input: s.into(), priority: 2, note: Some("ojo".into()), source: None }
    }

    #[tokio::test]
    async fn add_offline_saves_slug_only() {
        let state = offline_state();
        let p = add_problem_impl(&state, input("https://leetcode.com/problems/two-sum/description/")).await.unwrap();
        assert_eq!(p.slug, "two-sum");
        assert!(!p.metadata_ok);
        assert_eq!(p.priority, 2);
        assert_eq!(p.source.as_deref(), Some("manual"));
        // Sigue sin red: el reintento no completa nada, pero no falla.
        assert_eq!(retry_metadata_impl(&state).await.unwrap(), 0);
    }

    #[tokio::test]
    async fn add_rejects_invalid_and_duplicates() {
        let state = offline_state();
        assert!(matches!(add_problem_impl(&state, input("https://google.com")).await, Err(AppError::Invalid(_))));
        add_problem_impl(&state, input("two-sum")).await.unwrap();
        assert!(matches!(
            add_problem_impl(&state, input("leetcode.com/problems/two-sum")).await,
            Err(AppError::Duplicate(_))
        ));
    }

    #[tokio::test]
    async fn export_then_import_merges() {
        let state = offline_state();
        add_problem_impl(&state, input("two-sum")).await.unwrap();
        let (json, count) = export_json_impl(&state).unwrap();
        assert_eq!(count, 1);

        let other = offline_state();
        add_problem_impl(&other, input("lru-cache")).await.unwrap();
        let s = import_json_impl(&other, &json).unwrap();
        assert_eq!(s, ImportSummary { added: 1, merged: 0, unchanged: 0 });
        assert_eq!(other.db.list(&ProblemFilter::default()).unwrap().len(), 2);
        assert!(matches!(import_json_impl(&other, "{}"), Err(AppError::Invalid(_))));
    }

    #[test]
    fn update_settings_wakes_only_on_sync_changes() {
        let state = offline_state();
        let (s, wake) = update_settings_impl(&state, Settings { notify_time: "8:15".into(), ..Default::default() }).unwrap();
        assert_eq!(s.notify_time, "08:15");
        assert!(!wake);

        let (_, wake) = update_settings_impl(&state, Settings { username: Some(" yo ".into()), ..s.clone() }).unwrap();
        assert!(wake);
        assert_eq!(state.settings().username.as_deref(), Some("yo"));

        let (_, wake) = update_settings_impl(&state, Settings { sync_interval_min: 60, ..state.settings() }).unwrap();
        assert!(wake);

        // Inválido: no toca lo guardado.
        assert!(update_settings_impl(&state, Settings { notify_count: 9, ..state.settings() }).is_err());
        assert_eq!(state.settings().sync_interval_min, 60);
    }
}
