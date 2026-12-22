use serde_json::json;
use std::{
    io::{self, Read, Write},
    net::{IpAddr, Shutdown, TcpListener, TcpStream, ToSocketAddrs},
    sync::atomic::{AtomicUsize, Ordering::Relaxed},
    thread,
    time::Duration,
};
use winreg::{enums::*, RegKey};
static ACTIVE: AtomicUsize = AtomicUsize::new(0);
static TOTAL: AtomicUsize = AtomicUsize::new(0);
static FAILED: AtomicUsize = AtomicUsize::new(0);
const KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Internet Settings";
const PAC: &str = "AutoConfigURL";
#[link(name = "wininet")]
extern "system" {
    fn InternetSetOptionW(handle: usize, option: u32, buffer: *const u8, len: u32) -> i32;
}
fn refresh() {
    unsafe {
        for option in [39, 37] {
            InternetSetOptionW(0, option, std::ptr::null(), 0);
        }
    }
}
fn pac(port: u16) -> String {
    format!("http://127.0.0.1:{port}/veyra.pac")
}
fn restore(key: &RegKey) -> io::Result<()> {
    if let Ok(url) = key.get_value::<String, _>(PAC) {
        if let Some(port) = url
            .strip_prefix("http://127.0.0.1:")
            .and_then(|s| s.strip_suffix("/veyra.pac"))
            .and_then(|p| p.parse::<u16>().ok())
        {
            if url == pac(port) {
                key.delete_value(PAC)?;
                refresh();
            }
        }
    }
    Ok(())
}
fn public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(a) => {
            !a.is_private()
                && !a.is_loopback()
                && !a.is_link_local()
                && !a.is_multicast()
                && !a.is_broadcast()
                && a.octets()[0] != 0
                && !(a.octets()[0] == 100 && (64..=127).contains(&a.octets()[1]))
        }
        IpAddr::V6(a) => a.segments()[0] & 0xe000 == 0x2000,
    }
}
fn service_domain(name:&str)->bool{
    let name=name.trim_end_matches('.');
    name!="gib.gov.tr" && !name.ends_with(".gib.gov.tr") && name.len()<=253 && name.contains('.') && name.parse::<IpAddr>().is_err()
    && !["local","localhost","lan","internal","home","arpa","corp","test","invalid","onion"].contains(&name.rsplit('.').next().unwrap_or(""))
    && name.split('.').all(|s| !s.is_empty() && s.len()<=63 && !s.starts_with('-') && !s.ends_with('-') && s.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'))
}
fn endpoints(host: &str) -> Vec<std::net::SocketAddr> {
    use std::{
        collections::HashMap,
        os::windows::process::CommandExt,
        sync::{Mutex, OnceLock},
        time::Instant,
    };
    type Cache = HashMap<String, (Instant, Vec<std::net::SocketAddr>)>;
    static CACHE: OnceLock<Mutex<Cache>> = OnceLock::new();
    let name = host.trim_end_matches('.').to_ascii_lowercase();
    let scoped = service_domain(&name);
    if scoped {
        let cache = CACHE.get_or_init(Default::default);
        if let Some((time, ips)) = cache.lock().unwrap().get(&name) {
            if time.elapsed() < Duration::from_secs(120) {
                return ips.clone();
            }
        }
        let local:Vec<_>=(host,443).to_socket_addrs().into_iter().flatten().collect();
        if local.iter().any(|a|match a.ip(){IpAddr::V4(v)=>v.is_private()||v.is_link_local(),IpAddr::V6(v)=>v.segments()[0]&0xfe00==0xfc00}) {return Vec::new()}
        let curl = std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_default())
            .join("System32/curl.exe");
        if let Ok(out) = std::process::Command::new(curl)
            .creation_flags(0x08000000)
            .args([
                "-q",
                "--noproxy",
                "*",
                "-fsS",
                "--max-time",
                "5",
                &format!("https://dns.google/resolve?name={name}&type=A"),
            ])
            .output()
        {
            if let Ok(d) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                let ips: Vec<_> = d["Answer"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter(|r| r["type"] == 1)
                    .filter_map(|r| {
                        Some(std::net::SocketAddr::new(
                            r["data"].as_str()?.parse().ok()?,
                            443,
                        ))
                    })
                    .filter(|a| public(a.ip()))
                    .collect();
                if !ips.is_empty() {
                    let mut map = cache.lock().unwrap();
                    if map.len() >= 512 {
                        map.clear()
                    }
                    map.insert(name, (Instant::now(), ips.clone()));
                    return ips;
                }
            }
        }
        return local;
    }
    (host, 443)
        .to_socket_addrs()
        .into_iter()
        .flatten()
        .collect()
}
fn relay(mut client: TcpStream, port: u16) -> io::Result<()> {
    client.set_read_timeout(Some(Duration::from_secs(12)))?;
    let mut head = Vec::new();
    let mut buf = [0; 2048];
    while !head.windows(4).any(|x| x == b"\r\n\r\n") {
        let n = client.read(&mut buf)?;
        if n == 0 || head.len() + n > 16384 {
            return Err(io::ErrorKind::InvalidData.into());
        }
        head.extend_from_slice(&buf[..n]);
    }
    let end = head.windows(4).position(|x| x == b"\r\n\r\n").unwrap() + 4;
    let req = std::str::from_utf8(&head[..end]).map_err(|_| io::ErrorKind::InvalidData)?;
    let mut parts = req.lines().next().unwrap_or("").split_ascii_whitespace();
    let method = parts.next();
    let target = parts.next().unwrap_or("");
    if method == Some("GET") && target == "/veyra.pac" {
        let pac = format!(
            r#"function FindProxyForURL(url,host){{if(/(^|[.])gib[.]gov[.]tr[.]?$/i.test(host))return "DIRECT";if(url.substring(0,6)!="https:"||isPlainHostName(host)||/\.(local|localhost|lan|internal|home|arpa|corp|test|invalid|onion)$/i.test(host)||shExpMatch(host,"*.localhost")||/^[0-9.]+$/.test(host)||host.indexOf(":")>=0)return "DIRECT";return "PROXY 127.0.0.1:{port}; DIRECT";}}"#
        );
        return write!(client,"HTTP/1.1 200 OK\r\nContent-Type: application/x-ns-proxy-autoconfig\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",pac.len(),pac);
    }
    TOTAL.fetch_add(1, Relaxed);
    let destination = target.rsplit_once(':').and_then(|(host, port)| match port {
        "443" => Some((host, 443)),
        "2053" | "2083" | "2087" | "2096" | "8443" if host.to_ascii_lowercase().ends_with(".discord.media")
            && host.split('.').all(|label| !label.is_empty() && label.len() <= 63) => port.parse::<u16>().ok().map(|p| (host, p)),
        _ => None,
    });
    let Some((host, remote_port)) = destination.filter(|(h, _)| {
        method == Some("CONNECT")
            && h.len() <= 253
            && h.contains('.')
            && h.bytes()
                .all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c))
    }) else {
        FAILED.fetch_add(1, Relaxed);
        return client.write_all(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    };
    let result = endpoints(host)
        .into_iter()
        .map(|mut addr| { addr.set_port(remote_port); addr })
        .filter(|a| public(a.ip()))
        .take(4)
        .find_map(|a| TcpStream::connect_timeout(&a, Duration::from_secs(4)).ok());
    let Some(mut server) = result else {
        FAILED.fetch_add(1, Relaxed);
        return client.write_all(b"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
    };
    client.write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")?;
    let mut first = &head[end..];
    let mut initial = [0; 4096];
    if first.is_empty() {
        let n = client.read(&mut initial)?;
        first = &initial[..n];
    }
    if let Some(pos) = first
        .windows(host.len())
        .position(|w| w.eq_ignore_ascii_case(host.as_bytes()))
        .filter(|_| first.len() >= 6 && first.first() == Some(&22) && first[1]==3 && first[5]==1 && service_domain(&host.to_ascii_lowercase()))
    {
        let cut = pos + host.len() / 2;
        let record = 5 + u16::from_be_bytes([first[3], first[4]]) as usize;
        if cut>5 && record <= first.len() && cut < record {
            let mut blocks = Vec::new();
            for chunk in [&first[5..cut], &first[cut..record]] {
                blocks.extend_from_slice(&first[..3]);
                blocks.extend_from_slice(&(chunk.len() as u16).to_be_bytes());
                blocks.extend_from_slice(chunk);
            }
            server.write_all(&blocks)?;
            first = &first[record..];
        } else {
            server.set_nodelay(true)?;
            server.write_all(&first[..cut])?;
            thread::sleep(Duration::from_millis(8));
            first = &first[cut..];
        }
    }
    server.write_all(first)?;
    for stream in [&client, &server] {
        stream.set_read_timeout(Some(Duration::from_secs(300)))?;
        stream.set_write_timeout(Some(Duration::from_secs(60)))?;
    }
    let mut upstream = server.try_clone()?;
    let mut local = client.try_clone()?;
    let send = thread::spawn(move || {
        let _ = io::copy(&mut local, &mut upstream);
        let _ = upstream.shutdown(Shutdown::Write);
    });
    let _ = io::copy(&mut server, &mut client);
    let _ = client.shutdown(Shutdown::Both);
    let _ = server.shutdown(Shutdown::Both);
    let _ = send.join();
    Ok(())
}
fn run() -> io::Result<()> {
    let action = std::env::args().nth(1).unwrap_or_default();
    let mut system = None;
    if action == "run" || action == "restore" {
        let key = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(KEY, KEY_QUERY_VALUE | KEY_SET_VALUE)?;
        restore(&key)?;
        if action == "restore" {
            return Ok(());
        }
        if key.get_value::<u32, _>("ProxyEnable").unwrap_or(0) != 0
            || !key
                .get_value::<String, _>(PAC)
                .unwrap_or_default()
                .is_empty()
        {
            return Err(io::Error::other(
                "Windows already uses a proxy or PAC. Existing settings preserved.",
            ));
        }
        system = Some(key);
    } else if action != "--test-local" {
        return Ok(());
    }
    let port_file=std::env::args().skip(2).collect::<Vec<_>>().windows(2).find(|pair|pair[0]=="--state").map(|pair|std::path::PathBuf::from(&pair[1]).join("access-port.txt"));
    let preferred=port_file.as_ref().and_then(|f|std::fs::read_to_string(f).ok()).and_then(|s|s.trim().parse::<u16>().ok()).filter(|p|*p>=1024).unwrap_or(0);
    let listener=TcpListener::bind(("127.0.0.1",preferred)).or_else(|_|TcpListener::bind(("127.0.0.1",0)))?;
    if let Some(file)=port_file{
        if let Some(dir)=file.parent(){let _=std::fs::create_dir_all(dir);}
        let _=std::fs::write(file,listener.local_addr()?.port().to_string());
    }
    let port = listener.local_addr()?.port();
    thread::spawn(move || {
        for client in listener.incoming().flatten() {
            if ACTIVE.load(Relaxed) >= 192 {
                continue;
            }
            ACTIVE.fetch_add(1, Relaxed);
            if thread::Builder::new()
                .spawn(move || {
                    let _ = relay(client, port);
                    ACTIVE.fetch_sub(1, Relaxed);
                })
                .is_err()
            {
                ACTIVE.fetch_sub(1, Relaxed);
            }
        }
    });
    if let Some(key) = &system {
        key.set_value(PAC, &pac(port))?;
        refresh();
    }
    println!(
        "{}",
        json!({"event":"ready","port":port,"system":system.is_some()})
    );
    thread::spawn(|| loop {
        thread::sleep(Duration::from_secs(1));
        let _ = writeln!(
            io::stdout(),
            "{}",
            json!({"event":"stats","active":ACTIVE.load(Relaxed),"total":TOTAL.load(Relaxed),"failed":FAILED.load(Relaxed)})
        );
    });
    let _ = io::stdin().read_line(&mut String::new());
    if let Some(key) = system {
        if key.get_value::<String, _>(PAC).ok() == Some(pac(port)) {
            restore(&key)?;
        }
    }
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        println!("{}", json!({"event":"error","message":e.to_string()}));
    }
}

#[test]
fn gib_domain_boundary() {
    assert!(!service_domain("gib.gov.tr"));
    assert!(!service_domain("dijital.gib.gov.tr"));
    assert!(!service_domain("dijital.gib.gov.tr."));
    assert!(service_domain("notgib.gov.tr"));
    assert!(service_domain("gib.gov.tr.example.com"));
}
