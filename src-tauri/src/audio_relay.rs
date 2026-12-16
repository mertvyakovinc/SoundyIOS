use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, SocketAddrV4, TcpListener, TcpStream},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::{Arc, OnceLock, atomic::{AtomicUsize, Ordering}},
    thread,
    time::Duration,
};
use tauri::Url;

static RELAY: OnceLock<Result<String, String>> = OnceLock::new();

pub fn start() -> Result<String, String> {
    RELAY.get_or_init(|| {
        let listener = TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let mut secret = [0u8; 24];
        getrandom::fill(&mut secret).map_err(|e| e.to_string())?;
        let path = "/".to_owned() + &secret.iter().map(|b| format!("{b:02x}")).collect::<String>();
        let endpoint = format!("http://127.0.0.1:{port}{path}");
        thread::Builder::new().name("soundy-audio".into()).spawn(move || {
            let active = Arc::new(AtomicUsize::new(0));
            for socket in listener.incoming().flatten() {
                if active.fetch_update(Ordering::AcqRel, Ordering::Acquire, |n| (n < 12).then_some(n + 1)).is_err() {
                    continue;
                }
                let active = active.clone();
                let permit = StreamPermit(active);
                let path = path.clone();
                let _ = thread::Builder::new().spawn(move || {
                    let _permit = permit;
                    let _ = serve(socket, &path);
                });
            }
        }).map_err(|e| e.to_string())?;
        Ok(endpoint)
    }).clone()
}

struct StreamPermit(Arc<AtomicUsize>);
impl Drop for StreamPermit {
    fn drop(&mut self) { self.0.fetch_sub(1, Ordering::Release); }
}

fn supported(url: &Url) -> bool {
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    let Some(host) = url.host_str() else { return false; };
    let path = url.path();
    if host == "soundy.space" {
        if matches!(path, "/api/stream/sc" | "/api/stream/yt" | "/api/stream/vk") { return true; }
        let parts: Vec<_> = path.split('/').collect();
        if matches!(parts.as_slice(), ["", "api", "soundy-relay", "yandex", "audio", id]
            if (1..=15).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit())) { return true; }
        return false;
    }
    host.ends_with(".sndcdn.com") || host.ends_with(".vkuseraudio.net") ||
        (host.ends_with(".googlevideo.com") && path == "/videoplayback") ||
        ((host.ends_with(".music.yandex.net") || host.ends_with(".storage.yandex.net")) && path.starts_with("/get-mp3/")) ||
        (host.ends_with(".strm.yandex.net") && path.starts_with("/music-v2/"))
}

fn simple(socket: &mut TcpStream, status: &str, origin: Option<&str>) -> io::Result<()> {
    write!(socket, "HTTP/1.1 {status}\r\nConnection: close\r\nContent-Length: 0\r\n")?;
    if let Some(origin) = origin {
        write!(socket, "Access-Control-Allow-Origin: {origin}\r\n")?;
    }
    if status == "204 No Content" {
        write!(socket, "Access-Control-Allow-Methods: GET, HEAD\r\nAccess-Control-Allow-Headers: Range\r\n")?;
    }
    write!(socket, "\r\n")
}

