//! Conexión SQLite, migraciones y repositorio de problemas.

use crate::backup::{BackupProblem, ImportSummary};
use crate::error::AppError;
use crate::leetcode::{AcSubmission, QuestionMeta};
use rusqlite::{params, params_from_iter, types::Value, Connection, OptionalExtension};
use rusqlite_migration::{Migrations, M};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

fn migrations() -> Migrations<'static> {
    Migrations::new(vec![M::up(
        r#"
        CREATE TABLE problems (
            id          INTEGER PRIMARY KEY,
            slug        TEXT UNIQUE NOT NULL,
            frontend_id TEXT,
            title       TEXT,
            difficulty  TEXT CHECK (difficulty IN ('Easy','Medium','Hard')),
            is_paid     INTEGER,
            priority    INTEGER NOT NULL DEFAULT 1 CHECK (priority IN (0,1,2)),
            status      TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','solved','archived')),
            note        TEXT,
            source      TEXT,
            added_at    INTEGER NOT NULL,
            solved_at   INTEGER,
            metadata_ok INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE tags (
            id   INTEGER PRIMARY KEY,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL
        );
        CREATE TABLE problem_tags (
            problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
            tag_id     INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (problem_id, tag_id)
        );
        CREATE INDEX idx_problems_status ON problems(status);
        "#,
    )])
}

pub fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Tag {
    pub slug: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    pub id: i64,
    pub slug: String,
    pub frontend_id: Option<String>,
    pub title: Option<String>,
    pub difficulty: Option<String>,
    pub is_paid: bool,
    pub priority: i64,
    pub status: String,
    pub note: Option<String>,
    pub source: Option<String>,
    pub added_at: i64,
    pub solved_at: Option<i64>,
    pub metadata_ok: bool,
    pub tags: Vec<Tag>,
}

#[derive(Debug, Clone)]
pub struct NewProblem {
    pub slug: String,
    pub priority: i64,
    pub note: Option<String>,
    pub source: String,
}

