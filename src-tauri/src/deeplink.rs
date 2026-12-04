//! Deep link `leetminder://add?slug=…&priority=…&note=…` (Fase 3, etapa 3).
//! La extensión lo usa cuando la app está cerrada: el sistema la arranca (o, con
//! single-instance, reenvía el enlace a la instancia abierta) y el problema se agrega.
//! `extension/lib/deeplink.ts` construye estas URL: mantener ambos en sync.

use crate::commands::{self, AddProblemInput, AppState};
use crate::error::AppError;
use crate::leetcode;
use crate::notify;
use tauri::{AppHandle, Manager, Url};

pub const SCHEME: &str = "leetminder";

/// Convierte el enlace en la entrada de `add_problem_impl`. `None` si no es un `add` válido.
pub fn parse(url: &Url) -> Option<AddProblemInput> {
    if url.scheme() != SCHEME || url.host_str() != Some("add") {
        return None;
    }
    let mut slug = None;
    let mut priority = 1;
    let mut note = None;
    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "slug" => slug = leetcode::parse_slug(&value),
            "priority" => priority = value.parse().ok().filter(|p| (0..=2).contains(p)).unwrap_or(1),
            "note" => note = Some(value.trim().to_string()).filter(|n| !n.is_empty()),
            _ => {}
        }
    }
    Some(AddProblemInput { input: slug?, priority, note, source: Some("extension".into()) })
}

/// Procesa los enlaces recibidos: agrega cada problema y avisa con una notificación.
pub fn handle(app: &AppHandle, urls: Vec<Url>) {
    for url in urls {
        let Some(input) = parse(&url) else {
            notify::show_message("LeetMinder", "El enlace no es válido: falta un problema de LeetCode.");
            continue;
        };
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let state = app.state::<AppState>();
            match commands::add_problem_impl(&state, input).await {
                Ok(p) => {
                    commands::changed(&app);
                    let name = p.title.unwrap_or(p.slug);
                    notify::show_message("Agregado a LeetMinder", &name);
                }
                Err(AppError::Duplicate(slug)) => {
                    notify::show_message("LeetMinder", &format!("«{slug}» ya estaba en tu lista."));
                }
                Err(e) => notify::show_message("No se pudo agregar", &e.to_string()),
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parsed(s: &str) -> Option<AddProblemInput> {
        parse(&Url::parse(s).unwrap())
    }

    #[test]
    fn full_link() {
        let i = parsed("leetminder://add?slug=two-sum&priority=2&note=ojo%20aqu%C3%AD").unwrap();
        assert_eq!(i.input, "two-sum");
        assert_eq!(i.priority, 2);
        assert_eq!(i.note.as_deref(), Some("ojo aquí"));
        assert_eq!(i.source.as_deref(), Some("extension"));
    }

    #[test]
    fn defaults_and_bad_priority() {
        let i = parsed("leetminder://add?slug=Two-Sum").unwrap();
        assert_eq!(i.input, "two-sum");
        assert_eq!(i.priority, 1);
        assert_eq!(i.note, None);
        assert_eq!(parsed("leetminder://add?slug=two-sum&priority=7").unwrap().priority, 1);
        assert_eq!(parsed("leetminder://add?slug=two-sum&priority=x").unwrap().priority, 1);
        assert_eq!(parsed("leetminder://add?slug=two-sum&note=+%20+").unwrap().note, None);
    }

    #[test]
    fn accepts_problem_url_as_slug() {
        let i = parsed("leetminder://add?slug=https%3A%2F%2Fleetcode.com%2Fproblems%2Ftwo-sum%2F").unwrap();
        assert_eq!(i.input, "two-sum");
    }

    #[test]
    fn rejects_invalid() {
        assert!(parsed("leetminder://add").is_none());
        assert!(parsed("leetminder://add?slug=").is_none());
        assert!(parsed("leetminder://add?slug=..%2Fetc").is_none());
        assert!(parsed("leetminder://open?slug=two-sum").is_none());
        assert!(parsed("https://add?slug=two-sum").is_none());
    }
}