fn serve(mut socket: TcpStream, path: &str) -> io::Result<()> {
    socket.set_read_timeout(Some(Duration::from_secs(5)))?;
    socket.set_write_timeout(Some(Duration::from_secs(12)))?;
    let mut headers = BufReader::new((&socket).take(16_384));
    let mut line = String::new();
    headers.read_line(&mut line)?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_owned();
    let target = parts.next().unwrap_or("");
    let request = Url::parse(&format!("http://127.0.0.1{target}")).ok();
    let source = request.filter(|url| url.path() == path).and_then(|url| {
        url.query_pairs().find(|(key, _)| key == "source").and_then(|(_, value)| Url::parse(&value).ok())
    });
    let mut origin = None;
    let mut range = None;
    loop {
        line.clear();
        if headers.read_line(&mut line)? == 0 { return Ok(()); }
        if line == "\r\n" { break; }
        if let Some((key, raw)) = line.split_once(':') {
            let value = raw.trim();
            if key.eq_ignore_ascii_case("origin") {
                origin = match value {
                    "http://tauri.localhost" => Some("http://tauri.localhost"),
                    "https://tauri.localhost" => Some("https://tauri.localhost"),
                    "http://localhost:1420" => Some("http://localhost:1420"),
                    "http://127.0.0.1:1420" => Some("http://127.0.0.1:1420"),
                    _ => None,
                };
            } else if key.eq_ignore_ascii_case("range") {
                range = value.strip_prefix("bytes=").and_then(|bytes| bytes.split_once('-')).filter(|(start, end)| {
                    (!start.is_empty() || !end.is_empty()) && start.len() <= 19 && end.len() <= 19 &&
                    start.bytes().chain(end.bytes()).all(|b| b.is_ascii_digit())
                }).map(|_| value.to_owned());
            }
        }
    }
    drop(headers);
    let Some(origin) = origin else { return simple(&mut socket, "403 Forbidden", None); };
    let Some(source) = source.filter(supported) else { return simple(&mut socket, "404 Not Found", Some(origin)); };
    if method == "OPTIONS" { return simple(&mut socket, "204 No Content", Some(origin)); }
    if !matches!(method.as_str(), "GET" | "HEAD") { return simple(&mut socket, "405 Method Not Allowed", Some(origin)); }

    let curl_path = std::path::Path::new(
        &std::env::var_os("SystemRoot").ok_or_else(|| io::Error::other("Windows directory unavailable"))?
    ).join("System32").join("curl.exe");
    let proxy = super::load_network_proxy();
    let mut source = source;
    for _ in 0..=3 {
        let mut curl = Command::new(&curl_path);
        curl.creation_flags(0x08000000).args([
            "-q", "--globoff", "--silent", "--include", "--no-buffer", "--suppress-connect-headers",
            "--proto", "=https", "--connect-timeout", "6", "--speed-time", "12",
            "--speed-limit", "1", "--max-time", "900", "-H", "Accept-Encoding: identity",
        ]);
        if method == "HEAD" { curl.arg("--head"); }
        if let Some(range) = &range { curl.args(["-H", &format!("Range: {range}")]); }
        if source.host_str() == Some("soundy.space") && source.path().starts_with("/api/soundy-relay/") {
            curl.args(["--noproxy", "soundy.space"]);
        } else if let Some(proxy) = &proxy { curl.args(["--proxy", proxy]); }
        let Ok(mut child) = curl.args(["--", source.as_str()])
            .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() else { break; };
        let result = match child.stdout.take() {
            Some(stdout) => forward(&mut socket, BufReader::with_capacity(65536, stdout), origin, method == "HEAD"),
            None => break,
        };
        let _ = child.kill();
        let _ = child.wait();
        let Some(location) = result? else { return Ok(()); };
        let Ok(next) = source.join(&location) else { break; };
        if !supported(&next) || next == source { break; }
        source = next;
    }
    simple(&mut socket, "502 Bad Gateway", Some(origin))
}

fn forward(socket: &mut TcpStream, mut upstream: impl BufRead, origin: &str, head: bool) -> io::Result<Option<String>> {
    let bad_gateway = |socket: &mut TcpStream| simple(socket, "502 Bad Gateway", Some(origin)).map(|_| None);
    let mut line = String::new();
    (&mut upstream).take(4096).read_line(&mut line)?;
    let status = match line.split_whitespace().nth(1) {
        Some("200") => "200 OK",
        Some("206") => "206 Partial Content",
        Some("301" | "302" | "303" | "307" | "308") => "redirect",
        Some("416") => "416 Range Not Satisfiable",
        _ => return bad_gateway(socket),
    };
    let mut response_headers = Vec::new();
    let mut audio_type = false;
    {
        let mut limited = (&mut upstream).take(16_384);
        loop {
            line.clear();
            if limited.read_line(&mut line)? == 0 {
                return bad_gateway(socket);
            }
            if line == "\r\n" { break; }
            let Some((key, raw)) = line.split_once(':') else { continue; };
            let name = key.to_ascii_lowercase();
            let value = raw.trim();
            if !value.bytes().all(|b| (32..127).contains(&b)) { continue; }
            if status == "redirect" && name == "location" { return Ok(Some(value.to_owned())); }
            match name.as_str() {
                "content-type" => {
                    let mime = value.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
                    audio_type = mime.starts_with("audio/") ||
                        matches!(mime.as_str(), "application/octet-stream" | "video/mp4" | "video/webm");
                }
                "content-length" if value.parse::<u64>().is_err() => continue,
                "accept-ranges" | "content-length" | "content-range" => {}
                _ => continue,
            }
            response_headers.push((name, value.to_owned()));
        }
    }
    if status.starts_with("416") {
        write!(socket, "HTTP/1.1 {status}\r\nConnection: close\r\nAccess-Control-Allow-Origin: {origin}\r\nContent-Length: 0\r\n")?;
        for (name, value) in response_headers {
            if name == "content-range" { write!(socket, "{name}: {value}\r\n")?; }
        }
        return write!(socket, "\r\n").map(|_| None);
    }
    if !audio_type || status == "redirect" || (!head && upstream.fill_buf()?.is_empty()) { return bad_gateway(socket); }
    write!(socket, "HTTP/1.1 {status}\r\nConnection: close\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: {origin}\r\n")?;
    write!(socket, "Access-Control-Expose-Headers: Content-Range\r\n")?;
    for (name, value) in response_headers { write!(socket, "{name}: {value}\r\n")?; }
    write!(socket, "\r\n")?;
    if !head { io::copy(&mut upstream, socket)?; }
    Ok(None)
}
