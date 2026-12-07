use serde::{ser::SerializeStruct, Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("«{0}» ya está en tu lista")]
    Duplicate(String),
    #[error("{0}")]
    Invalid(String),
    #[error("no encontrado")]
    NotFound,
    #[error("LeetCode no tiene un problema «{0}»")]
    UnknownProblem(String),
    #[error("error de base de datos: {0}")]
    Db(String),
    #[error("{0}")]
    Network(String),
    #[error("LeetCode no tiene un usuario «{0}»")]
    UserNotFound(String),
    #[error("no se pudieron guardar los ajustes: {0}")]
    Settings(String),
    #[error("no se pudo mostrar la notificación: {0}")]
    Notify(String),
    #[error("token de emparejamiento inválido; cópialo de nuevo desde Ajustes")]
    Unauthorized,
    #[error("{0}")]
    File(String),
}

impl From<crate::leetcode::LeetCodeError> for AppError {
    fn from(e: crate::leetcode::LeetCodeError) -> Self {
        use crate::leetcode::LeetCodeError;
        match e {
            LeetCodeError::Http(_) => AppError::Network("No se pudo conectar con LeetCode. Revisa tu conexión.".into()),
            LeetCodeError::BadResponse(m) => AppError::Network(format!("LeetCode respondió algo inesperado: {m}")),
        }
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        AppError::Db(e.to_string())
    }
}

impl AppError {
    fn kind(&self) -> &'static str {
        match self {
            AppError::Duplicate(_) => "duplicate",
            AppError::Invalid(_) => "invalid",
            AppError::NotFound => "not_found",
            AppError::UnknownProblem(_) => "unknown_problem",
            AppError::Db(_) => "db",
            AppError::Network(_) => "network",
            AppError::UserNotFound(_) => "user_not_found",
            AppError::Settings(_) => "settings",
            AppError::Notify(_) => "notify",
            AppError::Unauthorized => "unauthorized",
            AppError::File(_) => "file",
        }
    }
}

/// Se manda a la UI como `{ kind, message }`.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        let mut st = s.serialize_struct("AppError", 2)?;
        st.serialize_field("kind", self.kind())?;
        st.serialize_field("message", &self.to_string())?;
        st.end()
    }
}
