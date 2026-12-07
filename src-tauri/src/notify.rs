//! Notificación diaria con los pendientes sugeridos (RF13).

use crate::commands::AppState;
use crate::db::Problem;
use crate::error::AppError;
use crate::tray;
use chrono::{NaiveDate, NaiveDateTime, NaiveTime};
use notify_rust::Notification;
use tauri::{AppHandle, Manager};

fn difficulty_label(d: &str) -> &str {
    match d {
        "Easy" => "Fácil",
        "Medium" => "Media",
        "Hard" => "Difícil",
        other => other,
    }
}

/// Cuerpo de la notificación: una línea por problema, «1. Two Sum · Fácil».
/// Los problemas sin metadatos (RNF3) se muestran por su slug.
pub fn suggestion_body(problems: &[Problem]) -> String {
    problems
        .iter()
        .enumerate()
        .map(|(i, p)| {
            let title = p.title.as_deref().unwrap_or(&p.slug);
            match p.difficulty.as_deref() {
                Some(d) => format!("{}. {title} · {}", i + 1, difficulty_label(d)),
                None => format!("{}. {title}", i + 1),
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// ¿Toca la notificación diaria? Sí, si ya pasó la hora configurada y hoy todavía no se
/// notificó. Si la app arranca después de la hora, avisa en ese momento.
pub fn should_notify(now: NaiveDateTime, notify_time: NaiveTime, last_date: Option<NaiveDate>) -> bool {
    now.time() >= notify_time && last_date != Some(now.date())
}

/// Notificación con los datos comunes de la app.
fn base() -> Notification {
    let mut n = Notification::new();
    n.appname("LeetMinder")
        // Linux: ícono del tema con el nombre del ejecutable (lo instalan el .deb y el .rpm).
        .auto_icon();
    // Windows: el instalador crea el acceso directo con este AUMID; sin él el aviso
    // sale a nombre de PowerShell.
    #[cfg(windows)]
    n.app_id("com.leetminder.app");
    n
}

/// Muestra la notificación con las sugerencias de hoy. Devuelve cuántos problemas
/// sugirió: sin pendientes no notifica y devuelve 0.
pub fn show_suggestions(app: &AppHandle) -> Result<usize, AppError> {
    let state = app.state::<AppState>();
    let n = usize::from(state.settings().notify_count);
    let problems = state.db.suggestions(n)?;
    if problems.is_empty() {
        return Ok(0);
    }

    let handle = base()
        .summary("Sugerencia de hoy")
        .body(&suggestion_body(&problems))
        // "default" es el clic en el cuerpo de la notificación.
        .action("default", "Abrir")
        .action("open", "Abrir")
        .show()
        .map_err(|e| AppError::Notify(e.to_string()))?;

    // `wait_for_action` bloquea hasta que se pulsa o se cierra la notificación.
    let app = app.clone();
    std::thread::spawn(move || {
        handle.wait_for_action(|action| {
            if matches!(action, "default" | "open") {
                tray::show_main(&app);
            }
        });
    });
    Ok(problems.len())
}

/// Aviso simple sin acciones (resultado de un deep link, por ejemplo).
pub fn show_message(summary: &str, body: &str) {
    let res = base().summary(summary).body(body).show();
    if let Err(e) = res {
        eprintln!("[notify] {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn problem(slug: &str, title: Option<&str>, difficulty: Option<&str>) -> Problem {
        Problem {
            id: 1,
            slug: slug.into(),
            frontend_id: None,
            title: title.map(Into::into),
            difficulty: difficulty.map(Into::into),
            is_paid: false,
            priority: 1,
            status: "todo".into(),
            note: None,
            source: None,
            added_at: 0,
            solved_at: None,
            metadata_ok: title.is_some(),
            tags: Vec::new(),
        }
    }

    #[test]
    fn body_lists_problems() {
        let body = suggestion_body(&[
            problem("two-sum", Some("Two Sum"), Some("Easy")),
            problem("lru-cache", Some("LRU Cache"), Some("Medium")),
            problem("sin-red", None, None),
        ]);
        assert_eq!(body, "1. Two Sum · Fácil\n2. LRU Cache · Media\n3. sin-red");
        assert_eq!(suggestion_body(&[]), "");
    }

    fn at(date: &str, time: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(&format!("{date} {time}"), "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn notifies_once_per_day_after_the_time() {
        let nine = NaiveTime::from_hms_opt(9, 0, 0).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 3).unwrap();
        let yesterday = today.pred_opt().unwrap();

        assert!(!should_notify(at("2026-12-03", "08:59"), nine, None));
        assert!(should_notify(at("2026-12-03", "09:00"), nine, None));
        assert!(should_notify(at("2026-12-03", "09:00"), nine, Some(yesterday)));
        // Ya avisó hoy: no repite, ni aunque se reinicie la app.
        assert!(!should_notify(at("2026-12-03", "15:00"), nine, Some(today)));
        // Arrancar tarde avisa igual.
        assert!(should_notify(at("2026-12-03", "23:59"), nine, Some(yesterday)));
        // Al día siguiente espera otra vez a la hora.
        assert!(!should_notify(at("2026-12-04", "08:00"), nine, Some(today)));
    }
}