#[derive(Debug, Clone, Copy, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SortBy {
    #[default]
    Priority,
    AddedAt,
    Difficulty,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProblemFilter {
    pub status: Option<String>,
    pub difficulty: Option<String>,
    pub tag: Option<String>,
    pub priority: Option<i64>,
    pub search: Option<String>,
    pub sort: SortBy,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProblemPatch {
    pub status: Option<String>,
    pub priority: Option<i64>,
    /// `Some("")` borra la nota.
    pub note: Option<String>,
}

pub(crate) const STATUSES: [&str; 3] = ["todo", "solved", "archived"];
pub(crate) const DIFFICULTIES: [&str; 3] = ["Easy", "Medium", "Hard"];

fn validate_priority(p: i64) -> Result<(), AppError> {
    if (0..=2).contains(&p) {
        Ok(())
    } else {
        Err(AppError::Invalid(format!("prioridad inválida: {p}")))
    }
}

fn validate_status(s: &str) -> Result<(), AppError> {
    if STATUSES.contains(&s) {
        Ok(())
    } else {
        Err(AppError::Invalid(format!("estado inválido: {s}")))
    }
}

fn clean_note(note: Option<String>) -> Option<String> {
    note.map(|n| n.trim().to_string()).filter(|n| !n.is_empty())
}

pub struct Db {
    conn: Mutex<Connection>,
}

impl Db {
    pub fn open(path: &Path) -> Result<Self, AppError> {
        Self::init(Connection::open(path)?)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, AppError> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> Result<Self, AppError> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        migrations()
            .to_latest(&mut conn)
            .map_err(|e| AppError::Db(e.to_string()))?;
        Ok(Self { conn: Mutex::new(conn) })
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        // Si un hilo entró en pánico con el lock tomado, la conexión sigue siendo usable.
        self.conn.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn insert_problem(&self, new: &NewProblem) -> Result<Problem, AppError> {
        validate_priority(new.priority)?;
        let conn = self.conn();
        let res = conn.execute(
            "INSERT INTO problems (slug, priority, note, source, added_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![new.slug, new.priority, clean_note(new.note.clone()), new.source, now_secs()],
        );
        match res {
            Err(rusqlite::Error::SqliteFailure(e, _))
                if e.extended_code == rusqlite::ffi::SQLITE_CONSTRAINT_UNIQUE =>
            {
                return Err(AppError::Duplicate(new.slug.clone()));
            }
            other => other?,
        };
        let id = conn.last_insert_rowid();
        get_by_id(&conn, id)?.ok_or(AppError::NotFound)
    }

    /// Guarda los metadatos de GraphQL y reemplaza los tags del problema.
    pub fn set_metadata(&self, id: i64, meta: &QuestionMeta) -> Result<Problem, AppError> {
        let mut conn = self.conn();
        let tx = conn.transaction()?;
        let difficulty = DIFFICULTIES
            .contains(&meta.difficulty.as_str())
            .then_some(meta.difficulty.as_str());
        let changed = tx.execute(
            "UPDATE problems SET frontend_id = ?1, title = ?2, difficulty = ?3, is_paid = ?4, metadata_ok = 1
             WHERE id = ?5",
            params![meta.question_frontend_id, meta.title, difficulty, meta.is_paid_only, id],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound);
        }
        replace_tags(&tx, id, meta.topic_tags.iter().map(|t| (t.slug.as_str(), t.name.as_str())))?;
        tx.commit()?;
        get_by_id(&conn, id)?.ok_or(AppError::NotFound)
    }

    #[cfg(test)]
    pub fn get(&self, id: i64) -> Result<Option<Problem>, AppError> {
        get_by_id(&self.conn(), id)
    }

    pub fn get_by_slug(&self, slug: &str) -> Result<Option<Problem>, AppError> {
        let conn = self.conn();
        let id: Option<i64> = conn
            .query_row("SELECT id FROM problems WHERE slug = ?1", [slug], |r| r.get(0))
            .optional()?;
        match id {
            Some(id) => get_by_id(&conn, id),
            None => Ok(None),
        }
    }

    /// Problemas guardados sin metadatos (para reintentar contra GraphQL).
    pub fn missing_metadata(&self) -> Result<Vec<(i64, String)>, AppError> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT id, slug FROM problems WHERE metadata_ok = 0")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn list(&self, f: &ProblemFilter) -> Result<Vec<Problem>, AppError> {
        let mut sql = String::from(
            "SELECT id, slug, frontend_id, title, difficulty, is_paid, priority, status, note, source,
                    added_at, solved_at, metadata_ok
             FROM problems p WHERE 1 = 1",
        );
        let mut args: Vec<Value> = Vec::new();

        if let Some(status) = f.status.as_deref().filter(|s| !s.is_empty()) {
            sql.push_str(" AND p.status = ?");
            args.push(status.to_string().into());
        }
        if let Some(diff) = f.difficulty.as_deref().filter(|s| !s.is_empty()) {
            sql.push_str(" AND p.difficulty = ?");
            args.push(diff.to_string().into());
        }
        if let Some(prio) = f.priority {
            sql.push_str(" AND p.priority = ?");
            args.push(prio.into());
        }
        if let Some(tag) = f.tag.as_deref().filter(|s| !s.is_empty()) {
            sql.push_str(
                " AND EXISTS (SELECT 1 FROM problem_tags pt JOIN tags t ON t.id = pt.tag_id
                              WHERE pt.problem_id = p.id AND t.slug = ?)",
            );
            args.push(tag.to_string().into());
        }
        if let Some(q) = f.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            // Número exacto ("1", "#1") o texto en título/slug.
            let num = q.trim_start_matches('#');
            sql.push_str(" AND (p.frontend_id = ? OR p.title LIKE ? ESCAPE '\\' OR p.slug LIKE ? ESCAPE '\\')");
            let like = format!(
                "%{}%",
                q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")
            );
            args.push(num.to_string().into());
            args.push(like.clone().into());
            args.push(like.into());
        }

        sql.push_str(match f.sort {
            SortBy::Priority => " ORDER BY p.priority DESC, p.added_at ASC, p.id ASC",
            SortBy::AddedAt => " ORDER BY p.added_at DESC, p.id DESC",
            SortBy::Difficulty => {
                " ORDER BY CASE p.difficulty WHEN 'Easy' THEN 0 WHEN 'Medium' THEN 1 WHEN 'Hard' THEN 2 ELSE 3 END,
                           p.priority DESC, p.added_at ASC"
            }
        });

        let conn = self.conn();
        let mut problems = {
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map(params_from_iter(args), row_to_problem)?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        attach_tags(&conn, &mut problems)?;
        Ok(problems)
    }

    pub fn update(&self, id: i64, patch: &ProblemPatch) -> Result<Problem, AppError> {
        let conn = self.conn();
        let current = get_by_id(&conn, id)?.ok_or(AppError::NotFound)?;

        if let Some(p) = patch.priority {
            validate_priority(p)?;
            conn.execute("UPDATE problems SET priority = ?1 WHERE id = ?2", params![p, id])?;
        }
        if let Some(note) = &patch.note {
            conn.execute(
                "UPDATE problems SET note = ?1 WHERE id = ?2",
                params![clean_note(Some(note.clone())), id],
            )?;
        }
        if let Some(status) = patch.status.as_deref() {
            validate_status(status)?;
            let solved_at = match status {
                "solved" => Some(current.solved_at.unwrap_or_else(now_secs)),
                "todo" => None,
                _ => current.solved_at, // archivar conserva la fecha si la había
            };
            conn.execute(
                "UPDATE problems SET status = ?1, solved_at = ?2 WHERE id = ?3",
                params![status, solved_at, id],
            )?;
        }
        get_by_id(&conn, id)?.ok_or(AppError::NotFound)
    }

    pub fn delete(&self, id: i64) -> Result<(), AppError> {
        let n = self.conn().execute("DELETE FROM problems WHERE id = ?1", [id])?;
        if n == 0 {
            Err(AppError::NotFound)
        } else {
            Ok(())
        }
    }

    /// Marca como resueltos los pendientes que aparecen en los envíos aceptados (RF10).
    /// Usa la fecha del envío como `solved_at` e ignora los envíos anteriores a cuando se
    /// agregó el problema (así se pueden guardar problemas ya resueltos para repasarlos).
    /// Devuelve los ids marcados.
    pub fn mark_solved_from_sync(&self, subs: &[AcSubmission]) -> Result<Vec<i64>, AppError> {
        let mut conn = self.conn();
        let tx = conn.transaction()?;
        let mut marked = Vec::new();
        {
            let mut stmt = tx.prepare(
                "UPDATE problems SET status = 'solved', solved_at = ?2
                 WHERE slug = ?1 AND status = 'todo' AND added_at <= ?2
                 RETURNING id",
            )?;
            // El más antiguo primero: si hay varios envíos del mismo problema, cuenta el primero válido.
            let mut sorted: Vec<&AcSubmission> = subs.iter().collect();
            sorted.sort_by_key(|s| s.timestamp);
            for s in sorted {
                if let Some(id) = stmt.query_row(params![s.slug, s.timestamp], |r| r.get(0)).optional()? {
                    marked.push(id);
                }
            }
        }
        tx.commit()?;
        Ok(marked)
    }

    /// Número de pendientes (para el ícono de la bandeja).
    pub fn count_todo(&self) -> Result<i64, AppError> {
        Ok(self.conn().query_row("SELECT COUNT(*) FROM problems WHERE status = 'todo'", [], |r| r.get(0))?)
    }

    /// Los `n` pendientes más prioritarios (y, a igual prioridad, los más antiguos),
    /// para la notificación diaria (RF13).
    pub fn suggestions(&self, n: usize) -> Result<Vec<Problem>, AppError> {
        let filter = ProblemFilter { status: Some("todo".into()), sort: SortBy::Priority, ..Default::default() };
        let mut todo = self.list(&filter)?;
        todo.truncate(n);
        Ok(todo)
    }

    /// Importa un respaldo ya validado por `backup::parse`, fusionando por slug (RF15).
    /// Todo va en una transacción: o se importa entero o nada.
    pub fn import(&self, items: &[BackupProblem]) -> Result<ImportSummary, AppError> {
        let mut conn = self.conn();
        let tx = conn.transaction()?;
        let mut summary = ImportSummary::default();
        for p in items {
            let existing = tx
                .query_row(
                    "SELECT id, note, status, added_at, metadata_ok FROM problems WHERE slug = ?1",
                    [&p.slug],
                    |r| {
                        Ok((
                            r.get::<_, i64>(0)?,
                            r.get::<_, Option<String>>(1)?,
                            r.get::<_, String>(2)?,
                            r.get::<_, i64>(3)?,
                            r.get::<_, bool>(4)?,
                        ))
                    },
                )
                .optional()?;

            let Some((id, note, status, added_at, metadata_ok)) = existing else {
                tx.execute(
                    "INSERT INTO problems (slug, frontend_id, title, difficulty, is_paid, priority, status, note,
                                           source, added_at, solved_at, metadata_ok)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                    params![
                        p.slug, p.frontend_id, p.title, p.difficulty, p.is_paid, p.priority, p.status, p.note,
                        p.source, p.added_at, p.solved_at, p.metadata_ok
                    ],
                )?;
                if p.metadata_ok {
                    let id = tx.last_insert_rowid();
                    replace_tags(&tx, id, p.tags.iter().map(|t| (t.slug.as_str(), t.name.as_str())))?;
                }
                summary.added += 1;
                continue;
            };

            // Ya existe: se conserva lo de la app y solo se completa lo que falta.
            let mut changed = false;
            if note.is_none() && p.note.is_some() {
                tx.execute("UPDATE problems SET note = ?1 WHERE id = ?2", params![p.note, id])?;
                changed = true;
            }
            if !metadata_ok && p.metadata_ok {
                tx.execute(
                    "UPDATE problems SET frontend_id = ?1, title = ?2, difficulty = ?3, is_paid = ?4, metadata_ok = 1
                     WHERE id = ?5",
                    params![p.frontend_id, p.title, p.difficulty, p.is_paid, id],
                )?;
                replace_tags(&tx, id, p.tags.iter().map(|t| (t.slug.as_str(), t.name.as_str())))?;
                changed = true;
            }
            if p.added_at < added_at {
                tx.execute("UPDATE problems SET added_at = ?1 WHERE id = ?2", params![p.added_at, id])?;
                changed = true;
            }
            if status == "todo" && p.status == "solved" {
                tx.execute(
                    "UPDATE problems SET status = 'solved', solved_at = ?1 WHERE id = ?2",
                    params![p.solved_at, id],
                )?;
                changed = true;
            }
            if changed {
                summary.merged += 1;
            } else {
                summary.unchanged += 1;
            }
        }
        tx.commit()?;
        Ok(summary)
    }

    /// Tags que tienen al menos un problema, para el filtro.
    pub fn list_tags(&self) -> Result<Vec<Tag>, AppError> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT DISTINCT t.slug, t.name FROM tags t JOIN problem_tags pt ON pt.tag_id = t.id ORDER BY t.name",
        )?;
        let rows = stmt.query_map([], |r| Ok(Tag { slug: r.get(0)?, name: r.get(1)? }))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }
}

