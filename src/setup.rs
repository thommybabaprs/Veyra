use crate::util;
use serde_json::{json, Value};
use std::{ptr::null, thread};
use tao::event_loop::EventLoopProxy;
use windows_sys::Win32::{
    Foundation::CloseHandle,
    System::Threading::{CreateSemaphoreW, WaitForSingleObject},
};
pub fn start(proxy: EventLoopProxy<Value>, verify: bool) {
    thread::spawn(move || {
        let name = format!("VeyraAudio{}{}", std::process::id(), util::now_ms());
        let sem = unsafe {
            CreateSemaphoreW(
                null(),
                0,
                10,
                util::wide(std::ffi::OsStr::new(&name)).as_ptr(),
            )
        };
        let mut step = 0;
        let mut code = 1;
        if !sem.is_null() {
            let task = thread::spawn(move || {
                let mut ps = util::cmd("powershell.exe");
                ps.args([
                    "-NoProfile",
                    "-Command",
                    "[Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
                ]);
                let Some(sid) = util::output(ps) else {
                    return 1;
                };
                let path = util::res().join("sound/install-engine.ps1");
                if verify {
                    util::cmd("powershell.exe")
                        .args(["-NoProfile", "-File"])
                        .arg(path)
                        .args(["-UserSid", &sid, "-Signal", &name, "-VerifyOnly"])
                        .status()
                        .ok()
                        .and_then(|s| s.code())
                        .unwrap_or(1) as u32
                } else {
                    util::run_elevated(
                        std::path::Path::new("powershell.exe"),
                        &format!(
                            "-NoProfile -File \"{}\" -UserSid {} -Signal {}",
                            path.display(),
                            sid,
                            name
                        ),
                    )
                    .unwrap_or(1223)
                }
            });
            loop {
                if unsafe { WaitForSingleObject(sem, 80) } == 0 {
                    step += 1;
                    let _=proxy.send_event(json!({"cmd":"progress","arg":{"step":step,"running":true,"verify":verify}}));
                } else if task.is_finished() {
                    break;
                }
            }
            code = task.join().unwrap_or(1);
            unsafe {
                CloseHandle(sem);
            }
        }
        let _ = proxy.send_event(
            json!({"cmd":"done","arg":{"step":step,"code":code,"running":false,"verify":verify}}),
        );
    });
}
