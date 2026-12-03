//! Comandos Tauri (UI → Rust).

use crate::db::{Db, NewProblem, Problem, ProblemFilter, ProblemPatch, Tag};
use crate::error::AppError;
use crate::leetcode::{self, LeetCodeClient};
use serde::Deserialize;
use tauri::{AppHandle, Emitter, State};

pub const PROBLEMS_CHANGED: &str = "problems-changed";

pub struct AppState {
    pub db: Db,
    pub leetcode: LeetCodeClient,
}

fn notify_changed(app: &AppHandle) {
    let _ = app.emit(PROBLEMS_CHANGED, ());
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
    notify_changed(&app);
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
    notify_changed(&app);
    Ok(p)
}

#[tauri::command]
pub fn delete_problem(app: AppHandle, state: State<'_, AppState>, id: i64) -> Result<(), AppError> {
    state.db.delete(id)?;
    notify_changed(&app);
    Ok(())
}

#[tauri::command]
pub async fn retry_metadata(app: AppHandle, state: State<'_, AppState>) -> Result<usize, AppError> {
    let n = retry_metadata_impl(&state).await?;
    if n > 0 {
        notify_changed(&app);
    }
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Cliente apuntando a un puerto cerrado: simula LeetCode caído.
    fn offline_state() -> AppState {
        AppState { db: Db::open_in_memory().unwrap(), leetcode: LeetCodeClient::with_endpoint("http://127.0.0.1:9/graphql") }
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
}