/// Reemplaza los tags de un problema, creando los que falten.
fn replace_tags<'a>(conn: &Connection, id: i64, tags: impl Iterator<Item = (&'a str, &'a str)>) -> Result<(), AppError> {
    conn.execute("DELETE FROM problem_tags WHERE problem_id = ?1", [id])?;
    for (slug, name) in tags {
        conn.execute(
            "INSERT INTO tags (slug, name) VALUES (?1, ?2)
             ON CONFLICT(slug) DO UPDATE SET name = excluded.name",
            params![slug, name],
        )?;
        conn.execute(
            "INSERT OR IGNORE INTO problem_tags (problem_id, tag_id)
             SELECT ?1, id FROM tags WHERE slug = ?2",
            params![id, slug],
        )?;
    }
    Ok(())
}

fn row_to_problem(r: &rusqlite::Row<'_>) -> rusqlite::Result<Problem> {
    Ok(Problem {
        id: r.get(0)?,
        slug: r.get(1)?,
        frontend_id: r.get(2)?,
        title: r.get(3)?,
        difficulty: r.get(4)?,
        is_paid: r.get::<_, Option<bool>>(5)?.unwrap_or(false),
        priority: r.get(6)?,
        status: r.get(7)?,
        note: r.get(8)?,
        source: r.get(9)?,
        added_at: r.get(10)?,
        solved_at: r.get(11)?,
        metadata_ok: r.get(12)?,
        tags: Vec::new(),
    })
}

