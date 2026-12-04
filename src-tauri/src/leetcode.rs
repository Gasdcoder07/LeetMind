//! Cliente de la API GraphQL (no oficial) de LeetCode.
//!
//! Todo lo que depende de LeetCode vive aquí (RNF3): si la API cambia, solo se toca este módulo.

use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;

pub const GRAPHQL_ENDPOINT: &str = "https://leetcode.com/graphql";
const USER_AGENT: &str =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

/// Extrae el slug de una URL de LeetCode o de un slug suelto.
///
/// Acepta `https://leetcode.com/problems/two-sum/`, `.../two-sum/description/?envType=...`,
/// `leetcode.com/problems/two-sum`, `two-sum`, etc. Devuelve `None` si no parece válido.
pub fn parse_slug(input: &str) -> Option<String> {
    let input = input.trim();
    if input.is_empty() {
        return None;
    }

    let candidate = match input.find("/problems/") {
        Some(idx) => {
            let rest = &input[idx + "/problems/".len()..];
            rest.split(['/', '?', '#']).next().unwrap_or("")
        }
        // Sin "/problems/": solo se acepta un slug suelto (nada de otras URLs).
        None if input.contains('/') || input.contains('.') => return None,
        None => input,
    };

    let slug = candidate.to_ascii_lowercase();
    let valid = !slug.is_empty()
        && !slug.starts_with('-')
        && !slug.ends_with('-')
        && slug
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    valid.then_some(slug)
}

pub fn problem_url(slug: &str) -> String {
    format!("https://leetcode.com/problems/{slug}/")
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TopicTag {
    pub name: String,
    pub slug: String,
}

/// Metadatos que devuelve `question(titleSlug)`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuestionMeta {
    pub question_frontend_id: String,
    pub title: String,
    pub title_slug: String,
    pub difficulty: String,
    #[serde(default)]
    pub topic_tags: Vec<TopicTag>,
    #[serde(default)]
    pub is_paid_only: bool,
}

#[derive(Debug, thiserror::Error)]
pub enum LeetCodeError {
    #[error("error de red con LeetCode: {0}")]
    Http(#[from] reqwest::Error),
    #[error("respuesta inesperada de LeetCode: {0}")]
    BadResponse(String),
}

const QUESTION_QUERY: &str = r#"
query question($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    questionFrontendId
    title
    titleSlug
    difficulty
    isPaidOnly
    topicTags { name slug }
  }
}"#;

/// Interpreta el JSON de respuesta de `question`. `Ok(None)` = el problema no existe.
pub fn parse_question_response(body: &serde_json::Value) -> Result<Option<QuestionMeta>, LeetCodeError> {
    if let Some(errors) = body.get("errors").filter(|e| !e.is_null()) {
        // LeetCode responde con `errors` y `question: null` cuando el slug no existe.
        if body.pointer("/data/question").is_some_and(|q| q.is_null()) {
            return Ok(None);
        }
        return Err(LeetCodeError::BadResponse(errors.to_string()));
    }
    match body.pointer("/data/question") {
        None => Err(LeetCodeError::BadResponse("falta data.question".into())),
        Some(q) if q.is_null() => Ok(None),
        Some(q) => serde_json::from_value(q.clone())
            .map(Some)
            .map_err(|e| LeetCodeError::BadResponse(e.to_string())),
    }
}

/// Envío aceptado reciente de un usuario (`recentAcSubmissionList`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AcSubmission {
    pub slug: String,
    /// Segundos unix del envío.
    pub timestamp: i64,
}

/// Límite de `recentAcSubmissionList`: LeetCode no devuelve más de 20 sin sesión.
pub const RECENT_AC_LIMIT: i64 = 20;

// `matchedUser` va en la misma petición para distinguir "usuario inexistente" de "sin envíos".
const RECENT_AC_QUERY: &str = r#"
query recentAc($username: String!, $limit: Int!) {
  matchedUser(username: $username) { username }
  recentAcSubmissionList(username: $username, limit: $limit) { titleSlug timestamp }
}"#;

