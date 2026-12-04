//! Ajustes de la app (username, sync, notificación, autostart), guardados con `tauri-plugin-store`.

use crate::error::AppError;
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Runtime};
use tauri_plugin_store::StoreExt;

const STORE_FILE: &str = "settings.json";
const KEY: &str = "settings";
/// Último día en que se mostró la notificación diaria ("AAAA-MM-DD"), para no repetirla al reiniciar.
const LAST_NOTIFIED_KEY: &str = "lastNotifiedDate";
/// Token con el que la extensión del navegador se autentica ante la API local (Fase 3).
const TOKEN_KEY: &str = "pairingToken";

/// Intervalos de sincronización permitidos, en minutos.
pub const SYNC_INTERVALS: [u32; 4] = [15, 30, 60, 120];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Username público de LeetCode. `None` = sincronización desactivada.
    pub username: Option<String>,
    pub sync_interval_min: u32,
    pub notify_enabled: bool,
    /// Hora local de la notificación diaria, "HH:MM".
    pub notify_time: String,
    /// Problemas sugeridos en la notificación (1 a 3).
    pub notify_count: u8,
    pub autostart: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            username: None,
            sync_interval_min: 30,
            notify_enabled: true,
            notify_time: "09:00".into(),
            notify_count: 3,
            autostart: false,
        }
    }
}

/// "HH:MM" → (hora, minuto).
pub fn parse_hhmm(s: &str) -> Option<(u32, u32)> {
    let (h, m) = s.trim().split_once(':')?;
    if h.is_empty() || h.len() > 2 || m.len() != 2 {
        return None;
    }
    let (h, m) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some((h, m))
}

/// Acepta el username o la URL del perfil (`leetcode.com/u/<user>/`). `Ok(None)` si está vacío.
pub fn parse_username(input: &str) -> Result<Option<String>, AppError> {
    let s = input.trim();
    let s = match s.find("leetcode.com/u/").or_else(|| s.find("leetcode.com/")) {
        Some(i) => {
            let rest = &s[i..];
            let rest = rest.strip_prefix("leetcode.com/u/").or_else(|| rest.strip_prefix("leetcode.com/")).unwrap_or(rest);
            rest.split(['/', '?', '#']).next().unwrap_or("")
        }
        None => s,
    };
    if s.is_empty() {
        return Ok(None);
    }
    let valid = s.len() <= 50 && s.chars().all(|c| c.is_ascii_alphanumeric() || "_-.".contains(c));
    if valid {
        Ok(Some(s.to_string()))
    } else {
        Err(AppError::Invalid(format!("«{s}» no parece un usuario de LeetCode")))
    }
}

impl Settings {
    /// Valida y normaliza (recorta el username, formatea la hora como "HH:MM").
    pub fn normalized(self) -> Result<Self, AppError> {
        let username = match self.username.as_deref() {
            Some(u) => parse_username(u)?,
            None => None,
        };
        if !SYNC_INTERVALS.contains(&self.sync_interval_min) {
            return Err(AppError::Invalid(format!("intervalo de sincronización inválido: {}", self.sync_interval_min)));
        }
        let (h, m) = parse_hhmm(&self.notify_time)
            .ok_or_else(|| AppError::Invalid(format!("hora inválida: «{}» (usa HH:MM)", self.notify_time)))?;
        if !(1..=3).contains(&self.notify_count) {
            return Err(AppError::Invalid(format!("número de sugerencias inválido: {}", self.notify_count)));
        }
        Ok(Self { username, notify_time: format!("{h:02}:{m:02}"), ..self })
    }
}

/// Lee los ajustes guardados. Si no hay o están corruptos, devuelve los de por defecto.
pub fn load<R: Runtime>(app: &AppHandle<R>) -> Settings {
    let Ok(store) = app.store(STORE_FILE) else {
        return Settings::default();
    };
    store
        .get(KEY)
        .and_then(|v| serde_json::from_value::<Settings>(v).ok())
        .and_then(|s| s.normalized().ok())
        .unwrap_or_default()
}

pub fn save<R: Runtime>(app: &AppHandle<R>, settings: &Settings) -> Result<(), AppError> {
    let store = app.store(STORE_FILE).map_err(|e| AppError::Settings(e.to_string()))?;
    let value = serde_json::to_value(settings).map_err(|e| AppError::Settings(e.to_string()))?;
    store.set(KEY, value);
    store.save().map_err(|e| AppError::Settings(e.to_string()))
}

