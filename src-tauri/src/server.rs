//! API local para la extensión del navegador (Fase 3, RF2 y RNF4).
//!
//! Escucha solo en `127.0.0.1:27412`, dentro del proceso de la app, y usa la misma base
//! y la misma lógica que la ventana. Para agregar problemas exige el token de emparejamiento.

use crate::commands::{self, AddProblemInput, AppState};
use crate::error::AppError;
use crate::leetcode;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, Request, State};
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, HOST};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use std::net::Ipv4Addr;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager};
use tower_http::cors::{AllowOrigin, CorsLayer};

pub const PORT: u16 = 27412;

/// Lo que la API necesita de la app. Así el router se prueba sin Tauri.
pub trait Backend: Clone + Send + Sync + 'static {
    fn app_state(&self) -> &AppState;
    /// Avisa a la UI y a la bandeja (ver `commands::changed`).
    fn changed(&self);
}

impl Backend for AppHandle {
    fn app_state(&self) -> &AppState {
        Manager::state::<AppState>(self).inner()
    }
    fn changed(&self) {
        commands::changed(self);
    }
}

fn status_for(e: &AppError) -> StatusCode {
    match e {
        AppError::Invalid(_) => StatusCode::BAD_REQUEST,
        AppError::Unauthorized => StatusCode::UNAUTHORIZED,
        AppError::NotFound | AppError::UnknownProblem(_) => StatusCode::NOT_FOUND,
        AppError::Duplicate(_) => StatusCode::CONFLICT,
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

/// Los errores salen como `{ kind, message }`, igual que hacia la UI.
impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        (status_for(&self), Json(self)).into_response()
    }
}

#[derive(Serialize)]
struct Health {
    ok: bool,
    version: &'static str,
}

async fn health() -> Json<Health> {
    Json(Health { ok: true, version: env!("CARGO_PKG_VERSION") })
}

#[derive(Serialize)]
struct Lookup {
    exists: bool,
    status: Option<String>,
}

/// ¿Ya está en la lista? La extensión lo usa para avisar de duplicados.
async fn lookup<B: Backend>(State(b): State<B>, Path(slug): Path<String>) -> Result<Json<Lookup>, AppError> {
    let slug = leetcode::parse_slug(&slug).ok_or_else(|| AppError::Invalid(format!("«{slug}» no es un slug válido")))?;
    let problem = b.app_state().db.get_by_slug(&slug)?;
    Ok(Json(Lookup { exists: problem.is_some(), status: problem.map(|p| p.status) }))
}

#[derive(Deserialize)]
struct ExtensionInput {
    /// URL de LeetCode o slug.
    input: String,
    priority: Option<i64>,
    note: Option<String>,
}

