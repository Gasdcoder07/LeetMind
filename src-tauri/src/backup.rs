//! Respaldo de la lista en JSON (RF15).
//!
//! Exportar escribe todos los problemas con sus metadatos y tags. Importar **fusiona** por
//! slug, sin perder nada de lo que ya hay en la app:
//! - Un slug nuevo se agrega tal cual viene en el archivo (estado, fechas, nota, metadatos).
//! - Uno que ya existe conserva lo de la app y solo completa lo que le falta: la nota si está
//!   vacía, los metadatos si no los tiene, `added_at` si el del archivo es anterior, y pasa a
//!   resuelto si en la app está pendiente y en el archivo resuelto.
//!
//! El archivo se valida entero antes de tocar la base: si una entrada es inválida no se
//! importa nada.

use crate::db::{Problem, Tag, DIFFICULTIES, STATUSES};
use crate::error::AppError;
use crate::leetcode;
use serde::{Deserialize, Serialize};

/// Marca que identifica un respaldo de LeetMinder.
pub const APP: &str = "leetminder";
/// Versión del formato. Si cambia, `parse` debe seguir leyendo las anteriores.
pub const VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub app: String,
    pub version: u32,
    pub exported_at: i64,
    pub problems: Vec<BackupProblem>,
}

/// Un problema del respaldo: como `Problem`, sin el `id` de la base.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BackupProblem {
    pub slug: String,
    #[serde(default)]
    pub frontend_id: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub difficulty: Option<String>,
    #[serde(default)]
    pub is_paid: bool,
    #[serde(default = "default_priority")]
    pub priority: i64,
    #[serde(default = "default_status")]
    pub status: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    pub added_at: i64,
    #[serde(default)]
    pub solved_at: Option<i64>,
    #[serde(default)]
    pub metadata_ok: bool,
    #[serde(default)]
    pub tags: Vec<Tag>,
}

fn default_priority() -> i64 {
    1
}

fn default_status() -> String {
    "todo".into()
}

impl From<Problem> for BackupProblem {
    fn from(p: Problem) -> Self {
        Self {
            slug: p.slug,
            frontend_id: p.frontend_id,
            title: p.title,
            difficulty: p.difficulty,
            is_paid: p.is_paid,
            priority: p.priority,
            status: p.status,
            note: p.note,
            source: p.source,
            added_at: p.added_at,
            solved_at: p.solved_at,
            metadata_ok: p.metadata_ok,
            tags: p.tags,
        }
    }
}

/// Resultado de una importación, para avisar en la UI.
#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    /// Problemas nuevos.
    pub added: usize,
    /// Problemas que ya estaban y se completaron con datos del archivo.
    pub merged: usize,
    /// Problemas que ya estaban y no cambiaron.
    pub unchanged: usize,
}

pub fn build(problems: Vec<Problem>, exported_at: i64) -> Backup {
    let mut problems: Vec<BackupProblem> = problems.into_iter().map(Into::into).collect();
    problems.sort_by(|a, b| a.added_at.cmp(&b.added_at).then_with(|| a.slug.cmp(&b.slug)));
    Backup { app: APP.into(), version: VERSION, exported_at, problems }
}

