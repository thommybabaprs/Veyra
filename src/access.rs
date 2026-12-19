use crate::util;
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Write},
    process::Stdio,
    sync::mpsc::*,
    thread,
    time::{Duration, Instant},
};
pub enum Action {
    Start(bool),
    Stop,
    Quit,
}
#[derive(Default, Clone)]
pub struct State {
    pub port: u16,
    pub busy: bool,
    pub error: String,
    pub stats: Value,
}
pub fn worker() -> (Sender<Action>, Receiver<State>, thread::JoinHandle<()>) {
    let (tx, rx) = channel();
    let (out, info) = channel();
    let h = thread::spawn(move || {
        let exe = util::res().join("access/VeyraAccess.exe");
        let data = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default())
            .join("Veyra-Access");
        while let Ok(action) = rx.recv() {
            let discord = match action {
                Action::Quit => break,
                Action::Stop => continue,
                Action::Start(d) => d,
            };
            if !exe.is_file() {
                let _ = out.send(State {
                    error: "Missing resources/access/VeyraAccess.exe".into(),
                    ..Default::default()
                });
                continue;
            }
            let mut s = State {
                busy: true,
                ..Default::default()
            };
            let _ = out.send(s.clone());
            if util::process_names().contains("nexist-access.exe")
                && !util::process_names().contains("nexistaccessservice.exe")
            {
                let mut check = util::cmd("powershell.exe");
                check.args(["-NoProfile","-Command","Get-CimInstance Win32_Process -Filter \"Name='nexist-access.exe'\" | Where-Object CommandLine -Match '\\srun\\s' | Select-Object -ExpandProperty ProcessId"]);
                if !util::output(check).unwrap_or_default().trim().is_empty() {
                    s.error = "Başka bir Access oturumu açık. Önce onu durdur.".into();
                    s.busy = false;
                    let _ = out.send(s);
                    continue;
                }
            }
            let mut child = match util::cmd(&exe)
                .args(["run", "--state"])
                .arg(&data)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
            {
                Ok(c) => c,
                Err(e) => {
                    s.error = e.to_string();
                    s.busy = false;
                    let _ = out.send(s);
                    continue;
                }
            };
            let stream = child.stdout.take().unwrap();
            let (send, events) = channel();
            thread::spawn(move || {
                for line in BufReader::new(stream).lines().map_while(Result::ok) {
                    if let Ok(v) = serde_json::from_str::<Value>(&line) {
                        if send.send(v).is_err() {
                            break;
                        }
                    }
                }
            });
            let start = Instant::now();
            let mut quit = false;
            let mut pending = None;
            let mut next = Instant::now();
            let mut tries = 0;
            let mut waiting = false;
            loop {
                match rx.try_recv() {
                    Ok(Action::Stop) => break,
                    Ok(Action::Quit) | Err(TryRecvError::Disconnected) => {
                        quit = true;
                        break;
                    }
                    _ => {}
                }
                if s.busy && start.elapsed() > Duration::from_secs(20) {
                    s.error = "Motor 20 saniyede yanıt vermedi.".into();
                    break;
                }
                if waiting && Instant::now() >= next {
                    if let Some(mut probe) = pending.take() {
                        let child: &mut std::process::Child = &mut probe;
                        match child.try_wait() {
                            Ok(None) => pending = Some(probe),
                            Ok(Some(result)) if result.success() => {
                                waiting = false;
                                s.error.clear();
                                launch(s.port);
                            }
                            _ => {
                                tries += 1;
                                waiting = tries < 15;
                                next = Instant::now() + Duration::from_secs(4);
                                s.error = if waiting {
                                    "Discord için ağ bekleniyor…"
                                } else {
                                    "Discord’a ulaşılamadı. Discord’u aç düğmesiyle tekrar dene."
                                }
                                .into();
                            }
                        }
                        let _ = out.send(s.clone());
                    } else {
                        let curl = std::path::PathBuf::from(
                            std::env::var_os("SystemRoot").unwrap_or_default(),
                        )
                        .join("System32/curl.exe");
                        pending = util::cmd(curl)
                            .args([
                                "-q",
                                "-fsSL",
                                "--max-time",
                                "6",
                                "--proxy",
                                &format!("http://127.0.0.1:{}", s.port),
                                "-o",
                                "NUL",
                                "https://discord.com/app",
                            ])
                            .stderr(Stdio::null())
                            .spawn()
                            .ok();
                        if pending.is_none() {
                            waiting = false;
                            s.error = "Discord bağlantısı sınanamadı.".into();
                            let _ = out.send(s.clone());
                        }
                    }
                }
                match events.recv_timeout(Duration::from_millis(120)) {
                    Ok(v) => {
                        match v["event"].as_str() {
                            Some("ready") => {
                                s.port = v["port"].as_u64().unwrap_or_default() as u16;
                                if s.port == 0 || v["system"] != true {
                                    s.error = "Windows proxy ayarı etkinleşmedi.".into();
                                    break;
                                }
                                s.busy = false;
                                waiting = discord;
                            }
                            Some("stats") => s.stats = v,
                            Some("error") => {
                                s.error = v["message"].as_str().unwrap_or("Motor hatası").into();
                                break;
                            }
                            _ => continue,
                        }
                        let _ = out.send(s.clone());
                    }
                    Err(RecvTimeoutError::Disconnected) => {
                        s.error = "Access motoru kapandı.".into();
                        break;
                    }
                    _ => {}
                }
            }
            if let Some(mut p) = pending {
                let _ = p.kill();
                let _ = p.wait();
            }
            if let Some(mut input) = child.stdin.take() {
                let _ = input.write_all(b"quit\n");
            }
            for _ in 0..40 {
                if matches!(child.try_wait(), Ok(Some(_))) {
                    break;
                }
                thread::sleep(Duration::from_millis(100))
            }
            let _ = child.kill();
            let _ = child.wait();
            let _ = util::cmd(&exe)
                .args(["restore", "--state"])
                .arg(&data)
                .status();
            if quit {
                break;
            }
            let _ = out.send(State {
                error: s.error,
                ..Default::default()
            });
        }
    });
    (tx, info, h)
}
pub fn launch(port: u16) {
    let path = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default())
        .join("Discord/Update.exe");
    if util::process_names().contains("discord.exe") {
        util::open_external("discord://");
        return;
    }
    if path.exists() {
        let _ = updater_proxy(port);
    }
    if !path.exists()
        || util::cmd(path)
            .args(["--processStart", "Discord.exe", "--process-start-args"])
            .arg(format!("--proxy-server=127.0.0.1:{port}"))
            .spawn()
            .is_err()
    {
        util::open_external("https://discord.com/app")
    }
}

