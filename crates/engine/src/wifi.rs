//! Wi-Fi File Transfer: a small HTTP/1.1 server on the phone's LAN address, only while the tool's screen is open.
//! Every path starts with a random 128-bit token that travels in the QR code; anything else gets 404.
//! The PC's browser downloads the files the phone shares and uploads files the phone keeps in `dir`.
//! Plain HTTP: a LAN has no certificate a browser would trust, so the screen says the network must be trusted.

use std::collections::HashSet;
use std::fs::File;
use std::io::{BufRead, BufReader, ErrorKind, Read, Seek, SeekFrom, Write};
use std::net::{IpAddr, TcpListener, TcpStream, UdpSocket};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::Error;
use crate::archive::unique_name;

const IDLE: Duration = Duration::from_secs(30 * 60);
const MAX_CONN: usize = 8;
const MAX_UPLOAD: u64 = 20 << 30;
const CHUNK: usize = 256 * 1024;

struct Shared {
    name: String,
    size: u64,
    file: Mutex<File>,
}

/// A file the PC sent, now in the app cache.
#[derive(Debug, Clone, PartialEq)]
pub struct Got {
    pub path: PathBuf,
    pub name: String,
    pub size: u64,
}

struct State {
    token: String,
    files: Mutex<Vec<Arc<Shared>>>,
    dir: PathBuf,
    got: Mutex<Vec<Got>>,
    names: Mutex<HashSet<String>>,
    sent: AtomicUsize,
    last: Mutex<Instant>,
    stop: AtomicBool,
}

impl State {
    fn alive(&self) -> bool {
        *self.last.lock().unwrap() = Instant::now();
        !self.stop.load(Ordering::Relaxed)
    }
}

pub struct Server {
    st: Arc<State>,
    url: String,
}

impl Server {
    /// Listens on `ip` (a LAN address, never 0.0.0.0) at a port the system picks.
    pub fn start(ip: IpAddr, files: Vec<(String, File)>, dir: PathBuf) -> Result<Server, Error> {
        std::fs::create_dir_all(&dir)?;
        let listener = TcpListener::bind((ip, 0))?;
        listener.set_nonblocking(true)?;
        let port = listener.local_addr()?.port();
        let mut raw = [0u8; 16];
        getrandom::fill(&mut raw).map_err(|e| Error::Engine(e.to_string()))?;
        let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();
        let st = Arc::new(State {
            token,
            files: Mutex::new(Vec::new()),
            dir,
            got: Mutex::new(Vec::new()),
            names: Mutex::new(HashSet::new()),
            sent: AtomicUsize::new(0),
            last: Mutex::new(Instant::now()),
            stop: AtomicBool::new(false),
        });
        let host = match ip {
            IpAddr::V6(v6) => format!("[{v6}]"),
            v4 => v4.to_string(),
        };
        let server = Server {
            url: format!("http://{host}:{port}/{}/", st.token),
            st: st.clone(),
        };
        server.add(files)?;
        std::thread::spawn(move || accept_loop(listener, st));
        Ok(server)
    }

    pub fn url(&self) -> &str {
        &self.url
    }

    pub fn add(&self, files: Vec<(String, File)>) -> Result<(), Error> {
        let mut list = self.st.files.lock().unwrap();
        for (name, file) in files {
            let size = file.metadata()?.len();
            list.push(Arc::new(Shared {
                name,
                size,
                file: Mutex::new(file),
            }));
        }
        Ok(())
    }

    pub fn stop(&self) {
        self.st.stop.store(true, Ordering::Relaxed);
    }

    /// False once stopped, by the screen or after 30 minutes without a request.
    pub fn running(&self) -> bool {
        !self.st.stop.load(Ordering::Relaxed)
    }

    pub fn received(&self) -> Vec<Got> {
        self.st.got.lock().unwrap().clone()
    }

    /// Downloads the PC finished.
    pub fn sent(&self) -> usize {
        self.st.sent.load(Ordering::Relaxed)
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop();
    }
}

/// The address other devices on the Wi-Fi reach this one at: the source address of the default route.
/// Connecting a UDP socket sends nothing.
// shortcut: a phone sharing its own hotspot routes through mobile data, so this picks the wrong address; list interfaces if that matters.
pub fn lan_ip() -> Result<IpAddr, Error> {
    let s = UdpSocket::bind("0.0.0.0:0")?;
    let ip = s
        .connect("10.254.254.254:1")
        .and_then(|_| s.local_addr())
        .map(|a| a.ip());
    match ip {
        Ok(IpAddr::V4(v4)) if v4.is_private() => Ok(IpAddr::V4(v4)),
        _ => Err(Error::User(
            "Not on a Wi-Fi network. Connect this device and the other one to the same Wi-Fi."
                .into(),
        )),
    }
}

