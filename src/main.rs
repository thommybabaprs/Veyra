#![windows_subsystem = "windows"]
#![allow(dead_code)]
mod access;
mod language;
mod setup;
mod sound;
mod tray;
mod util;
use access::Action;
use serde_json::{json, Value};
use std::{
    os::windows::fs::OpenOptionsExt,
    time::{Duration, Instant},
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::WindowBuilder,
};
fn main() {
    let background = std::env::args().any(|a| a == "--autostart");
    let dir = util::user_data();
    let Ok(_lock) = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .share_mode(0)
        .open(dir.join("hub4.lock"))
    else {
        if !background {
            tray::activate();
        }
        return;
    };
    let cfg = dir.join("hub4.json");
    let mut prefs: Value =
        serde_json::from_slice(&std::fs::read(&cfg).unwrap_or_default()).unwrap_or(json!({}));
    let reg = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run")
        .unwrap()
        .0;
    prefs["login"] = json!(reg.get_value::<String, _>("Veyra").is_ok());
    let mut detected = language::automatic();
    language::select(&prefs, detected);
    let events = EventLoopBuilder::<Value>::with_user_event().build();
    let window = WindowBuilder::new()
        .with_visible(!background)
        .with_decorations(false)
        .with_window_icon(
            tao::window::Icon::from_rgba(include_bytes!("logo.rgba").to_vec(), 64, 64).ok(),
        )
        .with_title("Veyra")
        .with_inner_size(LogicalSize::new(1110., 760.))
        .with_min_inner_size(LogicalSize::new(780., 620.))
        .build(&events)
        .unwrap();
    let tray = tray::Tray::new(&window);
    let mut installed = tray.refresh();
    let mut check = Instant::now();
    let proxy = events.create_proxy();
    let sender = proxy.clone();
    let create_view = move |window: &tao::window::Window| {
        let sender = sender.clone();
        let mut context = wry::WebContext::new(Some(dir.join("WebView")));
        let web = wry::WebViewBuilder::new_with_web_context(&mut context)
            .with_html(
                include_str!("../index.html")
                    .replace("__CATALOGS__", include_str!("../languages.json")),
            )
            .with_ipc_handler(move |r| {
                if let Ok(v) = serde_json::from_str(r.body()) {
                    let _ = sender.send_event(v);
                }
            })
            .with_navigation_handler(|url| {
                url == "about:blank" || url.starts_with("data:text/html")
            })
            .build(window)
            .unwrap();
        (web, context)
    };
    let mut view = if background {
        None
    } else {
        Some(create_view(&window))
    };
    let mut setup_state = Value::Null;
    let studio = std::env::args().any(|a| a == "--sound");
    let mut session = if studio {
        json!({"tab":1})
    } else {
        Value::Null
    };
    let access_available = util::res().join("access/VeyraAccess.exe").is_file();
    let mut wanted = access_available && prefs["auto"] == true;
    let mut discord_pending = prefs["discord"] == true;
    let mut connected_at = None;
    let (tx, rx, job) = access::worker();
    let mut job = Some(job);
    let mut au = sound::Manager::new();
    let mut s = access::State::default();
    let mut retry = None;
    let mut failures = 0u32;
    let mut dirty = true;
    if wanted {
        s.busy = true;
        let _ = tx.send(Action::Start(!studio && prefs["discord"] == true));
    }
    let mut joining=false;
    events.run(move|event,_,flow|{
 let mut event=event;
 *flow=ControlFlow::WaitUntil(Instant::now()+Duration::from_millis(350));
  if !installed && check.elapsed()>Duration::from_secs(2){installed=tray.refresh();check=Instant::now();}
 match tray::command(){
 1=>{window.set_visible(true);window.set_minimized(false);if view.is_none(){view=Some(create_view(&window));}window.set_focus();dirty=true;},
 3=>event=Event::UserEvent(json!({"cmd":"toggle"})),2 if setup_state["running"]==true=>{tray::activate();},2=>{let _=tx.send(Action::Quit);if let Some(h)=job.take(){let _=h.join();}*flow=ControlFlow::Exit;return;},_=>{}}
 match event{
 Event::WindowEvent{event:WindowEvent::CloseRequested,..}=>{installed=tray.refresh();if installed{window.set_visible(false);drop(view.take());if au.snapshot()["bypass"]==true{au.set_bypass(false);}}else{window.set_minimized(true);}return},
 Event::WindowEvent{event:WindowEvent::Resized(_),..}=>{let _=view.as_ref().map(|(web,_)|web).map(|web|web.evaluate_script(&format!("window.maximized?.({})",window.is_maximized())));},Event::UserEvent(v)=>{if v["cmd"]=="close"{installed=tray.refresh();if installed{window.set_visible(false);drop(view.take());if au.snapshot()["bypass"]==true{au.set_bypass(false);}}else{window.set_minimized(true);}return;}
 dirty=true;let arg=&v["arg"];
 let result:Result<(),String>=(||{match v["cmd"].as_str().unwrap_or(""){
 "minimize"=>window.set_minimized(true),
"maximize"=>window.set_maximized(!window.is_maximized()),
"drag"=>{let _=window.drag_window();},
"resize" if !window.is_maximized()=>{use tao::window::ResizeDirection::*;let direction=match arg.as_str().unwrap_or(""){"n"=>North,"s"=>South,"e"=>East,"w"=>West,"nw"=>NorthWest,"ne"=>NorthEast,"sw"=>SouthWest,"se"=>SouthEast,_=>return Ok(())};let _=window.drag_resize_window(direction);},
"session"=>{session=arg.clone();dirty=false;},"painted"=>window.set_title("Veyra"),"toggle" if !s.busy=>{failures=0;
 if retry.take().is_some(){wanted=false;s=Default::default();}
 else{wanted=s.port==0;discord_pending=wanted&&prefs["discord"]==true;s.busy=true;let _=tx.send(if wanted{Action::Start(discord_pending)}else{Action::Stop});}},
 "roblox" if s.port>0 && !s.busy && !joining=>{
 let exe=std::env::current_exe().map_err(|e|e.to_string())?.with_file_name("VeyraRoblox.exe");
 let sender=proxy.clone();
 joining=true;
 std::thread::spawn(move||{
 let report=util::cmd(exe).arg("--best").output().ok().filter(|o|o.status.success())
 .map(|o|String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default();
 let ping=report.split_whitespace().nth(2).and_then(|p|p.parse::<u32>().ok());
 let _=sender.send_event(json!({"cmd":"joinedRoblox","arg":ping,"fallback":report.contains("HTTP 429")}));
 });
 },
 "joinedRoblox" if joining=>{
 joining=false;
 let tr=language::code()=="tr";
 let msg=match arg.as_u64(){
 None if v["fallback"]==true =>if tr{"Roblox istek sınırına ulaştı. Normal eşleştirme açıldı."}else{"Roblox rate limit reached. Using regular matchmaking."}.to_string(),
 Some(n) if tr=>format!("Roblox’a bağlanıldı · Sunucunun bildirdiği ping: {n} ms"),
 Some(n)=>format!("Joined Roblox · Server-reported ping: {n} ms"),
 None if tr=>"Katılım doğrulanamadı. Roblox Player’ı kontrol et.".to_string(),
 None=>"Join not confirmed. Check Roblox Player.".to_string()};
 if let Some((web,_))=view.as_ref(){let _=web.evaluate_script(&format!("window.notice?.({})",json!(msg)));}
 },
 "discord" if s.port>0=>access::launch(s.port),
 "discord" if !s.busy=>{wanted=true;retry=None;discord_pending=true;s.busy=true;let _=tx.send(Action::Start(true));},
 "language"=>{if let Some(k)=arg.as_str().filter(|k|*k=="auto"||language::CODES.contains(k)){
 let mut next=prefs.clone();next["language"]=json!(k);
 std::fs::write(&cfg,next.to_string()).map_err(|e|e.to_string())?;
 prefs=next;detected=language::automatic();language::select(&prefs,detected);
 }},
 "prefs"=>{let k=arg.as_str().unwrap_or("");if matches!(k,"auto"|"login"|"discord"|"quiet"){
 let b=prefs[k]!=true;
 if k=="login"{if b{reg.set_value("Veyra",&format!("\"{}\" --autostart",util::exe_path()))}else{reg.delete_value("Veyra")}.map_err(|e|e.to_string())?;}
 prefs[k]=json!(b);std::fs::write(&cfg,prefs.to_string()).map_err(|e|e.to_string())?;}},
 "preview"=>au.set_preview(arg)?,"sound"=>{au.set(arg)?;},
 "save"=>{au.save_custom(arg)?;},
 "bypass"=>au.set_bypass(arg==true),
 "devices"=>util::open_external("ms-settings:sound"),
 "install"|"verify" if setup_state["running"]!=true=>{
 let verify=v["cmd"]=="verify";
 setup_state=json!({"running":true,"step":0,"verify":verify});
 setup::start(proxy.clone(),verify);
 },
 "progress"=>setup_state=arg.clone(),
 "dismiss"=>{if setup_state["running"]!=true{setup_state=Value::Null;}},
 "done"=>{setup_state=arg.clone();if setup_state["code"]==0 && !au.engine().status().0{setup_state["code"]=json!(13);}
 if setup_state["verify"]==false && setup_state["code"]==0 && au.enabled{au.set(&json!({}))?;}},
 _=>{}}Ok(())})();
 if let Err(e)=result{let _=view.as_ref().map(|(web,_)|web).map(|web|web.evaluate_script(&format!("notice({})",json!(e))));}},
 Event::MainEventsCleared=>{
 while let Ok(st)=rx.try_recv(){
 s=st;dirty=true;
 if s.port!=0{
   retry=None;discord_pending=false;
   let since=connected_at.get_or_insert_with(Instant::now);
   if since.elapsed()>=Duration::from_secs(60){failures=0;}
 }else if !s.busy{
   connected_at=None;
   if access_available&&wanted&&!s.error.is_empty()&&failures<6{
      let delay=(2u64<<failures).min(60);
      failures+=1;
      retry=Some(Instant::now()+Duration::from_secs(delay));
   }
 }}
 if retry.is_some_and(|t|Instant::now()>=t){retry=None;s.busy=true;dirty=true;let _=tx.send(Action::Start(discord_pending));}
 tray::status(if s.busy{2}else if s.port>0{1}else if retry.is_some(){3}else{0});
 if dirty&&view.is_some(){dirty=false;let sound=au.snapshot();let (ready,_,msg)=au.engine().status();
 let mut modes=au.list(); for entry in modes.as_array_mut().unwrap(){entry["bands"]=au.detail(entry["id"].as_str().unwrap_or(""))["bands"].clone();} let data=json!({"joiningRoblox":joining,"lang":language::code(),"detected":detected,"setup":setup_state,"session":session,"retry":retry.is_some(),"port":s.port,"busy":s.busy,"error":s.error,"stats":s.stats,"prefs":prefs,"sound":sound,"modes":modes,"ready":ready,"msg":msg,"detail":au.detail(sound["mode"].as_str().unwrap_or("normal"))});
 let _=view.as_ref().map(|(web,_)|web).map(|web|web.evaluate_script(&format!("window.render?.({data})")));}}
 _=>{}}
 });
}
