use crate::{sound, util};
use serde_json::{json, Value};
use std::{fs, io::Write, os::windows::fs::OpenOptionsExt, path::Path, thread};
use tao::event_loop::EventLoopProxy;

const URL: &str =
    "https://downloads.sourceforge.net/project/equalizerapo/1.4.2/EqualizerAPO-x64-1.4.2.exe";
const SHA: &str = "7403BE7427BBE1936A40DDED082829B6E217FC4F5990FEE5CBA501F0AE055AFA";

fn install(step: &impl Fn(u32)) -> Result<(), u32> {
    let dir = std::env::temp_dir().join(format!("Veyra-{}-{}", std::process::id(), util::now_ms()));
    fs::create_dir(&dir).map_err(|_| 21u32)?;
    let path = dir.join("EqualizerAPO-x64-1.4.2.exe");
    let result = (|| {
        let sys =
            std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or(21u32)?).join("System32");
        step(1);
        let status = util::cmd(sys.join("curl.exe"))
            .args([
                "-q",
                "-fsSL",
                "--proto",
                "=https",
                "--max-time",
                "180",
                URL,
                "-o",
            ])
            .arg(&path)
            .status()
            .map_err(|_| 21u32)?;
        if !status.success() {
            return Err(21);
        }
        step(2);
        let _lock = fs::OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&path)
            .map_err(|_| 22u32)?;
        let mut hash = util::cmd(sys.join("WindowsPowerShell/v1.0/powershell.exe"));
        hash.env_remove("PSModulePath")
            .env("VEYRA_APO_PATH", &path)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "(Get-FileHash -Algorithm SHA256 -LiteralPath $env:VEYRA_APO_PATH).Hash",
            ]);
        if util::output(hash).unwrap_or_default().trim() != SHA {
            return Err(22);
        }
        step(3);
        let mut launch = util::cmd(sys.join("WindowsPowerShell/v1.0/powershell.exe"));
        let status=launch.env_remove("PSModulePath").env("VEYRA_APO_PATH",&path).args(["-NoProfile","-NonInteractive","-Command","$ErrorActionPreference='Stop'; $p=Start-Process -FilePath $env:VEYRA_APO_PATH -Verb RunAs -PassThru -Wait; exit $p.ExitCode"]).status().map_err(|_|1223u32)?;
        if !matches!(status.code(), Some(0 | 3010)) {
            return Err(1223);
        }
        Ok(())
    })();
    let _ = fs::remove_file(path);
    let _ = fs::remove_dir(dir);
    result
}

fn link(dir: &Path) -> std::io::Result<()> {
    let main = dir.join("config.txt");
    let target = dir.join("veyra.txt");
    let cfg = fs::read_to_string(&main)?;
    if !target.exists() {
        fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&target)?
            .write_all(b"# Veyra bypass\r\nPreamp: 0 dB\r\n")?;
    } else if !fs::read_to_string(&target)?.starts_with("# Veyra") {
        return Err(std::io::Error::other("Unmanaged file"));
    }
    if !regex::Regex::new(r"(?mi)^\s*Include:\s*veyra\.txt\s*$")
        .unwrap()
        .is_match(&cfg)
    {
        fs::OpenOptions::new()
            .append(true)
            .open(main)?
            .write_all(b"\r\n# Veyra\r\nInclude: veyra.txt\r\n")?;
    }
    Ok(())
}
pub fn start(proxy: EventLoopProxy<Value>, verify: bool) {
    thread::spawn(move || {
        let step = |n: u32| {
            let _ = proxy.send_event(
                json!({"cmd":"progress","arg":{"step":n,"running":true,"verify":verify}}),
            );
        };
        let root = sound::apo_root();
        let dll = root.join("EqualizerAPO.dll");
        let result = (|| {
            if verify {
                return if sound::Engine::new().status().0 {
                    Ok(0)
                } else {
                    Err(13u32)
                };
            }
            let fresh = !dll.is_file();
            if fresh {
                install(&step)?;
            }
            if !dll.is_file() {
                return Err(23);
            }
            step(4);
            link(&root.join("config")).map_err(|_| 24u32)?;
            if !sound::Engine::new().status().0 {
                return Err(24);
            }
            Ok(if fresh { 3010 } else { 0 })
        })();
        let code = result.unwrap_or_else(|n| n);
        let _ = proxy.send_event(
            json!({"cmd":"done","arg":{"step":4,"code":code,"running":false,"verify":verify}}),
        );
    });
}
#[test]
fn link_preserves_existing_settings() {
    let dir = std::env::temp_dir().join(format!("veyra-test-{}", util::now_ms()));
    fs::create_dir(&dir).unwrap();
    let main = dir.join("config.txt");
    fs::write(&main, "Preamp: -3 dB").unwrap();
    link(&dir).unwrap();
    link(&dir).unwrap();
    assert_eq!(
        fs::read_to_string(&main).unwrap(),
        "Preamp: -3 dB\r\n# Veyra\r\nInclude: veyra.txt\r\n"
    );
    fs::remove_file(main).unwrap();
    fs::remove_file(dir.join("veyra.txt")).unwrap();
    fs::remove_dir(dir).unwrap();
}