fn accept_loop(listener: TcpListener, st: Arc<State>) {
    let active = Arc::new(AtomicUsize::new(0));
    while !st.stop.load(Ordering::Relaxed) {
        if st.last.lock().unwrap().elapsed() > IDLE {
            st.stop.store(true, Ordering::Relaxed);
            break;
        }
        match listener.accept() {
            Ok((s, _)) if active.load(Ordering::Relaxed) < MAX_CONN => {
                active.fetch_add(1, Ordering::Relaxed);
                let (st, active) = (st.clone(), active.clone());
                std::thread::spawn(move || {
                    let _ = handle(s, &st);
                    active.fetch_sub(1, Ordering::Relaxed);
                });
            }
            Ok(_) => {}
            Err(_) => std::thread::sleep(Duration::from_millis(100)),
        }
    }
}

fn reply(s: &mut TcpStream, status: &str, kind: &str, body: &[u8]) -> std::io::Result<()> {
    write!(
        s,
        "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n",
        body.len()
    )?;
    s.write_all(body)
}

fn handle(s: TcpStream, st: &State) -> std::io::Result<()> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(30)))?;
    s.set_write_timeout(Some(Duration::from_secs(30)))?;
    let mut r = BufReader::new(s);
    // Request line and headers, 16 KB at most, so a client can't make us buffer without end.
    let mut head = Vec::new();
    let mut left: u64 = 16 * 1024;
    loop {
        let mut line = String::new();
        let n = (&mut r).take(left).read_line(&mut line)?;
        if n == 0 || !line.ends_with('\n') {
            return Ok(());
        }
        left -= n as u64;
        let line = line.trim_end().to_string();
        if line.is_empty() {
            break;
        }
        head.push(line);
    }
    let mut first = head.first().map(|l| l.split(' ')).into_iter().flatten();
    let (method, target) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
    let header = |name: &str| {
        head.iter().skip(1).find_map(|h| {
            let (k, v) = h.split_once(':')?;
            k.trim()
                .eq_ignore_ascii_case(name)
                .then(|| v.trim().to_string())
        })
    };
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let rest = path
        .strip_prefix('/')
        .and_then(|p| p.strip_prefix(st.token.as_str()));
    let s = r.get_mut();
    let Some(rest) = rest.filter(|_| st.alive()) else {
        return reply(s, "404 Not Found", "text/plain", b"Not found");
    };
    match (method, rest) {
        ("GET", "") => {
            write!(
                s,
                "HTTP/1.1 302 Found\r\nLocation: /{}/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                st.token
            )
        }
        ("GET", "/") => reply(s, "200 OK", "text/html; charset=utf-8", page(st).as_bytes()),
        ("GET", p) if p.starts_with("/f/") => {
            let file = p[3..]
                .parse::<usize>()
                .ok()
                .and_then(|i| st.files.lock().unwrap().get(i).cloned());
            match file {
                Some(f) => send(s, st, &f),
                None => reply(s, "404 Not Found", "text/plain", b"No such file"),
            }
        }
        ("PUT" | "POST", "/up") => {
            let len = header("content-length").and_then(|v| v.parse::<u64>().ok());
            let name = query
                .split('&')
                .find_map(|kv| kv.strip_prefix("name="))
                .map(pct_decode);
            match (len, name) {
                (None, _) => reply(
                    r.get_mut(),
                    "411 Length Required",
                    "text/plain",
                    b"Length required",
                ),
                (Some(n), _) if n > MAX_UPLOAD => reply(
                    r.get_mut(),
                    "413 Content Too Large",
                    "text/plain",
                    b"Too large",
                ),
                (_, None) => reply(
                    r.get_mut(),
                    "400 Bad Request",
                    "text/plain",
                    b"No file name",
                ),
                (Some(n), Some(name)) => {
                    if header("expect").is_some_and(|v| v.eq_ignore_ascii_case("100-continue")) {
                        r.get_mut().write_all(b"HTTP/1.1 100 Continue\r\n\r\n")?;
                    }
                    receive(&mut r, st, &name, n)
                }
            }
        }
        _ => reply(s, "404 Not Found", "text/plain", b"Not found"),
    }
}

