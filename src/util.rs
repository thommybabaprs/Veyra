//! Yollar ve Windows yardımcıları: pencere açmadan süreç başlatma, açık süreç listesi,
//! yönetici izniyle (UAC) çalıştırma, bağlantı/klasör açma.
use std::collections::HashSet;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

/// CREATE_NO_WINDOW: konsol penceresi hiç oluşturulmaz.
pub const NO_WINDOW: u32 = 0x0800_0000;

/// Uygulamanın yanındaki kaynak klasörü (apps.json, access, sound, vendor).
/// Kurulu kopyada exe'nin klasörüdür; geliştirirken projedeki `resources` klasörü kullanılır.
pub fn res() -> &'static Path {
    static ROOT: OnceLock<PathBuf> = OnceLock::new();
    ROOT.get_or_init(|| {
        if let Some(dir) = std::env::current_exe()
            .ok()
            .and_then(|e| e.parent().map(Path::to_path_buf))
        {
            if !cfg!(debug_assertions) || dir.join("resources/sound/modes.json").is_file() {
                return dir.join("resources");
            }
        }
        #[cfg(debug_assertions)]
        return Path::new(env!("CARGO_MANIFEST_DIR")).join("resources");
        #[cfg(not(debug_assertions))]
        std::process::exit(1)
    })
}

/// Ayar klasörü. Electron sürümüyle aynı yer (AppData\Roaming\Veyra): ayarlar kaybolmadan geçilir.
pub fn user_data() -> PathBuf {
    let d = PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join("Veyra");
    let _ = std::fs::create_dir_all(&d);
    d
}

pub fn exe_path() -> String {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default()
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn mtime_ms(m: &std::fs::Metadata) -> f64 {
    m.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs_f64() * 1000.0)
        .unwrap_or(0.0)
}

/// Pencere açmayan komut.
pub fn cmd(exe: impl AsRef<OsStr>) -> Command {
    let mut c = Command::new(exe);
    c.creation_flags(NO_WINDOW);
    c
}

/// Komutu çalıştırır, başarılıysa çıktısını verir.
pub fn output(mut c: Command) -> Option<String> {
    let o = c.output().ok()?;
    if !o.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&o.stdout).trim().to_string())
}

pub fn wide(s: &OsStr) -> Vec<u16> {
    s.encode_wide().chain(std::iter::once(0)).collect()
}

/// Açık süreçlerin exe adları (küçük harf). tasklist çalıştırmadan, doğrudan Windows'tan okunur.
pub fn process_names() -> HashSet<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
    let mut set = HashSet::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return set;
        }
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(snap, &mut e) != 0 {
            loop {
                let len = e
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(e.szExeFile.len());
                set.insert(String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase());
                if Process32NextW(snap, &mut e) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);
    }
    set
}

/// Yönetici izniyle (UAC) çalıştırır ve bitmesini bekler. İzin verilmezse Err döner.
pub fn run_elevated(file: &Path, params: &str) -> Result<u32, String> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        GetExitCodeProcess, WaitForSingleObject, INFINITE,
    };
    use windows_sys::Win32::UI::Shell::{
        ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW,
    };
    let verb = wide(OsStr::new("runas"));
    let f = wide(file.as_os_str());
    let p = wide(OsStr::new(params));
    unsafe {
        let mut info: SHELLEXECUTEINFOW = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<SHELLEXECUTEINFOW>() as u32;
        info.fMask = SEE_MASK_NOCLOSEPROCESS;
        info.lpVerb = verb.as_ptr();
        info.lpFile = f.as_ptr();
        info.lpParameters = p.as_ptr();
        info.nShow = 0; // SW_HIDE
        if ShellExecuteExW(&mut info) == 0 || info.hProcess.is_null() {
            return Err("Yönetici izni verilmedi".into());
        }
        WaitForSingleObject(info.hProcess, INFINITE);
        let mut code = 0u32;
        GetExitCodeProcess(info.hProcess, &mut code);
        CloseHandle(info.hProcess);
        Ok(code)
    }
}

/// Bağlantıyı varsayılan tarayıcıda, ayar sayfasını (ms-settings:) Windows'ta açar.
pub fn open_external(target: &str) {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    let verb = wide(OsStr::new("open"));
    let t = wide(OsStr::new(target));
    unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            t.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        );
    }
}

/// Dosyayı Explorer'da seçili gösterir.
pub fn reveal(p: &Path) {
    let mut arg = std::ffi::OsString::from("/select,\"");
    arg.push(p.as_os_str());
    arg.push("\"");
    let mut c = Command::new("explorer.exe");
    c.raw_arg(arg);
    let _ = c.spawn();
}

/// Explorer'a dosya ilişkilendirmesi değişti haberi (sağ tık menüsü hemen yenilensin).
pub fn notify_assoc_changed() {
    use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
    unsafe {
        SHChangeNotify(
            SHCNE_ASSOCCHANGED as _,
            SHCNF_IDLIST as _,
            std::ptr::null(),
            std::ptr::null(),
        )
    }
}