// Discord's native updater reads ProxyServer but ignores the PAC URL.
// Only supplement our own PAC during startup. Respect subsequent user changes.
fn updater_proxy(port: u16) -> std::io::Result<()> {
    use winreg::{enums::*, RegKey};
    let key = RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(
        r"Software\Microsoft\Windows\CurrentVersion\Internet Settings",
        KEY_READ | KEY_WRITE,
    )?;
    let addr = format!("127.0.0.1:{port}");
    let pac = format!("http://{addr}/nexist.pac");
    if key.get_value::<String, _>("AutoConfigURL").ok() != Some(pac.clone())
        || key.get_value::<u32, _>("ProxyEnable").unwrap_or(0) != 0
        || key.get_value::<String, _>("ProxyServer").is_ok()
    {
        return Ok(());
    }
    key.set_value("ProxyServer", &addr)?;
    if let Err(e) = key.set_value("ProxyEnable", &1u32) {
        let _ = key.delete_value("ProxyServer");
        return Err(e);
    }
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(35));
        if key.get_value::<String, _>("AutoConfigURL").ok() == Some(pac)
            && key.get_value::<String, _>("ProxyServer").ok() == Some(addr)
        {
            let _ = key.set_value("ProxyEnable", &0u32);
            let _ = key.delete_value("ProxyServer");
        }
    });
    Ok(())
}