fn send(s: &mut TcpStream, st: &State, f: &Shared) -> std::io::Result<()> {
    let mut file = f.file.lock().unwrap();
    file.seek(SeekFrom::Start(0))?;
    let ascii: String = f
        .name
        .chars()
        .map(|c| {
            if c.is_ascii_graphic() && c != '"' && c != '\\' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect();
    write!(
        s,
        "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nContent-Disposition: attachment; filename=\"{ascii}\"; filename*=UTF-8''{}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        f.size,
        pct_encode(&f.name)
    )?;
    let mut buf = vec![0u8; CHUNK];
    let mut left = f.size;
    while left > 0 {
        if !st.alive() {
            return Err(ErrorKind::Interrupted.into());
        }
        let n = file.read(&mut buf[..CHUNK.min(left as usize)])?;
        if n == 0 {
            break;
        }
        s.write_all(&buf[..n])?;
        left -= n as u64;
    }
    if left == 0 {
        st.sent.fetch_add(1, Ordering::Relaxed);
    }
    Ok(())
}

fn receive(r: &mut BufReader<TcpStream>, st: &State, name: &str, len: u64) -> std::io::Result<()> {
    let name = unique_name(name, &mut st.names.lock().unwrap());
    let path = st.dir.join(&name);
    let mut out = File::create(&path)?;
    let mut buf = vec![0u8; CHUNK];
    let mut left = len;
    let ok = loop {
        if left == 0 {
            break true;
        }
        if !st.alive() {
            break false;
        }
        match r.read(&mut buf[..CHUNK.min(left as usize)]) {
            Ok(0) | Err(_) => break false,
            Ok(n) => {
                if out.write_all(&buf[..n]).is_err() {
                    break false;
                }
                left -= n as u64;
            }
        }
    };
    drop(out);
    if !ok {
        // A cut upload leaves no half file behind.
        let _ = std::fs::remove_file(&path);
        return reply(
            r.get_mut(),
            "500 Internal Server Error",
            "text/plain",
            b"Upload stopped",
        );
    }
    st.got.lock().unwrap().push(Got {
        path,
        name,
        size: len,
    });
    reply(r.get_mut(), "200 OK", "text/plain", b"ok")
}

fn pct_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = |c: u8| (c as char).to_digit(16);
        match b[i] {
            b'%' if i + 2 < b.len() => match (hex(b[i + 1]), hex(b[i + 2])) {
                (Some(h), Some(l)) => {
                    out.push((h * 16 + l) as u8);
                    i += 3;
                    continue;
                }
                _ => out.push(b'%'),
            },
            b'+' => out.push(b' '),
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn pct_encode(s: &str) -> String {
    s.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b"-._~".contains(&b) {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect()
}

fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn size(n: u64) -> String {
    match n {
        n if n >= 1 << 30 => format!("{:.1} GB", n as f64 / (1u64 << 30) as f64),
        n if n >= 1 << 20 => format!("{:.1} MB", n as f64 / (1u64 << 20) as f64),
        n if n >= 1 << 10 => format!("{:.0} KB", n as f64 / 1024.0),
        n => format!("{n} bytes"),
    }
}

fn page(st: &State) -> String {
    let files = st.files.lock().unwrap();
    let list = if files.is_empty() {
        "<p class=dim>The phone isn't sharing any files yet. Add some there, then reload this page.</p>".to_string()
    } else {
        files
            .iter()
            .enumerate()
            .map(|(i, f)| {
                format!(
                    "<li><a href=\"f/{i}\" download>{}</a> <span class=dim>{}</span></li>",
                    esc(&f.name),
                    size(f.size)
                )
            })
            .collect::<Vec<_>>()
            .join("")
    };
    PAGE.replace("{{FILES}}", &format!("<ul>{list}</ul>"))
}

const PAGE: &str = r#"<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Tool Kit · Wi-Fi Transfer</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;background:#f7f4ee;color:#1d1b18;max-width:640px;margin:40px auto;padding:0 20px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px}.dim{color:#6b665e;font-size:14px}
ul{padding:0;list-style:none}li{padding:8px 0;border-bottom:1px solid #e2ddd3}a{color:#1f5fbf}
#drop{border:2px dashed #b9b2a5;border-radius:10px;padding:28px;text-align:center;cursor:pointer}#drop.on{background:#ece7dc}
</style>
<h1>Wi-Fi Transfer</h1><p class=dim>Files move straight between this computer and the phone over your Wi-Fi. Nothing goes to the internet.</p>
<h2>From the phone</h2>{{FILES}}
<h2>To the phone</h2>
<label id=drop>Drop files here, or click to pick them<input id=pick type=file multiple hidden></label>
<ul id=sent></ul>
<script>
const base=location.pathname.replace(/\/?$/,'/');
const sent=document.getElementById('sent'),drop=document.getElementById('drop');
function up(f){return new Promise(done=>{const li=document.createElement('li');li.textContent=f.name+' · waiting';sent.append(li);
const x=new XMLHttpRequest();x.open('PUT',base+'up?name='+encodeURIComponent(f.name));
x.upload.onprogress=e=>{if(e.lengthComputable)li.textContent=f.name+' · '+Math.round(e.loaded/e.total*100)+'%'};
x.onload=()=>{li.textContent=f.name+(x.status==200?' · on the phone':' · failed ('+x.status+')');done()};
x.onerror=()=>{li.textContent=f.name+' · failed: the phone stopped sharing or left the Wi-Fi';done()};x.send(f)})}
async function all(files){for(const f of files)await up(f)}
document.getElementById('pick').onchange=e=>all([...e.target.files]);
drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};drop.ondragleave=()=>drop.classList.remove('on');
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('on');all([...e.dataTransfer.files])};
</script>"#;

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    fn call(url: &str, req: &str, body: &[u8]) -> String {
        let addr = url.trim_start_matches("http://").split('/').next().unwrap();
        let mut s = TcpStream::connect(addr).unwrap();
        s.write_all(req.as_bytes()).unwrap();
        s.write_all(body).unwrap();
        s.shutdown(std::net::Shutdown::Write).unwrap();
        let mut out = Vec::new();
        s.read_to_end(&mut out).unwrap();
        String::from_utf8_lossy(&out).into_owned()
    }

    #[test]
    fn shares_receives_and_guards() {
        let tmp = std::env::temp_dir().join(format!("utk-wifi-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let src = tmp.join("a.txt");
        std::fs::write(&src, "hello phone").unwrap();
        let srv = Server::start(
            IpAddr::V4(Ipv4Addr::LOCALHOST),
            vec![("notes ü.txt".into(), File::open(&src).unwrap())],
            tmp.join("in"),
        )
        .unwrap();
        let url = srv.url().to_string();
        let tok = url.split('/').nth(3).unwrap().to_string();

        // Without the token: nothing.
        assert!(call(&url, "GET / HTTP/1.1\r\n\r\n", b"").starts_with("HTTP/1.1 404"));
        assert!(call(&url, "GET /f/0 HTTP/1.1\r\n\r\n", b"").starts_with("HTTP/1.1 404"));
        // The page lists the file, escaped.
        let p = call(&url, &format!("GET /{tok}/ HTTP/1.1\r\n\r\n"), b"");
        assert!(
            p.starts_with("HTTP/1.1 200") && p.contains("notes ü.txt") && p.contains("11 bytes"),
            "{p}"
        );
        // Download, twice (the file is rewound).
        for _ in 0..2 {
            let d = call(&url, &format!("GET /{tok}/f/0 HTTP/1.1\r\n\r\n"), b"");
            assert!(
                d.ends_with("\r\n\r\nhello phone")
                    && d.contains("filename*=UTF-8''notes%20%C3%BC.txt"),
                "{d}"
            );
        }
        assert_eq!(srv.sent(), 2);
        // Upload: a path in the name stays a plain name inside the folder.
        let body = b"from the pc";
        let u = call(
            &url,
            &format!(
                "PUT /{tok}/up?name=..%2F..%2Fevil%20%C3%A9.txt HTTP/1.1\r\nContent-Length: {}\r\n\r\n",
                body.len()
            ),
            body,
        );
        assert!(u.starts_with("HTTP/1.1 200"), "{u}");
        let got = srv.received();
        assert_eq!(got.len(), 1);
        assert_eq!(got[0].name, "evil é.txt");
        assert!(got[0].path.starts_with(tmp.join("in")));
        assert_eq!(std::fs::read(&got[0].path).unwrap(), body);
        // A cut upload leaves nothing.
        let c = call(
            &url,
            &format!("PUT /{tok}/up?name=cut.bin HTTP/1.1\r\nContent-Length: 100\r\n\r\n"),
            b"short",
        );
        assert!(c.starts_with("HTTP/1.1 500"), "{c}");
        assert!(!tmp.join("in").join("cut.bin").exists());
        assert_eq!(srv.received().len(), 1);
        assert!(
            call(&url, &format!("PUT /{tok}/up?name=x HTTP/1.1\r\n\r\n"), b"")
                .starts_with("HTTP/1.1 411")
        );

        srv.stop();
        std::thread::sleep(Duration::from_millis(300));
        assert!(!srv.running());
        assert!(
            TcpStream::connect(url.trim_start_matches("http://").split('/').next().unwrap())
                .is_err()
        );
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn percent_codes() {
        assert_eq!(pct_decode("a%20b+c%C3%A9%2"), "a b cé%2");
        assert_eq!(pct_encode("a b/é"), "a%20b%2F%C3%A9");
    }
}
