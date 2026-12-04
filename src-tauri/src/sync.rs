//! Sincronización por username (RF10, RF11): los pendientes que aparecen entre los envíos
//! aceptados recientes pasan a "resuelto".

use crate::commands::{changed, AppState};
use crate::db::now_secs;
use crate::error::AppError;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

pub const SYNC_STATUS: &str = "sync-status";

/// Estado de la última sincronización, para el indicador de la UI.
#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    pub running: bool,
    /// Última sincronización terminada (con o sin error), en segundos unix.
    pub last_at: Option<i64>,
    /// Último intento exitoso, en segundos unix.
    pub last_ok_at: Option<i64>,
    pub last_error: Option<String>,
    /// Problemas marcados como resueltos en la última sincronización exitosa.
    pub last_solved: usize,
}

/// Consulta los envíos aceptados del usuario configurado y marca los pendientes.
/// Devuelve cuántos problemas pasaron a resuelto.
pub async fn sync_impl(state: &AppState) -> Result<usize, AppError> {
    let username = state
        .settings()
        .username
        .ok_or_else(|| AppError::Invalid("Configura tu usuario de LeetCode en Ajustes para sincronizar.".into()))?;
    let subs = state
        .leetcode
        .recent_ac(&username)
        .await?
        .ok_or(AppError::UserNotFound(username))?;
    Ok(state.db.mark_solved_from_sync(&subs)?.len())
}

fn set_status(app: &AppHandle, f: impl FnOnce(&mut SyncStatus)) {
    let state = app.state::<AppState>();
    let status = {
        let mut s = state.sync_status.lock().unwrap_or_else(|e| e.into_inner());
        f(&mut s);
        s.clone()
    };
    let _ = app.emit(SYNC_STATUS, status);
}

/// Sincroniza actualizando el estado visible y avisando a la UI. Si ya hay una
/// sincronización en curso, espera a que termine antes de empezar otra.
pub async fn run(app: &AppHandle) -> Result<usize, AppError> {
    let state = app.state::<AppState>();
    let _guard = state.sync_lock.lock().await;
    set_status(app, |s| s.running = true);

    let result = sync_impl(&state).await;
    let now = now_secs();
    set_status(app, |s| {
        s.running = false;
        s.last_at = Some(now);
        match &result {
            Ok(n) => {
                s.last_ok_at = Some(now);
                s.last_error = None;
                s.last_solved = *n;
            }
            Err(e) => s.last_error = Some(e.to_string()),
        }
    });
    match &result {
        Ok(n) if *n > 0 => changed(app),
        Err(e) => eprintln!("[sync] {e}"),
        _ => {}
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::tests::offline_state;
    use crate::settings::Settings;

    #[tokio::test]
    async fn without_username_is_invalid() {
        let state = offline_state();
        assert!(matches!(sync_impl(&state).await, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn offline_is_network_error() {
        let state = offline_state();
        *state.settings.write().unwrap() = Settings { username: Some("yo".into()), ..Default::default() };
        assert!(matches!(sync_impl(&state).await, Err(AppError::Network(_))));
    }
}
