mod backup;
mod commands;
mod db;
mod deeplink;
mod error;
mod leetcode;
mod notify;
mod scheduler;
mod server;
mod settings;
mod sync;
mod tray;

use commands::AppState;
use tauri::{Manager, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;

/// Argumento con el que el autostart lanza la app (RF14): arranca oculta en la bandeja.
pub const MINIMIZED_ARG: &str = "--minimized";

fn starts_minimized(mut args: impl Iterator<Item = String>) -> bool {
    args.any(|a| a == MINIMIZED_ARG)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Debe ir primero: si la app ya está abierta, relanzarla solo muestra la ventana.
        // Con la feature `deep-link`, el enlace de la segunda instancia llega a `on_open_url`.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| tray::show_main(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_autostart::Builder::new().arg(MINIMIZED_ARG).build())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = db::Db::open(&dir.join("leetminder.db"))?;
            let settings = settings::load(app.handle());
            let token = settings::load_or_create_token(app.handle());
            app.manage(AppState::new(db, leetcode::LeetCodeClient::new(), settings, token));

            // Deep link `leetminder://add` (Fase 3). En Linux el `.deb`/`.rpm` registran el esquema en
            // su `.desktop`; `register_all` lo hace para el AppImage y `tauri dev`.
            #[cfg(any(target_os = "linux", windows))]
            if let Err(e) = app.deep_link().register_all() {
                eprintln!("[deep-link] no se pudo registrar el esquema: {e}");
            }
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |e| deeplink::handle(&handle, e.urls()));
            // Arranque en frío: la app se abrió desde el enlace.
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                deeplink::handle(app.handle(), urls);
            }

            tray::setup(app.handle())?;
            tray::update(app.handle());

            // La ventana nace oculta (`tauri.conf.json`); se muestra salvo al arrancar con la sesión.
            if !starts_minimized(std::env::args().skip(1)) {
                tray::show_main(app.handle());
            }

            // Metadatos pendientes y sincronización periódica.
            scheduler::spawn(app.handle().clone());
            // API local para la extensión del navegador (Fase 3).
            server::spawn(app.handle().clone());
            Ok(())
        })
        // Cerrar la ventana la oculta en la bandeja (RF12); «Salir» del menú cierra la app.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::add_problem,
            commands::list_problems,
            commands::list_tags,
            commands::update_problem,
            commands::delete_problem,
            commands::retry_metadata,
            commands::get_settings,
            commands::update_settings,
            commands::sync_now,
            commands::get_sync_status,
            commands::get_pairing_info,
            commands::regenerate_token,
            commands::export_json,
            commands::import_json,
        ])
        .build(tauri::generate_context!())
        .expect("error al iniciar LeetMinder")
        .run(|_app, _event| {
            // macOS: al pulsar el ícono del Dock con la ventana oculta, se vuelve a mostrar.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                tray::show_main(_app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn minimized_flag() {
        let args = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>().into_iter();
        assert!(starts_minimized(args(&["--minimized"])));
        assert!(!starts_minimized(args(&[])));
        assert!(!starts_minimized(args(&["--otra"])));
    }
}
