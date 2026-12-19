//! Sound: Equalizer APO ses motoruna yazılan ayar dosyası (audio-engine.cjs) ve hangi modun çalacağına
//! karar veren durum yöneticisi (manager.cjs). Davranış Electron sürümüyle birebir aynıdır:
//!  - Yoğunluk: modun EQ kazançlarını ve efektlerin nötrden sapmasını %0–%200 arası ölçekler.
//!  - Karşılaştır: basılı tutulduğu sürece motor geçici olarak efektsiz çalışır (ayar kaydedilmez).
//!  - Önizleme: düzenleyicide değiştirilen değerler kaydedilmeden duyulur.
//!  - Kendi ayarların: kullanıcının kaydettiği modlar ("benim" grubu).
//!  - Otomatik: açık uygulamaya ya da ses cihazına göre mod seçer; elle seçim o durum değişene kadar önceliklidir.
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashSet};
use std::path::PathBuf;
use std::sync::OnceLock;

const FREQS: [u32; 10] = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
/// GZL DSP çekirdek parametreleri, hepsi 0..1. Sıra önemlidir (VSTPlugin satırı bu sırayla yazılır).
pub const FX: [(&str, f64); 13] = [
    ("ceil", 0.975),
    ("comp", 0.0),
    ("punch", 0.5),
    ("bass", 0.0),
    ("air", 0.0),
    ("voice", 0.0),
    ("width", 0.4),
    ("xfeed", 0.0),
    ("space", 0.0),
    ("room", 0.5),
    ("warmth", 0.0),
    ("depth", 0.0),
    ("level", 0.0),
];
const MAX_CUSTOMS: usize = 8;
type Fx = [f64; 13];

