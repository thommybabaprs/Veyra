use serde_json::Value;
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    OnceLock,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};
pub const CODES: [&str; 10] = ["tr", "en", "zh", "es", "hi", "pt", "bn", "ru", "ja", "vi"];
static CURRENT: AtomicUsize = AtomicUsize::new(1);
pub fn detect(country: &str, locale: &str) -> &'static str {
    match country {
        "TR" => "tr",
        "US" | "GB" | "AU" | "NZ" | "CA" | "IE" | "SG" | "PH" | "ZA" | "NG" | "KE" | "GH"
        | "JM" | "BZ" | "TT" | "BS" | "BB" | "AG" | "GD" | "GY" | "UG" | "ZM" | "ZW" | "LR"
        | "SL" | "BW" | "FJ" | "MT" | "GU" | "VI" => "en",
        "CN" | "TW" | "HK" | "MO" => "zh",
        "ES" | "MX" | "AR" | "BO" | "CL" | "CO" | "CR" | "CU" | "DO" | "EC" | "SV" | "GT"
        | "HN" | "NI" | "PA" | "PY" | "PE" | "PR" | "UY" | "VE" | "GQ" => "es",
        "IN" if locale.starts_with("bn") => "bn",
        "IN" => "hi",
        "PT" | "BR" | "AO" | "MZ" | "CV" | "GW" | "ST" | "TL" => "pt",
        "BD" => "bn",
        "RU" | "BY" => "ru",
        "JP" => "ja",
        "VN" => "vi",
        _ => CODES
            .into_iter()
            .find(|&s| Some(s) == locale.split(['-', '_']).next())
            .unwrap_or("en"),
    }
}
pub fn automatic() -> &'static str {
    let read = |path: &str, key: &str| {
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(path)
            .and_then(|k| k.get_value::<String, _>(key))
            .unwrap_or_default()
    };
    let locale = read(r"Control Panel\International", "LocaleName");
    let geo = read(r"Control Panel\International\Geo", "Name");
    let area = if geo.len() == 2 {
        geo.as_str()
    } else {
        locale.rsplit('-').next().unwrap_or("")
    };
    detect(&area.to_ascii_uppercase(), &locale.to_ascii_lowercase())
}
pub fn select(p: &Value, automatic: &str) {
    let code = p["language"]
        .as_str()
        .filter(|s| CODES.contains(s))
        .unwrap_or(automatic);
    CURRENT.store(
        CODES.iter().position(|s| *s == code).unwrap_or(1),
        Ordering::Relaxed,
    );
}
pub fn code() -> &'static str {
    CODES[CURRENT.load(Ordering::Relaxed)]
}
pub fn text(key: &str) -> &str {
    static TABLE: OnceLock<Value> = OnceLock::new();
    let table = TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("../languages.json")).unwrap_or_default()
    });
    table[code()][key].as_str().unwrap_or(key)
}