/// Compara sin cortocircuito, para no filtrar el token por tiempos.
fn same_token(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn authorize(state: &AppState, headers: &HeaderMap) -> Result<(), AppError> {
    let given = headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(AppError::Unauthorized)?;
    if same_token(given.trim().as_bytes(), state.pairing_token().as_bytes()) {
        Ok(())
    } else {
        Err(AppError::Unauthorized)
    }
}

/// Solo comprueba el token. La página de opciones de la extensión lo usa para validar
/// el emparejamiento sin agregar nada.
async fn pairing<B: Backend>(State(b): State<B>, headers: HeaderMap) -> Result<StatusCode, AppError> {
    authorize(b.app_state(), &headers)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add<B: Backend>(
    State(b): State<B>,
    headers: HeaderMap,
    body: Result<Json<ExtensionInput>, JsonRejection>,
) -> Result<impl IntoResponse, AppError> {
    let state = b.app_state();
    // El token se comprueba antes que el cuerpo: sin token no se revela nada más.
    authorize(state, &headers)?;
    let Json(body) = body.map_err(|e| AppError::Invalid(format!("petición inválida: {}", e.body_text())))?;
    let input = AddProblemInput {
        input: body.input,
        priority: body.priority.unwrap_or(1),
        note: body.note,
        source: Some("extension".into()),
    };
    let problem = commands::add_problem_impl(state, input).await?;
    b.changed();
    Ok((StatusCode::CREATED, Json(problem)))
}

/// Solo acepta `Host: 127.0.0.1:27412` o `localhost:27412`. Así una web no puede llegar a la
/// API con DNS rebinding (un dominio suyo que resuelve a 127.0.0.1).
async fn check_host(req: Request, next: Next) -> Response {
    let host = req.headers().get(HOST).and_then(|h| h.to_str().ok()).unwrap_or("");
    let allowed = host == format!("127.0.0.1:{PORT}") || host == format!("localhost:{PORT}");
    if allowed {
        next.run(req).await
    } else {
        StatusCode::FORBIDDEN.into_response()
    }
}

fn is_extension_origin(origin: &HeaderValue) -> bool {
    let o = origin.as_bytes();
    o.starts_with(b"chrome-extension://") || o.starts_with(b"moz-extension://")
}

pub fn router<B: Backend>(backend: B) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin, _| is_extension_origin(origin)))
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([AUTHORIZATION, CONTENT_TYPE]);
    Router::new()
        .route("/health", get(health))
        .route("/pairing", get(pairing::<B>))
        .route("/problems/{slug}", get(lookup::<B>))
        .route("/problems", post(add::<B>))
        .with_state(backend)
        .layer(middleware::from_fn(check_host))
        .layer(cors)
}