/// Lee y valida un respaldo. Normaliza lo que se puede (slug en minúsculas, nota vacía,
/// `solved_at` de un pendiente) y rechaza el resto con un mensaje que nombra la entrada.
pub fn parse(json: &str) -> Result<Vec<BackupProblem>, AppError> {
    let backup: Backup = serde_json::from_str(json)
        .map_err(|e| AppError::Invalid(format!("El archivo no es un respaldo de LeetMinder válido: {e}")))?;
    if backup.app != APP {
        return Err(AppError::Invalid("El archivo no es un respaldo de LeetMinder.".into()));
    }
    if backup.version == 0 || backup.version > VERSION {
        return Err(AppError::Invalid(format!(
            "El respaldo es de una versión más nueva de LeetMinder (formato {}).",
            backup.version
        )));
    }

    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::with_capacity(backup.problems.len());
    for (i, mut p) in backup.problems.into_iter().enumerate() {
        let n = i + 1;
        let bad = |what: String| AppError::Invalid(format!("Entrada {n} del respaldo: {what}."));

        // Solo slugs tal cual (nada de URLs): `parse_slug` debe devolver lo mismo.
        let slug = p.slug.trim().to_lowercase();
        if leetcode::parse_slug(&slug).as_deref() != Some(slug.as_str()) {
            return Err(bad(format!("slug inválido «{}»", p.slug)));
        }
        if !seen.insert(slug.clone()) {
            return Err(bad(format!("«{slug}» está repetido")));
        }
        p.slug = slug;
        if !(0..=2).contains(&p.priority) {
            return Err(bad(format!("prioridad inválida {}", p.priority)));
        }
        if !STATUSES.contains(&p.status.as_str()) {
            return Err(bad(format!("estado inválido «{}»", p.status)));
        }
        if let Some(d) = &p.difficulty {
            if !DIFFICULTIES.contains(&d.as_str()) {
                return Err(bad(format!("dificultad inválida «{d}»")));
            }
        }
        p.note = p.note.map(|n| n.trim().to_string()).filter(|n| !n.is_empty());
        // Mismas reglas que `Db::update`: un pendiente no tiene fecha de resuelto y un
        // resuelto siempre la tiene.
        match p.status.as_str() {
            "todo" => p.solved_at = None,
            "solved" if p.solved_at.is_none() => p.solved_at = Some(p.added_at),
            _ => {}
        }
        // Sin título no hay metadatos que valga la pena conservar: se piden de nuevo a LeetCode.
        if p.title.is_none() {
            p.metadata_ok = false;
        }
        out.push(p);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;
    use crate::db::NewProblem;

    fn bp(slug: &str) -> BackupProblem {
        BackupProblem {
            slug: slug.into(),
            frontend_id: Some("1".into()),
            title: Some("Two Sum".into()),
            difficulty: Some("Easy".into()),
            is_paid: false,
            priority: 2,
            status: "solved".into(),
            note: Some("hash map".into()),
            source: Some("manual".into()),
            added_at: 1_000,
            solved_at: Some(2_000),
            metadata_ok: true,
            tags: vec![Tag { slug: "array".into(), name: "Array".into() }],
        }
    }

    fn json(problems: &[BackupProblem]) -> String {
        serde_json::to_string(&Backup { app: APP.into(), version: VERSION, exported_at: 0, problems: problems.to_vec() })
            .unwrap()
    }

    fn err(json: &str) -> String {
        match parse(json) {
            Err(AppError::Invalid(m)) => m,
            other => panic!("se esperaba Invalid, llegó {other:?}"),
        }
    }

    #[test]
    fn roundtrip_export_import() {
        let src = Db::open_in_memory().unwrap();
        src.import(&[bp("two-sum"), BackupProblem { slug: "lru-cache".into(), status: "todo".into(), solved_at: None, ..bp("") }])
            .unwrap();
        let backup = build(src.list(&Default::default()).unwrap(), 5);
        let text = serde_json::to_string_pretty(&backup).unwrap();

        let dst = Db::open_in_memory().unwrap();
        let summary = dst.import(&parse(&text).unwrap()).unwrap();
        assert_eq!(summary, ImportSummary { added: 2, merged: 0, unchanged: 0 });
        assert_eq!(build(dst.list(&Default::default()).unwrap(), 5).problems, backup.problems);

        // Importar lo mismo otra vez no cambia nada.
        assert_eq!(dst.import(&parse(&text).unwrap()).unwrap(), ImportSummary { added: 0, merged: 0, unchanged: 2 });
    }

    #[test]
    fn merge_keeps_app_data_and_fills_gaps() {
        let db = Db::open_in_memory().unwrap();
        // En la app: pendiente, sin metadatos ni nota, prioridad baja.
        let p = db
            .insert_problem(&NewProblem { slug: "two-sum".into(), priority: 0, note: None, source: "extension".into() })
            .unwrap();
        let summary = db.import(&[BackupProblem { added_at: p.added_at - 50, ..bp("two-sum") }]).unwrap();
        assert_eq!(summary, ImportSummary { added: 0, merged: 1, unchanged: 0 });

        let m = db.get_by_slug("two-sum").unwrap().unwrap();
        assert_eq!(m.id, p.id);
        assert_eq!(m.priority, 0, "la prioridad de la app se conserva");
        assert_eq!(m.source.as_deref(), Some("extension"));
        assert_eq!(m.note.as_deref(), Some("hash map"));
        assert_eq!(m.status, "solved");
        assert_eq!(m.solved_at, Some(2_000));
        assert_eq!(m.added_at, p.added_at - 50);
        assert!(m.metadata_ok);
        assert_eq!(m.title.as_deref(), Some("Two Sum"));
        assert_eq!(m.tags.len(), 1);
    }

    #[test]
    fn merge_never_overwrites() {
        let db = Db::open_in_memory().unwrap();
        db.import(&[bp("two-sum")]).unwrap();
        // El archivo trae otra nota, pendiente, otra prioridad y una fecha posterior.
        let other = BackupProblem {
            note: Some("otra".into()),
            status: "todo".into(),
            solved_at: None,
            priority: 0,
            added_at: 9_999,
            title: Some("Otro título".into()),
            ..bp("two-sum")
        };
        assert_eq!(db.import(&[other]).unwrap(), ImportSummary { added: 0, merged: 0, unchanged: 1 });
        let p = db.get_by_slug("two-sum").unwrap().unwrap();
        assert_eq!((p.note.as_deref(), p.status.as_str(), p.priority, p.added_at), (Some("hash map"), "solved", 2, 1_000));
        assert_eq!(p.title.as_deref(), Some("Two Sum"));
    }

    #[test]
    fn archived_in_app_stays_archived() {
        let db = Db::open_in_memory().unwrap();
        db.import(&[BackupProblem { status: "archived".into(), solved_at: None, ..bp("two-sum") }]).unwrap();
        db.import(&[bp("two-sum")]).unwrap();
        assert_eq!(db.get_by_slug("two-sum").unwrap().unwrap().status, "archived");
    }

    #[test]
    fn parse_normalizes() {
        let raw = r#"{"app":"leetminder","version":1,"exportedAt":0,"problems":[
            {"slug":" Two-Sum ","addedAt":10,"note":"  ","status":"solved"},
            {"slug":"lru-cache","addedAt":10,"solvedAt":50,"metadataOk":true}
        ]}"#;
        let v = parse(raw).unwrap();
        assert_eq!(v[0].slug, "two-sum");
        assert_eq!(v[0].note, None);
        assert_eq!(v[0].priority, 1);
        assert_eq!(v[0].solved_at, Some(10), "resuelto sin fecha usa la de agregado");
        assert_eq!(v[1].status, "todo");
        assert_eq!(v[1].solved_at, None, "un pendiente no tiene fecha de resuelto");
        assert!(!v[1].metadata_ok, "sin título se vuelven a pedir los metadatos");
    }

    #[test]
    fn parse_rejects_bad_files() {
        assert!(err("no es json").contains("no es un respaldo"));
        assert!(err(r#"{"app":"otra","version":1,"exportedAt":0,"problems":[]}"#).contains("no es un respaldo"));
        assert!(err(r#"{"app":"leetminder","version":99,"exportedAt":0,"problems":[]}"#).contains("más nueva"));
        assert!(err(&json(&[BackupProblem { slug: "https://leetcode.com/problems/two-sum/".into(), ..bp("") }]))
            .contains("Entrada 1"));
        assert!(err(&json(&[bp("two-sum"), bp("two-sum")])).contains("repetido"));
        assert!(err(&json(&[BackupProblem { priority: 7, ..bp("two-sum") }])).contains("prioridad"));
        assert!(err(&json(&[BackupProblem { status: "done".into(), ..bp("two-sum") }])).contains("estado"));
        assert!(err(&json(&[BackupProblem { difficulty: Some("Easyy".into()), ..bp("two-sum") }])).contains("dificultad"));
    }

    #[test]
    fn invalid_file_imports_nothing() {
        let db = Db::open_in_memory().unwrap();
        assert!(parse(&json(&[bp("two-sum"), BackupProblem { priority: 9, ..bp("lru-cache") }])).is_err());
        assert!(db.list(&Default::default()).unwrap().is_empty());
    }
}