fn get_by_id(conn: &Connection, id: i64) -> Result<Option<Problem>, AppError> {
    let p = conn
        .query_row(
            "SELECT id, slug, frontend_id, title, difficulty, is_paid, priority, status, note, source,
                    added_at, solved_at, metadata_ok
             FROM problems WHERE id = ?1",
            [id],
            row_to_problem,
        )
        .optional()?;
    match p {
        Some(p) => {
            let mut v = vec![p];
            attach_tags(conn, &mut v)?;
            Ok(v.pop())
        }
        None => Ok(None),
    }
}

fn attach_tags(conn: &Connection, problems: &mut [Problem]) -> Result<(), AppError> {
    if problems.is_empty() {
        return Ok(());
    }
    let mut stmt = conn.prepare(
        "SELECT pt.problem_id, t.slug, t.name FROM problem_tags pt JOIN tags t ON t.id = pt.tag_id
         ORDER BY t.name",
    )?;
    let mut by_problem: HashMap<i64, Vec<Tag>> = HashMap::new();
    let rows = stmt.query_map([], |r| {
        Ok((r.get::<_, i64>(0)?, Tag { slug: r.get(1)?, name: r.get(2)? }))
    })?;
    for row in rows {
        let (pid, tag) = row?;
        by_problem.entry(pid).or_default().push(tag);
    }
    for p in problems.iter_mut() {
        p.tags = by_problem.remove(&p.id).unwrap_or_default();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::leetcode::TopicTag;

    fn new(slug: &str, priority: i64) -> NewProblem {
        NewProblem { slug: slug.into(), priority, note: None, source: "manual".into() }
    }

    fn meta(id: &str, slug: &str, title: &str, diff: &str, tags: &[(&str, &str)]) -> QuestionMeta {
        QuestionMeta {
            question_frontend_id: id.into(),
            title: title.into(),
            title_slug: slug.into(),
            difficulty: diff.into(),
            topic_tags: tags
                .iter()
                .map(|(s, n)| TopicTag { slug: (*s).into(), name: (*n).into() })
                .collect(),
            is_paid_only: false,
        }
    }

    fn seeded() -> Db {
        let db = Db::open_in_memory().unwrap();
        let a = db.insert_problem(&new("two-sum", 1)).unwrap();
        db.set_metadata(a.id, &meta("1", "two-sum", "Two Sum", "Easy", &[("array", "Array"), ("hash-table", "Hash Table")]))
            .unwrap();
        let b = db.insert_problem(&new("lru-cache", 2)).unwrap();
        db.set_metadata(b.id, &meta("146", "lru-cache", "LRU Cache", "Medium", &[("hash-table", "Hash Table"), ("design", "Design")]))
            .unwrap();
        let c = db.insert_problem(&new("median-of-two-sorted-arrays", 0)).unwrap();
        db.set_metadata(c.id, &meta("4", "median-of-two-sorted-arrays", "Median of Two Sorted Arrays", "Hard", &[("array", "Array")]))
            .unwrap();
        db
    }

    fn slugs(v: &[Problem]) -> Vec<&str> {
        v.iter().map(|p| p.slug.as_str()).collect()
    }

    #[test]
    fn insert_defaults_and_rejects_duplicates() {
        let db = Db::open_in_memory().unwrap();
        let p = db
            .insert_problem(&NewProblem { note: Some("  repasar  ".into()), ..new("two-sum", 2) })
            .unwrap();
        assert_eq!(p.status, "todo");
        assert_eq!(p.priority, 2);
        assert_eq!(p.note.as_deref(), Some("repasar"));
        assert!(!p.metadata_ok);
        assert!(matches!(db.insert_problem(&new("two-sum", 1)), Err(AppError::Duplicate(s)) if s == "two-sum"));
        assert!(matches!(db.insert_problem(&new("x", 5)), Err(AppError::Invalid(_))));
    }

    #[test]
    fn metadata_and_tags() {
        let db = seeded();
        let p = db.get_by_slug("two-sum").unwrap().unwrap();
        assert!(p.metadata_ok);
        assert_eq!(p.frontend_id.as_deref(), Some("1"));
        assert_eq!(p.title.as_deref(), Some("Two Sum"));
        assert_eq!(p.difficulty.as_deref(), Some("Easy"));
        assert_eq!(p.tags.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(), ["Array", "Hash Table"]);
        assert_eq!(db.list_tags().unwrap().len(), 3);
        assert!(db.missing_metadata().unwrap().is_empty());
    }

    #[test]
    fn missing_metadata_lists_pending() {
        let db = Db::open_in_memory().unwrap();
        let p = db.insert_problem(&new("two-sum", 1)).unwrap();
        assert_eq!(db.missing_metadata().unwrap(), vec![(p.id, "two-sum".to_string())]);
    }

    #[test]
    fn filters() {
        let db = seeded();
        let f = |f: ProblemFilter| slugs(&db.list(&f).unwrap()).into_iter().map(String::from).collect::<Vec<_>>();

        assert_eq!(f(ProblemFilter { difficulty: Some("Medium".into()), ..Default::default() }), ["lru-cache"]);
        assert_eq!(f(ProblemFilter { priority: Some(0), ..Default::default() }), ["median-of-two-sorted-arrays"]);
        assert_eq!(
            f(ProblemFilter { tag: Some("array".into()), ..Default::default() }),
            ["two-sum", "median-of-two-sorted-arrays"]
        );
        assert_eq!(f(ProblemFilter { search: Some("146".into()), ..Default::default() }), ["lru-cache"]);
        assert_eq!(f(ProblemFilter { search: Some("#4".into()), ..Default::default() }), ["median-of-two-sorted-arrays"]);
        assert_eq!(f(ProblemFilter { search: Some("sum".into()), ..Default::default() }), ["two-sum"]);
        assert_eq!(f(ProblemFilter { search: Some("%".into()), ..Default::default() }), Vec::<String>::new());

        let id = db.get_by_slug("two-sum").unwrap().unwrap().id;
        db.update(id, &ProblemPatch { status: Some("solved".into()), ..Default::default() }).unwrap();
        assert_eq!(f(ProblemFilter { status: Some("solved".into()), ..Default::default() }), ["two-sum"]);
        assert_eq!(f(ProblemFilter { status: Some("todo".into()), ..Default::default() }).len(), 2);
    }

    #[test]
    fn sorting() {
        let db = seeded();
        let s = |sort| db.list(&ProblemFilter { sort, ..Default::default() }).unwrap();
        assert_eq!(slugs(&s(SortBy::Priority)), ["lru-cache", "two-sum", "median-of-two-sorted-arrays"]);
        assert_eq!(slugs(&s(SortBy::Difficulty)), ["two-sum", "lru-cache", "median-of-two-sorted-arrays"]);
        // Mismo segundo de inserción: desempata por id descendente.
        assert_eq!(slugs(&s(SortBy::AddedAt)), ["median-of-two-sorted-arrays", "lru-cache", "two-sum"]);
    }

    #[test]
    fn update_status_note_priority() {
        let db = seeded();
        let id = db.get_by_slug("two-sum").unwrap().unwrap().id;

        let p = db.update(id, &ProblemPatch { status: Some("solved".into()), ..Default::default() }).unwrap();
        assert_eq!(p.status, "solved");
        assert!(p.solved_at.is_some());

        let p = db
            .update(id, &ProblemPatch { note: Some("hash map".into()), priority: Some(2), ..Default::default() })
            .unwrap();
        assert_eq!(p.note.as_deref(), Some("hash map"));
        assert_eq!(p.priority, 2);
        assert_eq!(p.status, "solved");

        let p = db.update(id, &ProblemPatch { status: Some("todo".into()), note: Some("".into()), ..Default::default() }).unwrap();
        assert_eq!(p.status, "todo");
        assert_eq!(p.solved_at, None);
        assert_eq!(p.note, None);

        assert!(matches!(db.update(id, &ProblemPatch { status: Some("done".into()), ..Default::default() }), Err(AppError::Invalid(_))));
        assert!(matches!(db.update(999, &ProblemPatch::default()), Err(AppError::NotFound)));
    }

    fn ac(slug: &str, timestamp: i64) -> AcSubmission {
        AcSubmission { slug: slug.into(), timestamp }
    }

    #[test]
    fn sync_marks_only_todo_after_added() {
        let db = seeded();
        let added = db.get_by_slug("two-sum").unwrap().unwrap().added_at;
        let lru = db.get_by_slug("lru-cache").unwrap().unwrap().id;
        db.update(lru, &ProblemPatch { status: Some("archived".into()), ..Default::default() }).unwrap();

        let marked = db
            .mark_solved_from_sync(&[
                ac("two-sum", added + 100),
                ac("two-sum", added + 50),                       // otro envío: cuenta el más antiguo
                ac("lru-cache", added + 10),                     // archivado: no se toca
                ac("median-of-two-sorted-arrays", added - 3600), // anterior a cuando se agregó
                ac("no-esta-en-la-lista", added + 10),
            ])
            .unwrap();

        let two = db.get_by_slug("two-sum").unwrap().unwrap();
        assert_eq!(marked, vec![two.id]);
        assert_eq!(two.status, "solved");
        assert_eq!(two.solved_at, Some(added + 50));
        assert_eq!(db.get(lru).unwrap().unwrap().status, "archived");
        assert_eq!(db.get_by_slug("median-of-two-sorted-arrays").unwrap().unwrap().status, "todo");

        // Volver a sincronizar no cambia nada (ya está resuelto).
        assert!(db.mark_solved_from_sync(&[ac("two-sum", added + 200)]).unwrap().is_empty());
        assert_eq!(db.get_by_slug("two-sum").unwrap().unwrap().solved_at, Some(added + 50));
    }

    #[test]
    fn counts_todo() {
        let db = seeded();
        assert_eq!(db.count_todo().unwrap(), 3);
        let id = db.get_by_slug("two-sum").unwrap().unwrap().id;
        db.update(id, &ProblemPatch { status: Some("solved".into()), ..Default::default() }).unwrap();
        assert_eq!(db.count_todo().unwrap(), 2);
    }

    #[test]
    fn suggestions_by_priority_only_todo() {
        let db = seeded();
        assert_eq!(slugs(&db.suggestions(2).unwrap()), ["lru-cache", "two-sum"]);
        assert_eq!(db.suggestions(5).unwrap().len(), 3);

        let id = db.get_by_slug("lru-cache").unwrap().unwrap().id;
        db.update(id, &ProblemPatch { status: Some("solved".into()), ..Default::default() }).unwrap();
        assert_eq!(slugs(&db.suggestions(3).unwrap()), ["two-sum", "median-of-two-sorted-arrays"]);

        assert!(Db::open_in_memory().unwrap().suggestions(3).unwrap().is_empty());
    }

    #[test]
    fn delete_cascades_tags() {
        let db = seeded();
        let id = db.get_by_slug("lru-cache").unwrap().unwrap().id;
        db.delete(id).unwrap();
        assert!(db.get(id).unwrap().is_none());
        // "Design" solo lo tenía lru-cache: deja de aparecer en el filtro.
        assert!(!db.list_tags().unwrap().iter().any(|t| t.slug == "design"));
        assert!(matches!(db.delete(id), Err(AppError::NotFound)));
    }
}
