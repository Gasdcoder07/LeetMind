//! Tareas en segundo plano: metadatos pendientes, sincronización periódica (RF10)
//! y notificación diaria (RF13).

use crate::commands::{self, changed, AppState};
use crate::{notify, settings, sync};
use chrono::{Local, NaiveTime};
use std::time::Duration;
use tauri::{AppHandle, Manager};

/// Cada cuánto se mira si toca la notificación diaria.
const NOTIFY_TICK: Duration = Duration::from_secs(30);

pub fn spawn(app: AppHandle) {
    spawn_notifier(app.clone());
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();

        // Al arrancar, completa los metadatos que quedaron pendientes por falta de red (RNF3).
        if let Ok(n) = commands::retry_metadata_impl(&state).await {
            if n > 0 {
                changed(&app);
            }
        }

        // Sincroniza al arrancar y luego cada `syncIntervalMin`. Cambiar el usuario o el
        // intervalo en Ajustes despierta el bucle (y sincroniza en ese momento).
        loop {
            let settings = state.settings();
            if settings.username.is_some() {
                let _ = sync::run(&app).await;
            }
            let interval = Duration::from_secs(u64::from(settings.sync_interval_min) * 60);
            tokio::select! {
                _ = tokio::time::sleep(interval) => {}
                _ = state.wake_sync.notified() => {}
            }
        }
    });
}

fn spawn_notifier(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut last = settings::load_last_notified(&app);
        // El primer tick espera un poco: así la sincronización del arranque termina antes
        // y no se sugieren problemas que ya están resueltos.
        let mut tick = tokio::time::interval_at(tokio::time::Instant::now() + NOTIFY_TICK, NOTIFY_TICK);
        loop {
            tick.tick().await;
            let s = app.state::<AppState>().settings();
            let Some((h, m)) = settings::parse_hhmm(&s.notify_time) else { continue };
            let Some(time) = NaiveTime::from_hms_opt(h, m, 0) else { continue };
            let now = Local::now().naive_local();
            if !s.notify_enabled || !notify::should_notify(now, time, last) {
                continue;
            }

            // El día se marca aunque no haya pendientes: si no, agregar uno más tarde
            // dispararía la notificación de golpe.
            last = Some(now.date());
            if let Err(e) = settings::save_last_notified(&app, now.date()) {
                eprintln!("[notify] {e}");
            }
            let app = app.clone();
            match tauri::async_runtime::spawn_blocking(move || notify::show_suggestions(&app)).await {
                Ok(Err(e)) => eprintln!("[notify] {e}"),
                Err(e) => eprintln!("[notify] {e}"),
                Ok(Ok(_)) => {}
            }
        }
    });
}