fn fx_defaults() -> Fx {
    let mut f = [0.0; 13];
    for (i, (_, v)) in FX.iter().enumerate() {
        f[i] = *v;
    }
    f
}
fn fx_index(k: &str) -> Option<usize> {
    FX.iter().position(|(n, _)| *n == k)
}
fn fx_to_json(f: &Fx) -> Value {
    let mut m = Map::new();
    for (i, (k, _)) in FX.iter().enumerate() {
        m.insert(k.to_string(), json!(f[i]));
    }
    Value::Object(m)
}
/// Bir JSON nesnesindeki efekt değerlerini varsayılanların üstüne koyar (yalnızca bilinen anahtarlar).
fn fx_from_json(v: &Value, base: Fx) -> Fx {
    let mut f = base;
    if let Some(o) = v.as_object() {
        for (k, x) in o {
            if let (Some(i), Some(n)) = (fx_index(k), x.as_f64()) {
                f[i] = n;
            }
        }
    }
    f
}
fn clamp(v: f64, a: f64, b: f64) -> f64 {
    v.max(a).min(b)
}
fn round_to(v: f64, d: i32) -> f64 {
    let p = 10f64.powi(d);
    (v * p).round() / p
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Filter {
    #[serde(rename = "type")]
    pub kind: String,
    pub fc: f64,
    pub gain: f64,
    pub q: f64,
}

/// Motora yazılacak durum.
pub struct EngineState {
    enabled: bool,
    volume: f64,
    bands: [f64; 10],
    fx: Fx,
    filters: Vec<Filter>,
}

fn validate(s: &EngineState) -> Result<(), String> {
    let fin = |v: f64, a: f64, b: f64| v.is_finite() && v >= a && v <= b;
    if !fin(s.volume, 0.0, 1000.0) || s.bands.iter().any(|v| !fin(*v, -15.0, 15.0)) {
        return Err("Geçersiz ses ayarı.".into());
    }
    if s.fx.iter().any(|v| !fin(*v, 0.0, 1.0)) {
        return Err("Geçersiz efekt ayarı.".into());
    }
    if s.filters.len() > 8
        || s.filters.iter().any(|f| {
            !["LSC", "HSC", "PK"].contains(&f.kind.as_str())
                || !fin(f.fc, 20.0, 20000.0)
                || !fin(f.gain, -15.0, 15.0)
                || !fin(f.q, 0.1, 10.0)
        })
    {
        return Err("Geçersiz filtre ayarı.".into());
    }
    Ok(())
}

fn render(s: &EngineState, plugin: Option<&PathBuf>) -> String {
    if !s.enabled {
        return "# GZL Sound — bypass\r\nPreamp: 0 dB\r\n".into();
    }
    let db = if s.volume == 0.0 {
        -120.0
    } else {
        20.0 * (s.volume / 100.0).log10()
    };
    let mut lines = vec!["# GZL Sound — managed configuration".to_string()];
    let filter_lines = |from: usize| -> Vec<String> {
        s.filters
            .iter()
            .filter(|f| f.gain != 0.0)
            .enumerate()
            .map(|(i, f)| {
                format!(
                    "Filter {}: ON {} Fc {} Hz Gain {:.1} dB Q {:.2}",
                    from + i,
                    f.kind,
                    f.fc.round(),
                    f.gain,
                    f.q
                )
            })
            .collect()
    };
    let band_lines = || {
        s.bands
            .iter()
            .enumerate()
            .map(|(i, v)| {
                format!(
                    "Filter {}: ON PK Fc {} Hz Gain {:.1} dB Q 1.41",
                    i + 1,
                    FREQS[i],
                    v
                )
            })
            .collect::<Vec<_>>()
    };
    if let Some(plugin) = plugin {
        // DSP çekirdeği kazancı ve sınırlamayı kendisi yönetir; EQ yükseltmeleri çıkışı asla kırpmaz.
        lines.push(if s.volume == 0.0 {
            "Preamp: -120 dB".into()
        } else {
            "Preamp: 0 dB".into()
        });
        lines.extend(band_lines());
        lines.extend(filter_lines(11));
        let gain = clamp((db + 40.0) / 64.0, 0.0, 1.0);
        let mut params = format!("gain {gain:.4}");
        for (i, (k, _)) in FX.iter().enumerate() {
            params.push_str(&format!(" {k} {:.4}", s.fx[i]));
        }
        lines.push(format!(
            "VSTPlugin: Library \"{}\" {}",
            plugin.display(),
            params
        ));
    } else {
        // DSP çekirdeği olmayan eski motor: EQ yükseltmeleri kazancın üstüne kırpma eklemesin.
        let headroom = s.bands.iter().cloned().fold(0.0, f64::max)
            + s.filters.iter().map(|f| f.gain).fold(0.0, f64::max);
        lines.push(format!("Preamp: {:.4} dB", db - headroom));
        lines.extend(band_lines());
        lines.extend(filter_lines(11));
    }
    lines.join("\r\n") + "\r\n"
}

/// Equalizer APO bağlantısı (Program Files\GZL Sound Audio).
pub struct Engine {
    config: PathBuf,
    target: PathBuf,
    plugin: Option<PathBuf>,
}

impl Engine {
    pub fn new() -> Self {
        let root = PathBuf::from(
            std::env::var_os("ProgramFiles").unwrap_or_else(|| "C:\\Program Files".into()),
        )
        .join("GZL Sound Audio");
        let plugin =
            std::fs::read_to_string(crate::util::res().join("sound").join("manifest.json"))
                .ok()
                .and_then(|s| serde_json::from_str::<Value>(s.trim_start_matches('\u{feff}')).ok())
                .and_then(|m| {
                    m["sha256"]
                        .as_str()
                        .map(|h| format!("gzl-dsp-{}.dll", h[..12.min(h.len())].to_lowercase()))
                })
                .map(|n| root.join("plugins").join(n));
        Engine {
            config: root.join("config").join("config.txt"),
            target: root.join("config").join("gzl-sound.txt"),
            plugin,
        }
    }
    fn has_plugin(&self) -> bool {
        self.plugin.as_ref().map(|p| p.exists()).unwrap_or(false)
    }
    /// {ready, code, message}
    pub fn status(&self) -> (bool, &'static str, &'static str) {
        let Ok(cfg) = std::fs::read_to_string(&self.config) else {
            return (false, "missing", "Sistem ses motoru kurulmalı");
        };
        static RE: OnceLock<Regex> = OnceLock::new();
        let linked = RE
            .get_or_init(|| Regex::new(r"(?mi)^\s*Include:\s*gzl-sound\.txt\s*$").unwrap())
            .is_match(&cfg);
        if !linked || !self.target.exists() {
            return (false, "unlinked", "GZL bağlantısı kurulmalı");
        }
        if std::fs::OpenOptions::new()
            .write(true)
            .open(&self.target)
            .is_err()
        {
            return (false, "permission", "GZL yazma izni kurulmalı");
        }
        (true, "linked", "Motor bağlantısı hazır")
    }
    pub fn write(&self, s: &EngineState) -> Result<(), String> {
        validate(s)?;
        if !self.status().0 {
            return Err("Önce sistem sesi kurulumunu tamamla.".into());
        }
        let plugin = if self.has_plugin() {
            self.plugin.as_ref()
        } else {
            None
        };
        std::fs::write(&self.target, render(s, plugin)).map_err(|e| e.to_string())
    }
    pub fn reset(&self) {
        if self.status().0 {
            let n = EngineState {
                enabled: false,
                volume: 100.0,
                bands: [0.0; 10],
                fx: fx_defaults(),
                filters: vec![],
            };
            let _ = std::fs::write(&self.target, render(&n, None));
        }
    }
}

// ------------------------------------------------------------------ modlar ve durum

#[derive(Clone)]
struct Mode {
    id: String,
    name: String,
    desc: String,
    group: String,
    bands: [f64; 10],
    fx: Fx,
    filters: Vec<Filter>,
    base: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
struct Custom {
    id: String,
    name: String,
    bands: Vec<f64>,
    fx: Value,
    base: Option<String>,
}

#[derive(Clone, Serialize, Deserialize, Default)]
struct AppRule {
    exe: String,
    label: String,
    mode: String,
}
#[derive(Clone, Serialize, Deserialize, Default)]
struct Auto {
    devices: BTreeMap<String, String>,
    apps: Vec<AppRule>,
}

#[derive(Clone, Serialize)]
struct Persisted {
    enabled: bool,
    volume: f64,
    mode: String,
    intensity: f64,
    customs: Vec<Custom>,
    auto: Auto,
}

pub struct Manager {
    engine: Engine,
    builtins: Vec<Mode>,
    file: PathBuf,
    pub enabled: bool,
    volume: f64,
    mode: String,
    intensity: f64,
    customs: Vec<Custom>,
    auto: Auto,
    device_id: Option<String>,
    device_name: String,
    apps: HashSet<String>,
    suppress: Option<String>,
    bypass: bool,
    preview: Option<Mode>,
}

fn num(v: &Value, d: f64) -> f64 {
    v.as_f64().filter(|x| x.is_finite()).unwrap_or(d)
}
fn bands10(v: &[f64]) -> [f64; 10] {
    let mut b = [0.0; 10];
    for (i, x) in v.iter().take(10).enumerate() {
        b[i] = *x;
    }
    b
}

fn parse_builtin(v: &Value) -> Option<Mode> {
    let bands: Vec<f64> = v["bands"]
        .as_array()?
        .iter()
        .map(|x| x.as_f64().unwrap_or(0.0))
        .collect();
    Some(Mode {
        id: v["id"].as_str()?.to_string(),
        name: v["name"].as_str().unwrap_or("").to_string(),
        desc: v["desc"].as_str().unwrap_or("").to_string(),
        group: v["group"].as_str().unwrap_or("").to_string(),
        bands: bands10(&bands),
        fx: fx_from_json(&v["fx"], fx_defaults()),
        filters: serde_json::from_value(v["filters"].clone()).unwrap_or_default(),
        base: None,
    })
}

/// Kullanıcının kaydettiği ayarı doğrular ve sınırlar (manager.cjs cleanCustom).
fn clean_custom(c: &Value) -> Option<Custom> {
    static ID: OnceLock<Regex> = OnceLock::new();
    let id = c["id"].as_str()?;
    if !ID
        .get_or_init(|| Regex::new(r"^c[a-z0-9]{4,16}$").unwrap())
        .is_match(id)
    {
        return None;
    }
    let b = c["bands"].as_array()?;
    if b.len() != 10 {
        return None;
    }
    let bands: Vec<f64> = b.iter().map(|v| clamp(num(v, 0.0), -12.0, 12.0)).collect();
    let mut fx = fx_defaults();
    if let Some(o) = c["fx"].as_object() {
        for (k, v) in o {
            if k == "ceil" {
                continue;
            }
            if let (Some(i), Some(n)) = (fx_index(k), v.as_f64()) {
                fx[i] = clamp(n, 0.0, 1.0);
            }
        }
    }
    let raw = match &c["name"] {
        Value::String(s) if !s.is_empty() => s.clone(),
        Value::Null => "Ayarım".to_string(),
        Value::String(_) => "Ayarım".to_string(),
        other => other.to_string(),
    };
    let name: String = raw.trim().chars().take(24).collect();
    Some(Custom {
        id: id.to_string(),
        name: if name.is_empty() {
            "Ayarım".into()
        } else {
            name
        },
        bands,
        fx: fx_to_json(&fx),
        base: c["base"].as_str().map(String::from),
    })
}

fn clean_auto(a: &Value) -> Auto {
    static DEV: OnceLock<Regex> = OnceLock::new();
    static EXE: OnceLock<Regex> = OnceLock::new();
    let dev = DEV.get_or_init(|| Regex::new(r"^\{[a-fA-F0-9-]{36}\}$").unwrap());
    let exe = EXE.get_or_init(|| Regex::new(r"(?i)^[\w .()+-]{1,80}\.exe$").unwrap());
    let mut out = Auto::default();
    if let Some(o) = a["devices"].as_object() {
        for (k, v) in o {
            if let (true, Some(m)) = (dev.is_match(k), v.as_str()) {
                out.devices.insert(k.clone(), m.to_string());
            }
        }
    }
    if let Some(arr) = a["apps"].as_array() {
        for r in arr {
            let (Some(e), Some(m)) = (r["exe"].as_str(), r["mode"].as_str()) else {
                continue;
            };
            if !exe.is_match(e) {
                continue;
            }
            let label = r["label"].as_str().unwrap_or(e).chars().take(40).collect();
            out.apps.push(AppRule {
                exe: e.to_string(),
                label,
                mode: m.to_string(),
            });
            if out.apps.len() >= 24 {
                break;
            }
        }
    }
    out
}

fn base36(mut n: u64) -> String {
    const D: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut s = Vec::new();
    loop {
        s.push(D[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    s.reverse();
    String::from_utf8(s).unwrap()
}

struct Active {
    mode: String,
    by: &'static str,
    label: String,
}

impl Manager {
    pub fn new() -> Self {
        let modes: Value =
            std::fs::read_to_string(crate::util::res().join("sound").join("modes.json"))
                .ok()
                .and_then(|s| serde_json::from_str(s.trim_start_matches('\u{feff}')).ok())
                .unwrap_or(json!([]));
        let builtins = modes
            .as_array()
            .map(|a| a.iter().filter_map(parse_builtin).collect())
            .unwrap_or_default();
        let mut m = Manager {
            engine: Engine::new(),
            builtins,
            file: crate::util::user_data().join("sound.json"),
            enabled: false,
            volume: 100.0,
            mode: "normal".into(),
            intensity: 100.0,
            customs: vec![],
            auto: Auto::default(),
            device_id: None,
            device_name: String::new(),
            apps: HashSet::new(),
            suppress: None,
            bypass: false,
            preview: None,
        };
        m.load();
        m
    }
    pub fn engine(&self) -> &Engine {
        &self.engine
    }

    fn load(&mut self) {
        if let Some(j) = std::fs::read_to_string(&self.file)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(s.trim_start_matches('\u{feff}')).ok())
        {
            self.enabled =
                j["enabled"] == true && j["mode"].as_str().is_some_and(|id| id.starts_with("g25_"));
            self.volume = clamp(num(&j["volume"], 100.0).round(), 0.0, 300.0);
            self.mode = j["mode"].as_str().unwrap_or("normal").to_string();
            self.intensity = clamp(num(&j["intensity"], 100.0).round(), 0.0, 200.0);
            self.customs = j["customs"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .filter_map(clean_custom)
                        .take(MAX_CUSTOMS)
                        .collect()
                })
                .unwrap_or_default();
            if j["auto"].is_object() {
                self.auto = clean_auto(&j["auto"]);
            }
        }
        if self.find(&self.mode.clone()).is_none() {
            self.mode = "normal".into();
        }
        if self.enabled
            && (self.volume > 100.0 || !self.mode.starts_with("g25_") || self.write().is_err())
        {
            self.enabled = false;
        }
    }
    fn persist(&self) {
        let p = Persisted {
            enabled: self.enabled,
            volume: self.volume,
            mode: self.mode.clone(),
            intensity: self.intensity,
            customs: self.customs.clone(),
            auto: self.auto.clone(),
        };
        let _ = std::fs::write(&self.file, serde_json::to_string(&p).unwrap_or_default());
    }

    fn base_filters(&self, id: Option<&str>) -> Vec<Filter> {
        id.and_then(|i| self.builtins.iter().find(|m| m.id == i))
            .map(|m| m.filters.clone())
            .unwrap_or_default()
    }
    fn custom_mode(&self, c: &Custom) -> Mode {
        let b = c
            .base
            .as_deref()
            .and_then(|i| self.builtins.iter().find(|m| m.id == i));
        Mode {
            id: c.id.clone(),
            name: c.name.clone(),
            desc: match b {
                Some(b) => format!("Kendi ayarın ({} temelli).", b.name),
                None => "Kendi kaydettiğin ayar.".into(),
            },
            group: "benim".into(),
            bands: bands10(&c.bands),
            fx: fx_from_json(&c.fx, fx_defaults()),
            filters: self.base_filters(c.base.as_deref()),
            base: c.base.clone(),
        }
    }
    fn find(&self, id: &str) -> Option<Mode> {
        self.builtins
            .iter()
            .find(|m| m.id == id)
            .cloned()
            .or_else(|| {
                self.customs
                    .iter()
                    .find(|c| c.id == id)
                    .map(|c| self.custom_mode(c))
            })
    }
    pub fn list(&self) -> Value {
        let mut v: Vec<Value> = self
            .builtins
            .iter()
            .map(|m| json!({ "id": m.id, "name": m.name, "desc": m.desc, "group": m.group }))
            .collect();
        for c in &self.customs {
            let m = self.custom_mode(c);
            v.push(json!({ "id": m.id, "name": m.name, "desc": m.desc, "group": m.group }));
        }
        Value::Array(v)
    }
    pub fn detail(&self, id: &str) -> Value {
        match self.find(id) {
            None => Value::Null,
            Some(d) => {
                let custom = d.group == "benim";
                json!({ "id": d.id, "name": d.name, "bands": d.bands, "fx": fx_to_json(&d.fx), "custom": custom,
                        "base": if custom { json!(d.base) } else { json!(d.id) } })
            }
        }
    }
    pub fn auto_json(&self) -> Value {
        serde_json::to_value(&self.auto).unwrap_or(Value::Null)
    }
    pub fn has_app_rules(&self) -> bool {
        !self.auto.apps.is_empty()
    }

    fn context_rule(&self) -> Option<(String, String, &'static str, String)> {
        if let Some(r) = self
            .auto
            .apps
            .iter()
            .find(|r| self.apps.contains(&r.exe.to_lowercase()) && self.find(&r.mode).is_some())
        {
            return Some((
                format!("app:{}", r.exe.to_lowercase()),
                r.mode.clone(),
                "app",
                r.label.clone(),
            ));
        }
        let id = self.device_id.as_ref()?;
        let dm = self.auto.devices.get(id)?;
        if self.find(dm).is_some() {
            let label = if self.device_name.is_empty() {
                "bu cihaz".to_string()
            } else {
                self.device_name.clone()
            };
            return Some((format!("dev:{id}"), dm.clone(), "device", label));
        }
        None
    }
    /// Şu an gerçekten çalan mod ve nedeni
    fn active(&self) -> Active {
        if let Some((key, mode, by, label)) = self.context_rule() {
            if Some(&key) != self.suppress.as_ref() {
                return Active { mode, by, label };
            }
        }
        Active {
            mode: self.mode.clone(),
            by: "manual",
            label: String::new(),
        }
    }
    pub fn snapshot(&self) -> Value {
        let a = self.active();
        json!({ "enabled": self.enabled, "volume": self.volume, "mode": self.mode, "intensity": self.intensity,
                "active": { "mode": a.mode, "by": a.by, "label": a.label }, "bypass": self.bypass })
    }

    fn shape(def: &Mode, k: f64) -> ([f64; 10], Vec<Filter>, Fx) {
        let mut bands = [0.0; 10];
        for (i, v) in def.bands.iter().enumerate() {
            bands[i] = clamp(round_to(v * k, 2), -15.0, 15.0);
        }
        let filters = def
            .filters
            .iter()
            .map(|f| Filter {
                gain: clamp(round_to(f.gain * k, 2), -15.0, 15.0),
                ..f.clone()
            })
            .collect();
        let mut fx = fx_defaults();
        for (i, (key, n)) in FX.iter().enumerate() {
            if *key == "ceil" {
                continue;
            }
            fx[i] = clamp(round_to(n + (def.fx[i] - n) * k, 4), 0.0, 1.0);
        }
        (bands, filters, fx)
    }
    fn engine_state(&self) -> EngineState {
        if self.bypass || !self.enabled {
            return EngineState {
                enabled: false,
                volume: self.volume,
                bands: [0.0; 10],
                fx: fx_defaults(),
                filters: vec![],
            };
        }
        let def = self
            .preview
            .clone()
            .or_else(|| self.find(&self.active().mode))
            .or_else(|| self.find("normal"));
        match def {
            Some(d) => {
                let (bands, filters, fx) = Self::shape(&d, self.intensity / 100.0);
                EngineState {
                    enabled: true,
                    volume: self.volume,
                    bands,
                    fx,
                    filters,
                }
            }
            None => EngineState {
                enabled: true,
                volume: self.volume,
                bands: [0.0; 10],
                fx: fx_defaults(),
                filters: vec![],
            },
        }
    }
    fn write(&self) -> Result<(), String> {
        let st = self.engine_state();
        validate(&st)?;
        if !self.engine.status().0 {
            return Err("Ses motoru hazır değil".into());
        }
        self.engine.write(&st)
    }

    // ---- dışarıya açılan işlemler (her biri değişiklikten sonra snapshot döner; yayını çağıran yapar)
    pub fn set(&mut self, p: &Value) -> Result<Value, String> {
        if let Some(b) = p["enabled"].as_bool() {
            self.enabled = b;
        }
        if let Some(v) = p["volume"].as_f64() {
            self.volume = clamp(v.round(), 0.0, 300.0);
        }
        if let Some(v) = p["intensity"].as_f64() {
            self.intensity = clamp(v.round(), 0.0, 200.0);
        }
        if let Some(m) = p["mode"].as_str() {
            if self.find(m).is_some() {
                self.mode = m.to_string();
                // elle seçim, otomatik kuralı bu durum değişene kadar susturur
                self.suppress = self.context_rule().map(|r| r.0);
            }
        }
        self.preview = None;
        if !self.enabled && !self.engine.status().0 {
            self.persist();
            return Ok(self.snapshot());
        }
        if let Err(e) = self.write() {
            self.enabled = false;
            self.persist();
            return Err(e);
        }
        self.persist();
        Ok(self.snapshot())
    }
    pub fn set_bypass(&mut self, on: bool) {
        self.bypass = on;
        let _ = self.write();
    }
    pub fn set_preview(&mut self, def: &Value) -> Result<(), String> {
        if def.is_null() {
            self.preview = None;
        } else {
            let c = clean_custom(&json!({ "id": "cpreview", "name": "önizleme", "bands": def["bands"], "fx": def["fx"], "base": def["base"] }))
                .ok_or("Geçersiz ayar")?;
            let mut m = self.custom_mode(&c);
            m.filters = self.base_filters(c.base.as_deref());
            self.preview = Some(m);
        }
        if self.enabled {
            self.write()?;
        }
        Ok(())
    }
    pub fn save_custom(&mut self, c: &Value) -> Result<String, String> {
        let id = match c["id"].as_str() {
            Some(i) if self.customs.iter().any(|x| x.id == i) => i.to_string(),
            _ => format!("c{}", base36(crate::util::now_ms())),
        };
        let mut c2 = c.clone();
        c2["id"] = json!(id);
        let clean = clean_custom(&c2).ok_or("Geçersiz ayar")?;
        if let Some(i) = self.customs.iter().position(|x| x.id == id) {
            self.customs[i] = clean;
        } else {
            if self.customs.len() >= MAX_CUSTOMS {
                return Err(format!("En fazla {MAX_CUSTOMS} ayar kaydedebilirsin"));
            }
            self.customs.push(clean);
        }
        self.preview = None;
        self.set(&json!({ "mode": id }))?;
        Ok(id)
    }
    pub fn delete_custom(&mut self, id: &str) {
        self.customs.retain(|x| x.id != id);
        self.auto.devices.retain(|_, v| v != id);
        self.auto.apps.retain(|r| r.mode != id);
        if self.mode == id {
            self.mode = "normal".into();
        }
        self.preview = None;
        let _ = self.write();
        self.persist();
    }
    pub fn set_auto(&mut self, a: &Value) -> Value {
        self.auto = clean_auto(a);
        self.suppress = None;
        if self.enabled {
            let _ = self.write();
        }
        self.persist();
        self.auto_json()
    }
    /// Ortam değişti (ses cihazı ya da açık uygulamalar). Çalan mod değiştiyse true döner (yayın gerekir).
    pub fn set_context(
        &mut self,
        device: Option<(String, String)>,
        apps: Option<HashSet<String>>,
    ) -> bool {
        let before = self.active();
        let key_before = self.context_rule().map(|r| r.0);
        if let Some((id, name)) = device {
            self.device_id = Some(id);
            self.device_name = name;
        }
        if let Some(a) = apps {
            self.apps = a;
        }
        if self.context_rule().map(|r| r.0) != key_before {
            self.suppress = None;
        }
        let now = self.active();
        if now.mode != before.mode || now.by != before.by || now.label != before.label {
            if self.enabled {
                let _ = self.write();
            }
            return true;
        }
        false
    }
    pub fn off(&mut self) {
        self.enabled = false;
        self.bypass = false;
        self.preview = None;
        let _ = self.write();
        self.persist();
    }
    pub fn reset_engine(&self) {
        self.engine.reset();
    }
}