/// Arranca la API en segundo plano. Si el puerto está ocupado, la app sigue sin ella
/// y Ajustes lo muestra.
pub fn spawn(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let listener = match tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, PORT)).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("[server] no se pudo escuchar en 127.0.0.1:{PORT}: {e}");
                return;
            }
        };
        let listening = |v: bool| app.state::<AppState>().server_listening.store(v, Ordering::Relaxed);
        listening(true);
        if let Err(e) = axum::serve(listener, router(app.clone())).await {
            eprintln!("[server] {e}");
        }
        listening(false);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::tests::offline_state;
    use axum::body::Body;
    use http_body_util::BodyExt;
    use serde_json::{json, Value};
    use std::sync::atomic::AtomicUsize;
    use std::sync::Arc;
    use tower::ServiceExt;

    #[derive(Clone)]
    struct TestBackend(Arc<(AppState, AtomicUsize)>);

    impl Backend for TestBackend {
        fn app_state(&self) -> &AppState {
            &self.0 .0
        }
        fn changed(&self) {
            self.0 .1.fetch_add(1, Ordering::Relaxed);
        }
    }

    impl TestBackend {
        fn new() -> Self {
            Self(Arc::new((offline_state(), AtomicUsize::new(0))))
        }
        fn changes(&self) -> usize {
            self.0 .1.load(Ordering::Relaxed)
        }
        fn token(&self) -> String {
            self.app_state().pairing_token()
        }
    }

    fn req(method: Method, path: &str) -> axum::http::request::Builder {
        Request::builder().method(method).uri(path).header(HOST, format!("127.0.0.1:{PORT}"))
    }

    fn post_json(token: Option<&str>, body: Value) -> Request {
        let mut r = req(Method::POST, "/problems").header(CONTENT_TYPE, "application/json");
        if let Some(t) = token {
            r = r.header(AUTHORIZATION, format!("Bearer {t}"));
        }
        r.body(Body::from(body.to_string())).unwrap()
    }

    async fn send(b: &TestBackend, request: Request) -> (StatusCode, HeaderMap, Value) {
        let res = router(b.clone()).oneshot(request).await.unwrap();
        let (status, headers) = (res.status(), res.headers().clone());
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        (status, headers, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
    }

    #[tokio::test]
    async fn health_ok() {
        let b = TestBackend::new();
        let (status, _, body) = send(&b, req(Method::GET, "/health").body(Body::empty()).unwrap()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["ok"], true);
    }

    #[tokio::test]
    async fn add_requires_token() {
        let b = TestBackend::new();
        let (status, _, body) = send(&b, post_json(None, json!({ "input": "two-sum" }))).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_eq!(body["kind"], "unauthorized");

        let (status, _, _) = send(&b, post_json(Some("malo"), json!({ "input": "two-sum" }))).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_eq!(b.changes(), 0);
        assert!(b.app_state().db.get_by_slug("two-sum").unwrap().is_none());
    }

    #[tokio::test]
    async fn pairing_checks_token() {
        let b = TestBackend::new();
        let with = |t: Option<String>| {
            let mut r = req(Method::GET, "/pairing");
            if let Some(t) = t {
                r = r.header(AUTHORIZATION, format!("Bearer {t}"));
            }
            r.body(Body::empty()).unwrap()
        };
        let (status, _, _) = send(&b, with(None)).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (status, _, _) = send(&b, with(Some("malo".into()))).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (status, _, _) = send(&b, with(Some(b.token()))).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    #[tokio::test]
    async fn add_lookup_and_duplicate() {
        let b = TestBackend::new();
        let token = b.token();

        let (status, _, body) = send(&b, req(Method::GET, "/problems/two-sum").body(Body::empty()).unwrap()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, json!({ "exists": false, "status": null }));

        let input = json!({ "input": "https://leetcode.com/problems/two-sum/", "priority": 2, "note": "repasar" });
        let (status, _, body) = send(&b, post_json(Some(&token), input)).await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(body["slug"], "two-sum");
        assert_eq!(body["source"], "extension");
        assert_eq!(body["priority"], 2);
        assert_eq!(b.changes(), 1);

        let (_, _, body) = send(&b, req(Method::GET, "/problems/two-sum").body(Body::empty()).unwrap()).await;
        assert_eq!(body, json!({ "exists": true, "status": "todo" }));

        let (status, _, body) = send(&b, post_json(Some(&token), json!({ "input": "two-sum" }))).await;
        assert_eq!(status, StatusCode::CONFLICT);
        assert_eq!(body["kind"], "duplicate");
        assert_eq!(b.changes(), 1);
    }

    #[tokio::test]
    async fn invalid_input_is_400() {
        let b = TestBackend::new();
        let token = b.token();
        let (status, _, body) = send(&b, post_json(Some(&token), json!({ "input": "https://google.com" }))).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(body["kind"], "invalid");

        let (status, _, _) = send(&b, post_json(Some(&token), json!({ "otra": 1 }))).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);

        let (status, _, _) = send(&b, req(Method::GET, "/problems/no%20vale").body(Body::empty()).unwrap()).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn cors_only_for_extensions() {
        let b = TestBackend::new();
        let preflight = |origin: &str| {
            req(Method::OPTIONS, "/problems")
                .header("origin", origin)
                .header("access-control-request-method", "POST")
                .header("access-control-request-headers", "authorization,content-type")
                .body(Body::empty())
                .unwrap()
        };
        for origin in ["chrome-extension://abc", "moz-extension://1234-abcd"] {
            let (_, headers, _) = send(&b, preflight(origin)).await;
            assert_eq!(headers.get("access-control-allow-origin").unwrap(), origin);
        }
        let (_, headers, _) = send(&b, preflight("https://evil.com")).await;
        assert!(headers.get("access-control-allow-origin").is_none());
    }

    #[tokio::test]
    async fn foreign_host_is_forbidden() {
        let b = TestBackend::new();
        let r = Request::builder().uri("/health").header(HOST, "evil.com:27412").body(Body::empty()).unwrap();
        let (status, _, _) = send(&b, r).await;
        assert_eq!(status, StatusCode::FORBIDDEN);
        let r = Request::builder().uri("/health").header(HOST, format!("localhost:{PORT}")).body(Body::empty()).unwrap();
        assert_eq!(send(&b, r).await.0, StatusCode::OK);
    }
}
