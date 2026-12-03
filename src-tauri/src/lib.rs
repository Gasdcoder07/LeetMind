mod commands;
mod db;
mod error;
mod leetcode;

use commands::AppState;
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = db::Db::open(&dir.join("leetminder.db"))?;
            app.manage(AppState { db, leetcode: leetcode::LeetCodeClient::new() });

            // Al arrancar, completa los metadatos que quedaron pendientes por falta de red.
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let state = handle.state::<AppState>();
                if let Ok(n) = commands::retry_metadata_impl(&state).await {
                    if n > 0 {
                        let _ = handle.emit(commands::PROBLEMS_CHANGED, ());
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::add_problem,
            commands::list_problems,
            commands::list_tags,
            commands::update_problem,
            commands::delete_problem,
            commands::retry_metadata,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar LeetMinder");
}