/// Interpreta la respuesta de `recentAc`. `Ok(None)` = el usuario no existe.
pub fn parse_recent_ac_response(body: &serde_json::Value) -> Result<Option<Vec<AcSubmission>>, LeetCodeError> {
    // Usuario inexistente: LeetCode responde con `errors` y `matchedUser: null`.
    if body.pointer("/data/matchedUser").is_some_and(|u| u.is_null()) {
        return Ok(None);
    }
    if let Some(errors) = body.get("errors").filter(|e| !e.is_null()) {
        return Err(LeetCodeError::BadResponse(errors.to_string()));
    }
    let list = match body.pointer("/data/recentAcSubmissionList") {
        None => return Err(LeetCodeError::BadResponse("falta data.recentAcSubmissionList".into())),
        Some(l) if l.is_null() => return Ok(Some(Vec::new())),
        Some(l) => l.as_array().ok_or_else(|| LeetCodeError::BadResponse("recentAcSubmissionList no es una lista".into()))?,
    };
    list.iter()
        .map(|s| {
            let slug = s.get("titleSlug").and_then(|v| v.as_str());
            // El timestamp llega como string ("1700000000"), pero aceptamos también número.
            let ts = s.get("timestamp").and_then(|v| v.as_str().and_then(|t| t.parse().ok()).or_else(|| v.as_i64()));
            match (slug, ts) {
                (Some(slug), Some(timestamp)) => Ok(AcSubmission { slug: slug.to_string(), timestamp }),
                _ => Err(LeetCodeError::BadResponse(format!("envío mal formado: {s}"))),
            }
        })
        .collect::<Result<Vec<_>, _>>()
        .map(Some)
}

#[derive(Clone)]
pub struct LeetCodeClient {
    http: reqwest::Client,
    endpoint: String,
}

impl LeetCodeClient {
    pub fn new() -> Self {
        Self::with_endpoint(GRAPHQL_ENDPOINT)
    }

    pub fn with_endpoint(endpoint: impl Into<String>) -> Self {
        let http = reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .timeout(Duration::from_secs(15))
            .build()
            .expect("no se pudo crear el cliente HTTP");
        Self { http, endpoint: endpoint.into() }
    }

    async fn graphql(&self, query: &str, variables: serde_json::Value, referer: &str) -> Result<serde_json::Value, LeetCodeError> {
        let res = self
            .http
            .post(&self.endpoint)
            .header("Referer", referer)
            .header("Origin", "https://leetcode.com")
            .json(&json!({ "query": query, "variables": variables }))
            .send()
            .await?
            .error_for_status()?;
        Ok(res.json().await?)
    }

    /// Pide los metadatos de un problema. `Ok(None)` si el slug no existe.
    pub async fn question(&self, slug: &str) -> Result<Option<QuestionMeta>, LeetCodeError> {
        let body = self
            .graphql(QUESTION_QUERY, json!({ "titleSlug": slug }), &problem_url(slug))
            .await?;
        parse_question_response(&body)
    }

    /// Últimos envíos aceptados (públicos) de `username`. `Ok(None)` si el usuario no existe.
    pub async fn recent_ac(&self, username: &str) -> Result<Option<Vec<AcSubmission>>, LeetCodeError> {
        let body = self
            .graphql(
                RECENT_AC_QUERY,
                json!({ "username": username, "limit": RECENT_AC_LIMIT }),
                &format!("https://leetcode.com/u/{username}/"),
            )
            .await?;
        parse_recent_ac_response(&body)
    }
}

impl Default for LeetCodeClient {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_from_plain_url() {
        assert_eq!(parse_slug("https://leetcode.com/problems/two-sum/"), Some("two-sum".into()));
        assert_eq!(parse_slug("https://leetcode.com/problems/two-sum"), Some("two-sum".into()));
        assert_eq!(parse_slug("leetcode.com/problems/two-sum/"), Some("two-sum".into()));
    }

    #[test]
    fn slug_from_subpages_and_query() {
        assert_eq!(
            parse_slug("https://leetcode.com/problems/two-sum/description/?envType=study-plan-v2"),
            Some("two-sum".into())
        );
        assert_eq!(
            parse_slug("https://leetcode.com/problems/lru-cache/solutions/12345/my-sol/"),
            Some("lru-cache".into())
        );
        assert_eq!(parse_slug("https://leetcode.com/problems/3sum?tab=x"), Some("3sum".into()));
        assert_eq!(parse_slug("https://leetcode.com/problems/two-sum#top"), Some("two-sum".into()));
        assert_eq!(parse_slug("https://leetcode.cn/problems/two-sum/"), Some("two-sum".into()));
    }

    #[test]
    fn slug_bare_and_whitespace() {
        assert_eq!(parse_slug("two-sum"), Some("two-sum".into()));
        assert_eq!(parse_slug("  Two-Sum \n"), Some("two-sum".into()));
    }

