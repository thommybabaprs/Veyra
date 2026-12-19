use std::{
    ptr::null_mut,
    sync::atomic::{AtomicU32, Ordering::*},
};
use tao::platform::windows::WindowExtWindows;
use windows_sys::Win32::{
    Foundation::{HWND, POINT},
    UI::{Shell::*, WindowsAndMessaging::*},
};
type Callback = unsafe extern "system" fn(HWND, u32, usize, isize, usize, usize) -> isize;
#[link(name = "comctl32")]
extern "system" {
    fn SetWindowSubclass(h: HWND, proc: Callback, id: usize, data: usize) -> i32;
    fn DefSubclassProc(h: HWND, msg: u32, w: usize, l: isize) -> isize;
    fn RemoveWindowSubclass(h: HWND, proc: Callback, id: usize) -> i32;
}
static STATE: AtomicU32 = AtomicU32::new(0);
pub fn status(value: u32) {
    STATE.store(value, SeqCst);
}
static COMMAND: AtomicU32 = AtomicU32::new(0);
static CREATED: AtomicU32 = AtomicU32::new(0);
const TRAY: u32 = WM_APP + 771;
const OPEN: u32 = WM_APP + 772;
fn wide(t: &str) -> Vec<u16> {
    t.encode_utf16().chain([0]).collect()
}
pub fn activate() {
    unsafe {
        let h = FindWindowW(null_mut(), wide("Veyra").as_ptr());
        if !h.is_null() {
            PostMessageW(h, OPEN, 0, 0);
        }
    }
}
pub fn command() -> u32 {
    COMMAND.swap(0, SeqCst)
}
unsafe extern "system" fn callback(
    h: HWND,
    msg: u32,
    w: usize,
    l: isize,
    _: usize,
    data: usize,
) -> isize {
    if msg == OPEN {
        COMMAND.store(1, SeqCst);
        return 0;
    }
    if msg != 0 && msg == CREATED.load(SeqCst) {
        Shell_NotifyIconW(NIM_ADD, data as *const NOTIFYICONDATAW);
    }
    if msg == TRAY {
        match l as u32 {
            WM_LBUTTONUP => COMMAND.store(1, SeqCst),
            WM_RBUTTONUP | WM_CONTEXTMENU => {
                let menu = CreatePopupMenu();
                AppendMenuW(
                    menu,
                    MF_STRING,
                    1,
                    wide(crate::language::text("Veyra’yı aç")).as_ptr(),
                );
                let mode = STATE.load(SeqCst);
                let label = match mode {
                    1 => "Access bağlı · Bağlantıyı kes",
                    2 => "Access hazırlanıyor…",
                    3 => "Yeniden denemeyi iptal et",
                    _ => "Access kapalı · Bağlan",
                };
                AppendMenuW(
                    menu,
                    if mode == 2 { MF_GRAYED } else { MF_STRING },
                    3,
                    wide(crate::language::text(label)).as_ptr(),
                );
                AppendMenuW(menu, MF_SEPARATOR, 0, null_mut());
                AppendMenuW(
                    menu,
                    MF_STRING,
                    2,
                    wide(crate::language::text("Çıkış")).as_ptr(),
                );
                let mut pt = POINT { x: 0, y: 0 };
                GetCursorPos(&mut pt);
                SetForegroundWindow(h);
                let id = TrackPopupMenu(
                    menu,
                    TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_BOTTOMALIGN,
                    pt.x,
                    pt.y,
                    0,
                    h,
                    null_mut(),
                );
                DestroyMenu(menu);
                PostMessageW(h, WM_NULL, 0, 0);
                if id > 0 {
                    COMMAND.store(id as u32, SeqCst);
                }
            }
            _ => {}
        }
        return 0;
    }
    DefSubclassProc(h, msg, w, l)
}
pub struct Tray(Box<NOTIFYICONDATAW>, bool);
impl Tray {
    pub fn new(window: &tao::window::Window) -> Self {
        unsafe {
            let mut n: Box<NOTIFYICONDATAW> = Box::new(std::mem::zeroed());
            n.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
            n.hWnd = window.hwnd() as HWND;
            n.uID = 1;
            n.uCallbackMessage = TRAY;
            n.uFlags = NIF_ICON | NIF_TIP | NIF_MESSAGE;
            let path = std::env::current_exe().unwrap().with_file_name("Veyra.ico");
            n.hIcon = LoadImageW(
                null_mut(),
                wide(&path.to_string_lossy()).as_ptr(),
                IMAGE_ICON,
                16,
                16,
                LR_LOADFROMFILE,
            );
            let tip = wide("Veyra");
            n.szTip[..tip.len()].copy_from_slice(&tip);
            CREATED.store(
                RegisterWindowMessageW(wide("TaskbarCreated").as_ptr()),
                SeqCst,
            );
            let installed = SetWindowSubclass(n.hWnd, callback, 1, (&*n) as *const _ as usize) != 0;
            Self(n, installed)
        }
    }
    pub fn refresh(&self) -> bool {
        unsafe {
            self.1
                && (Shell_NotifyIconW(NIM_MODIFY, &*self.0) != 0
                    || Shell_NotifyIconW(NIM_ADD, &*self.0) != 0)
        }
    }
}
impl Drop for Tray {
    fn drop(&mut self) {
        unsafe {
            Shell_NotifyIconW(NIM_DELETE, &*self.0);
            RemoveWindowSubclass(self.0.hWnd, callback, 1);
            DestroyIcon(self.0.hIcon);
        }
    }
}
