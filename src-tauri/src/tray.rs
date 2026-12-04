//! Ícono en la bandeja del sistema (RF12): contador de pendientes y menú
//! Abrir / Sugerencia de hoy / Sincronizar ahora / Salir.

use crate::commands::AppState;
use crate::{notify, sync};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, Wry};

const TRAY_ID: &str = "main";

/// Ítem informativo «N pendientes», que se actualiza con cada cambio.
pub struct TrayState {
    count_item: MenuItem<Wry>,
}

fn pending_label(n: i64) -> String {
    match n {
        0 => "Sin pendientes".into(),
        1 => "1 pendiente".into(),
        n => format!("{n} pendientes"),
    }
}

/// Muestra y enfoca la ventana principal (desde la bandeja o al relanzar la app).
pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let count_item = MenuItem::with_id(app, "count", pending_label(0), false, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &count_item,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "open", "Abrir", true, None::<&str>)?,
            &MenuItem::with_id(app, "suggest", "Sugerencia de hoy", true, None::<&str>)?,
            &MenuItem::with_id(app, "sync", "Sincronizar ahora", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("LeetMinder")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main(app),
            "suggest" => {
                let app = app.clone();
                tauri::async_runtime::spawn_blocking(move || match notify::show_suggestions(&app) {
                    Ok(n) if n > 0 => {}
                    // Sin pendientes (o sin servidor de notificaciones): se abre la app.
                    Ok(_) => show_main(&app),
                    Err(e) => {
                        eprintln!("[notify] {e}");
                        show_main(&app);
                    }
                });
            }
            "sync" => {
                if app.state::<AppState>().settings().username.is_none() {
                    // Sin usuario no hay nada que sincronizar: se abre la app para configurarlo.
                    show_main(app);
                } else {
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = sync::run(&app).await;
                    });
                }
            }
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;

    app.manage(TrayState { count_item });
    Ok(())
}

/// Refresca el contador de pendientes del ícono y del menú.
pub fn update(app: &AppHandle) {
    let (Some(tray), Some(ts)) = (app.tray_by_id(TRAY_ID), app.try_state::<TrayState>()) else {
        return;
    };
    let n = match app.state::<AppState>().db.count_todo() {
        Ok(n) => n,
        Err(e) => {
            eprintln!("[tray] no se pudo contar los pendientes: {e}");
            return;
        }
    };
    let label = pending_label(n);
    let _ = ts.count_item.set_text(&label);
    // En Linux (AppIndicator) el título se muestra como etiqueta junto al ícono.
    let _ = tray.set_title(if n > 0 { Some(n.to_string()) } else { None });
    let _ = tray.set_tooltip(Some(format!("LeetMinder · {label}")));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels() {
        assert_eq!(pending_label(0), "Sin pendientes");
        assert_eq!(pending_label(1), "1 pendiente");
        assert_eq!(pending_label(7), "7 pendientes");
    }
}