    #[test]
    fn slug_rejects_garbage() {
        assert_eq!(parse_slug(""), None);
        assert_eq!(parse_slug("   "), None);
        assert_eq!(parse_slug("https://leetcode.com/problemset/"), None);
        assert_eq!(parse_slug("https://leetcode.com/problems/"), None);
        assert_eq!(parse_slug("two sum"), None);
        assert_eq!(parse_slug("-two-sum"), None);
        assert_eq!(parse_slug("google.com"), None);
    }

    #[test]
    fn parses_question_response() {
        let body = json!({
            "data": { "question": {
                "questionFrontendId": "1",
                "title": "Two Sum",
                "titleSlug": "two-sum",
                "difficulty": "Easy",
                "isPaidOnly": false,
                "topicTags": [
                    { "name": "Array", "slug": "array" },
                    { "name": "Hash Table", "slug": "hash-table" }
                ]
            }}
        });
        let q = parse_question_response(&body).unwrap().unwrap();
        assert_eq!(q.question_frontend_id, "1");
        assert_eq!(q.title, "Two Sum");
        assert_eq!(q.difficulty, "Easy");
        assert_eq!(q.topic_tags.len(), 2);
        assert!(!q.is_paid_only);
    }

    #[test]
    fn missing_question_is_none() {
        let body = json!({ "data": { "question": null } });
        assert_eq!(parse_question_response(&body).unwrap(), None);

        let body = json!({ "errors": [{ "message": "That question does not exist" }], "data": { "question": null } });
        assert_eq!(parse_question_response(&body).unwrap(), None);
    }

    #[test]
    fn malformed_response_is_error() {
        assert!(parse_question_response(&json!({ "foo": 1 })).is_err());
        assert!(parse_question_response(&json!({ "errors": [{ "message": "rate limited" }] })).is_err());
    }

    #[test]
    fn parses_recent_ac_response() {
        let body = json!({ "data": {
            "matchedUser": { "username": "alguien" },
            "recentAcSubmissionList": [
                { "titleSlug": "two-sum", "timestamp": "1700000000" },
                { "titleSlug": "lru-cache", "timestamp": 1700000500 }
            ]
        }});
        assert_eq!(
            parse_recent_ac_response(&body).unwrap().unwrap(),
            vec![
                AcSubmission { slug: "two-sum".into(), timestamp: 1_700_000_000 },
                AcSubmission { slug: "lru-cache".into(), timestamp: 1_700_000_500 },
            ]
        );

        let empty = json!({ "data": { "matchedUser": { "username": "x" }, "recentAcSubmissionList": [] } });
        assert_eq!(parse_recent_ac_response(&empty).unwrap(), Some(vec![]));
    }

    #[test]
    fn recent_ac_unknown_user_is_none() {
        let body = json!({
            "errors": [{ "message": "That user does not exist." }],
            "data": { "matchedUser": null, "recentAcSubmissionList": null }
        });
        assert_eq!(parse_recent_ac_response(&body).unwrap(), None);
    }

    #[test]
    fn recent_ac_malformed_is_error() {
        assert!(parse_recent_ac_response(&json!({ "foo": 1 })).is_err());
        assert!(parse_recent_ac_response(&json!({ "errors": [{ "message": "rate limited" }] })).is_err());
        let bad = json!({ "data": { "matchedUser": {}, "recentAcSubmissionList": [{ "titleSlug": "x" }] } });
        assert!(parse_recent_ac_response(&bad).is_err());
    }

    /// Golpea la API real: `cargo test -- --ignored`.
    #[tokio::test]
    #[ignore]
    async fn live_question() {
        let c = LeetCodeClient::new();
        let q = c.question("two-sum").await.unwrap().unwrap();
        assert_eq!((q.question_frontend_id.as_str(), q.title.as_str(), q.difficulty.as_str()), ("1", "Two Sum", "Easy"));
        assert_eq!(c.question("no-existe-xyz-123").await.unwrap(), None);
    }

    /// Golpea la API real: `cargo test -- --ignored`.
    #[tokio::test]
    #[ignore]
    async fn live_recent_ac() {
        let c = LeetCodeClient::new();
        assert!(c.recent_ac("leetcode").await.unwrap().is_some());
        assert_eq!(c.recent_ac("no-existe-usuario-xyz-98765").await.unwrap(), None);
    }
}