pub fn load_last_notified<R: Runtime>(app: &AppHandle<R>) -> Option<NaiveDate> {
    let value = app.store(STORE_FILE).ok()?.get(LAST_NOTIFIED_KEY)?;
    NaiveDate::parse_from_str(value.as_str()?, "%Y-%m-%d").ok()
}

pub fn save_last_notified<R: Runtime>(app: &AppHandle<R>, date: NaiveDate) -> Result<(), AppError> {
    let store = app.store(STORE_FILE).map_err(|e| AppError::Settings(e.to_string()))?;
    store.set(LAST_NOTIFIED_KEY, date.format("%Y-%m-%d").to_string());
    store.save().map_err(|e| AppError::Settings(e.to_string()))
}

/// 32 bytes aleatorios en hexadecimal (64 caracteres).
pub fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("el sistema no da números aleatorios");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn valid_token(t: &str) -> bool {
    t.len() == 64 && t.chars().all(|c| c.is_ascii_hexdigit())
}

/// Lee el token de emparejamiento; si no hay (o está corrupto), crea uno y lo guarda.
pub fn load_or_create_token<R: Runtime>(app: &AppHandle<R>) -> String {
    let stored = app
        .store(STORE_FILE)
        .ok()
        .and_then(|store| store.get(TOKEN_KEY))
        .and_then(|v| v.as_str().map(str::to_string))
        .filter(|t| valid_token(t));
    if let Some(token) = stored {
        return token;
    }
    let token = generate_token();
    if let Err(e) = save_token(app, &token) {
        eprintln!("[settings] {e}");
    }
    token
}

pub fn save_token<R: Runtime>(app: &AppHandle<R>, token: &str) -> Result<(), AppError> {
    let store = app.store(STORE_FILE).map_err(|e| AppError::Settings(e.to_string()))?;
    store.set(TOKEN_KEY, token);
    store.save().map_err(|e| AppError::Settings(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hhmm() {
        assert_eq!(parse_hhmm("09:00"), Some((9, 0)));
        assert_eq!(parse_hhmm("9:05"), Some((9, 5)));
        assert_eq!(parse_hhmm(" 23:59 "), Some((23, 59)));
        for bad in ["24:00", "12:60", "12", "12:5", "ab:cd", "", ":30", "123:00"] {
            assert_eq!(parse_hhmm(bad), None, "{bad}");
        }
    }

    #[test]
    fn username_and_profile_url() {
        assert_eq!(parse_username("  alguien_1 ").unwrap().as_deref(), Some("alguien_1"));
        assert_eq!(parse_username("https://leetcode.com/u/alguien/").unwrap().as_deref(), Some("alguien"));
        assert_eq!(parse_username("leetcode.com/alguien").unwrap().as_deref(), Some("alguien"));
        assert_eq!(parse_username("   ").unwrap(), None);
        assert!(parse_username("con espacios").is_err());
    }

    #[test]
    fn normalized_validates() {
        let s = Settings { username: Some(" yo ".into()), notify_time: "7:30".into(), ..Default::default() }.normalized().unwrap();
        assert_eq!(s.username.as_deref(), Some("yo"));
        assert_eq!(s.notify_time, "07:30");
        assert_eq!(Settings { username: Some("".into()), ..Default::default() }.normalized().unwrap().username, None);

        assert!(Settings { sync_interval_min: 7, ..Default::default() }.normalized().is_err());
        assert!(Settings { notify_time: "25:00".into(), ..Default::default() }.normalized().is_err());
        assert!(Settings { notify_count: 0, ..Default::default() }.normalized().is_err());
        assert!(Settings { notify_count: 4, ..Default::default() }.normalized().is_err());
    }

    #[test]
    fn tokens_are_random_hex() {
        let (a, b) = (generate_token(), generate_token());
        assert!(valid_token(&a), "{a}");
        assert_ne!(a, b);
        assert!(!valid_token("corto"));
    }

    #[test]
    fn missing_fields_use_defaults() {
        let s: Settings = serde_json::from_str(r#"{ "username": "yo" }"#).unwrap();
        assert_eq!(s, Settings { username: Some("yo".into()), ..Default::default() });
    }
}
