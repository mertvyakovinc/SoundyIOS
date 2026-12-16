use tauri::{Emitter, Manager, Window};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

static PENDING_DEEP_LINK: Mutex<Option<String>> = Mutex::new(None);

#[cfg(windows)]
fn register_soundy_protocol() {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;
    if let Ok(exe) = std::env::current_exe() {
        let exe_str = exe.to_string_lossy();
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok((key, _)) = hkcu.create_subkey("Software\\Classes\\soundy") {
            let _ = key.set_value("", &"URL:Soundy Protocol");
            let _ = key.set_value("URL Protocol", &"");
            if let Ok((cmd_key, _)) = key.create_subkey("shell\\open\\command") {
                let _ = cmd_key.set_value("", &format!("\"{}\" \"%1\"", exe_str));
            }
        }
    }
}

#[tauri::command]
fn take_pending_deep_link() -> Option<String> {
    PENDING_DEEP_LINK.lock().ok().and_then(|mut guard| guard.take())
}

mod accounts;
mod desktop_startup;
mod discord_rpc;
use discord_rpc::{init_discord_rpc, update_activity, DiscordActivityPayload};

#[tauri::command]
fn set_discord_activity(activity: Option<DiscordActivityPayload>) -> Result<(), String> {
    update_activity(activity);
    Ok(())
}

#[tauri::command]
fn clear_discord_activity() -> Result<(), String> {
    update_activity(None);
    Ok(())
}

#[tauri::command]
fn win_minimize(#[allow(unused_variables)] window: Window) -> Result<(), String> {
    #[cfg(desktop)]
    {
        window.minimize().map_err(|e| e.to_string())
    }
    #[cfg(not(desktop))]
    {
        Ok(())
    }
}

#[tauri::command]
fn win_toggle_maximize(#[allow(unused_variables)] window: Window) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let is_max = window.is_maximized().map_err(|e| e.to_string())?;
        if is_max {
            window.unmaximize().map_err(|e| e.to_string())?;
            Ok(false)
        } else {
            window.maximize().map_err(|e| e.to_string())?;
            Ok(true)
        }
    }
    #[cfg(not(desktop))]
    {
        Ok(false)
    }
}

#[tauri::command]
fn win_toggle_fullscreen(#[allow(unused_variables)] window: Window) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let is_fs = window.is_fullscreen().map_err(|e| e.to_string())?;
        window.set_fullscreen(!is_fs).map_err(|e| e.to_string())?;
        Ok(!is_fs)
    }
    #[cfg(not(desktop))]
    {
        Ok(false)
    }
}

#[tauri::command]
fn win_close(#[allow(unused_variables)] window: Window) -> Result<(), String> {
    #[cfg(desktop)]
    {
        #[cfg(windows)]
        if desktop_startup::try_hide(&window)? {
            return Ok(());
        }
        window.app_handle().exit(0);
        Ok(())
    }
    #[cfg(not(desktop))]
    {
        Ok(())
    }
}

#[tauri::command]
fn win_is_maximized(#[allow(unused_variables)] window: Window) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        window.is_maximized().map_err(|e| e.to_string())
    }
    #[cfg(not(desktop))]
    {
        Ok(false)
    }
}

#[tauri::command]
fn minimize_window(window: Window) -> Result<(), String> {
    win_minimize(window)
}

#[tauri::command]
fn toggle_maximize(window: Window) -> Result<bool, String> {
    win_toggle_maximize(window)
}

#[tauri::command]
fn close_window(window: Window) -> Result<(), String> {
    win_close(window)
}

fn get_soundy_data_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        std::env::var("LOCALAPPDATA").ok().map(|p| PathBuf::from(p).join("Soundy"))
    }
    #[cfg(not(target_os = "windows"))]
    {
        None
    }
}

fn normalized_proxy_url(value: Option<String>) -> Result<Option<String>, String> {
    let Some(value) = value else { return Ok(None); };
    let value = value.trim();
    if value.is_empty() { return Ok(None); }
    if value.len() > 512 {
        return Err("Адрес прокси слишком длинный.".to_string());
    }
    let pattern = regex::Regex::new(r"(?i)^(https?|socks5)://(?:\[[0-9a-f:.]+\]|[a-z0-9.-]+):([0-9]{1,5})$")
        .map_err(|error| error.to_string())?;
    let captures = pattern.captures(value)
        .ok_or_else(|| "Нужен адрес HTTP(S) или SOCKS5 в формате хост:порт, без логина и пароля.".to_string())?;
    let port = captures.get(2).and_then(|value| value.as_str().parse::<u16>().ok())
        .filter(|port| *port > 0)
        .ok_or_else(|| "В адресе прокси указан неверный порт.".to_string())?;
    let _ = port;
    Ok(Some(value.to_string()))
}

#[tauri::command]
fn save_network_proxy(proxy_url: Option<String>) -> Result<(), String> {
    let proxy_url = normalized_proxy_url(proxy_url)?;
    #[cfg(windows)]
    {
        let directory = get_soundy_data_dir().ok_or_else(|| "Не удалось найти папку данных Soundy.".to_string())?;
        fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
        let path = directory.join("proxy.json");
        if let Some(proxy_url) = proxy_url {
            let data = serde_json::to_vec(&proxy_url).map_err(|error| error.to_string())?;
            fs::write(path, data).map_err(|error| error.to_string())?;
        } else if path.exists() {
            fs::remove_file(path).map_err(|error| error.to_string())?;
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = proxy_url;
        Err("Настройка прокси WebView пока доступна только в Windows.".to_string())
    }
}

fn load_network_proxy() -> Option<String> {
    let path = get_soundy_data_dir()?.join("proxy.json");
    let data = fs::read(path).ok()?;
    let value: String = serde_json::from_slice(&data).ok()?;
    normalized_proxy_url(Some(value)).ok().flatten()
}

#[cfg(windows)]
fn apply_saved_webview_proxy() {
    let proxy_url = load_network_proxy();
    let mut parts: Vec<String> = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default()
        .split_whitespace()
        .filter(|argument| {
            !argument.starts_with("--proxy-server=")
                && *argument != "--no-proxy-server"
                && *argument != "--disable-quic"
                && !argument.starts_with("--disable-features=")
        })
        .map(String::from)
        .collect();
    // Bypass ISP QUIC / ECH drops on Cloudflare-fronted endpoints.
    parts.push("--disable-quic".to_string());
    parts.push("--disable-features=EncryptedClientHello".to_string());
    if let Some(proxy_url) = proxy_url {
        parts.push(format!("--proxy-server={proxy_url}"));
    }
    // This runs before Tauri creates its WebView2 environment.
    unsafe { std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", parts.join(" ")); }
}

#[cfg(not(windows))]
fn apply_saved_webview_proxy() {}

#[tauri::command]
async fn get_user_playlists() -> Result<String, String> {
    read_soundy_cache("playlists.json").await
}

#[tauri::command]
fn get_user_settings() -> Result<String, String> {
    if let Some(dir) = get_soundy_data_dir() {
        let path = dir.join("settings.json");
        if path.exists() {
            return fs::read_to_string(path).map_err(|e| e.to_string());
        }
    }
    Ok("{}".to_string())
}

#[tauri::command]
async fn get_home_modern() -> Result<String, String> {
    read_soundy_cache("Cache/Home/modern.json").await
}

#[tauri::command]
async fn get_home_releases() -> Result<String, String> {
    read_soundy_cache("Cache/Home/releases.json").await
}

#[tauri::command]
async fn get_home_artists() -> Result<String, String> {
    read_soundy_cache("Cache/Home/artists.json").await
}

async fn read_soundy_cache(relative_path: &'static str) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(dir) = get_soundy_data_dir() else {
            return Ok("[]".to_string());
        };
        match fs::read_to_string(dir.join(relative_path)) {
            Ok(data) => Ok(data),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok("[]".to_string()),
            Err(err) => Err(err.to_string()),
        }
    })
    .await
    .map_err(|err| err.to_string())?
}

fn normalize_key_simple(s: &str) -> String {
    let lower = s.to_lowercase();
    let mut result = String::with_capacity(lower.len());
    let mut in_parens = 0;
    for c in lower.chars() {
        match c {
            '(' | '[' => in_parens += 1,
            ')' | ']' if in_parens > 0 => in_parens -= 1,
            _ if in_parens == 0 => {
                if c.is_alphanumeric() || c == ' ' {
                    result.push(c);
                }
            }
            _ => {}
        }
    }
    result.split_whitespace().collect::<Vec<&str>>().join(" ")
}

#[tauri::command]
async fn get_cached_lyrics(artist: String, title: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || read_cached_lyrics(artist, title))
        .await
        .map_err(|error| error.to_string())?
}

fn read_cached_lyrics(artist: String, title: String) -> Result<String, String> {
    let cache_dir = match get_soundy_data_dir() {
        Some(dir) => dir.join("Cache").join("Lyrics"),
        None => return Ok("{}".to_string()),
    };
    if !cache_dir.exists() {
        return Ok("{}".to_string());
    }

    let norm_art = normalize_key_simple(&artist);
    let norm_tit = normalize_key_simple(&title);

    // 1. Try full artist hash: v9|title|{norm_art}|{norm_tit}
    let alias_key = format!("v9|title|{}|{}", norm_art, norm_tit);
    let digest = md5::compute(alias_key.to_lowercase().as_bytes());
    let direct_path = cache_dir.join(format!("{:x}.json", digest));
    if direct_path.exists() {
        if let Ok(content) = fs::read_to_string(&direct_path) {
            return Ok(content);
        }
    }

    // 2. Try primary artist hash (if multiple artists)
    let primary_art = norm_art.split(',').next().unwrap_or("").trim();
    if !primary_art.is_empty() && primary_art != norm_art {
        let prim_key = format!("v9|title|{}|{}", primary_art, norm_tit);
        let prim_digest = md5::compute(prim_key.to_lowercase().as_bytes());
        let prim_path = cache_dir.join(format!("{:x}.json", prim_digest));
        if prim_path.exists() {
            if let Ok(content) = fs::read_to_string(&prim_path) {
                return Ok(content);
            }
        }
    }

    // 3. Scan disk cache files if not found by direct hash
    if let Ok(entries) = fs::read_dir(&cache_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.extension().map_or(false, |ext| ext == "json") {
                if let Ok(content) = fs::read_to_string(&p) {
                    let content_norm = normalize_key_simple(&content);
                    if content_norm.contains(&norm_tit) {
                        if norm_art.is_empty() 
                            || content_norm.contains(&norm_art) 
                            || (!primary_art.is_empty() && content_norm.contains(primary_art)) {
                            return Ok(content);
                        }
                    }
                }
            }
        }
    }

    Ok("{}".to_string())
}

#[tauri::command]
async fn save_cached_lyrics(artist: String, title: String, synced_lyrics: String, plain_lyrics: String, source: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || write_cached_lyrics(artist, title, synced_lyrics, plain_lyrics, source))
        .await
        .map_err(|error| error.to_string())?
}

fn write_cached_lyrics(artist: String, title: String, synced_lyrics: String, plain_lyrics: String, source: String) -> Result<bool, String> {
    let cache_dir = match get_soundy_data_dir() {
        Some(dir) => dir.join("Cache").join("Lyrics"),
        None => return Ok(false),
    };
    if let Err(_) = fs::create_dir_all(&cache_dir) {
        return Ok(false);
    }

    let norm_art = normalize_key_simple(&artist);
    let norm_tit = normalize_key_simple(&title);

    let payload = serde_json::json!({
        "Artist": artist,
        "Title": title,
        "SyncedLyrics": synced_lyrics,
        "PlainLyrics": plain_lyrics,
        "Source": source,
        "Version": 1
    });
    let payload_str = payload.to_string();

    // 1. Hash with full artist
    let alias_key = format!("v9|title|{}|{}", norm_art, norm_tit);
    let digest = md5::compute(alias_key.to_lowercase().as_bytes());
    let file_name = format!("{:x}.json", digest);
    let _ = fs::write(cache_dir.join(&file_name), &payload_str);

    // 2. If artist has multiple names (e.g. comma/feat), also save with primary artist
    let primary_art = norm_art.split(',').next().unwrap_or("").trim();
    if !primary_art.is_empty() && primary_art != norm_art {
        let prim_key = format!("v9|title|{}|{}", primary_art, norm_tit);
        let prim_digest = md5::compute(prim_key.to_lowercase().as_bytes());
        let prim_name = format!("{:x}.json", prim_digest);
        let _ = fs::write(cache_dir.join(&prim_name), &payload_str);
    }

    Ok(true)
}

#[tauri::command]
async fn proxy_fetch(url: String, head: Option<bool>, proxy_url: Option<String>, auth_header: Option<String>) -> Result<String, String> {
    let proxy_url = normalized_proxy_url(proxy_url)?.or_else(load_network_proxy);
    tauri::async_runtime::spawn_blocking(move || fetch_with_curl_auth(url, head.unwrap_or(false), proxy_url, auth_header))
        .await
        .map_err(|error| error.to_string())?
}

fn fetch_with_curl(url: String, head: bool, proxy_url: Option<String>) -> Result<String, String> {
    fetch_with_curl_auth(url, head, proxy_url, None)
}

fn fetch_with_curl_auth(url: String, head: bool, proxy_url: Option<String>, auth_header: Option<String>) -> Result<String, String> {
    #[cfg(not(target_os = "android"))]
    {
        let make_cmd = |resolve_direct: bool| {
            let mut command = std::process::Command::new(if cfg!(windows) { "curl.exe" } else { "curl" });
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x08000000);
            }
            if resolve_direct {
                command.args(["--resolve", "soundy.space:443:31.77.57.120"]);
            }
            command
        };
        let first = run_curl(make_cmd(false), &url, head, proxy_url.as_deref(), auth_header.as_deref());
        if first.is_err() && proxy_url.is_none() && url.starts_with("https://soundy.space/") {
            return run_curl(make_cmd(true), &url, head, proxy_url.as_deref(), auth_header.as_deref());
        }
        return first;
    }
    #[cfg(target_os = "android")]
    {
        let _ = (url, head, proxy_url, auth_header);
        Err("Native proxy fetch not available on Android".to_string())
    }
}

#[cfg(not(target_os = "android"))]
fn run_curl(mut command: std::process::Command, url: &str, head: bool, proxy_url: Option<&str>, auth_header: Option<&str>) -> Result<String, String> {
    let musicbrainz = url.starts_with("https://musicbrainz.org/ws/2/");
    let yandex_api = url.starts_with("https://api.music.yandex.net/") || url.starts_with("https://api.music.yandex.ru/");
    let user_agent = if musicbrainz {
        command.arg("--fail");
        "Soundy/1.0 (https://soundy.space/)"
    } else {
        if yandex_api {
            command.arg("--fail");
        }
        command.arg("-k");
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    };
    command.args([
        "-sS", "-L",
        "--connect-timeout", "6",
        "--max-time", "12",
        "-A", user_agent,
    ]);
    if yandex_api && !head {
        let client_header = if url.contains("/get-file-info") {
            "X-Yandex-Music-Client: YandexMusicDesktopAppWindows/5.13.2"
        } else {
            "X-Yandex-Music-Client: YandexMusicAndroid/24023621"
        };
        command.args([
            "-H", client_header,
            "--retry", "1",
            "--retry-delay", "0",
        ]);
        if !url.contains("/get-mp3/") {
            command.args(["-H", "Accept: application/json"]);
        }
    }
    if let Some(auth) = auth_header {
        command.args(["-H", auth]);
    }
    if let Some(proxy_url) = proxy_url {
        command.args(["--proxy", proxy_url]);
    }
    if head {
        command.args(["--head", "--fail", "--output", if cfg!(windows) { "NUL" } else { "/dev/null" }, "--write-out", "%{content_type}"]);
    }
    let output = command.args(["--", url]).output().map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).into_owned())
    }
}

fn decode_cp1251(bytes: &[u8]) -> String {
    bytes.iter().map(|&b| {
        if b < 0x80 {
            b as char
        } else if b >= 0xC0 {
            std::char::from_u32(0x0410 + (b as u32 - 0xC0)).unwrap_or('?')
        } else {
            match b {
                0xA8 => 'Ё',
                0xB8 => 'ё',
                0xA5 => 'Ґ',
                0xB4 => 'ґ',
                0xAA => 'Є',
                0xBA => 'є',
                0xAF => 'Ї',
                0xBF => 'ї',
                0xB2 => 'І',
                0xB3 => 'і',
                0x97 => '—',
                0x96 => '–',
                0xAB => '«',
                0xBB => '»',
                0x85 => '…',
                0x91 => '‘',
                0x92 => '’',
                0x93 => '“',
                0x94 => '”',
                0xA0 => ' ',
                0xB0 => '°',
                _ => '?',
            }
        }
    }).collect()
}

#[tauri::command]
async fn search_vk_tracks(query: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_vk_tracks(query))
        .await
        .map_err(|error| error.to_string())?
}

fn fetch_vk_tracks(query: String) -> Result<String, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let output = std::process::Command::new("curl.exe")
            .args(&[
                "-s", "-L", "-k",
                "--connect-timeout", "3",
                "--max-time", "6",
                "-H", "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "-H", "X-Requested-With: XMLHttpRequest",
                "-H", "Referer: https://vk.com/audios0",
                "-H", "Content-Type: application/x-www-form-urlencoded",
                "--data", "act=load_section&al=1&claim=0&offset=0&type=search",
                "--data-urlencode", &format!("search_q={}", query),
                "https://vk.com/al_audio.php",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;

        if output.status.success() {
            let decoded = decode_cp1251(&output.stdout);
            Ok(decoded)
        } else {
            Err(String::from_utf8_lossy(&output.stderr).into_owned())
        }
    }
    #[cfg(all(not(windows), not(target_os = "android")))]
    {
        let output = std::process::Command::new("curl")
            .args(&[
                "-s", "-L", "-k",
                "--connect-timeout", "3",
                "--max-time", "6",
                "-H", "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "-H", "X-Requested-With: XMLHttpRequest",
                "-H", "Referer: https://vk.com/audios0",
                "-H", "Content-Type: application/x-www-form-urlencoded",
                "--data", "act=load_section&al=1&claim=0&offset=0&type=search",
                "--data-urlencode", &format!("search_q={}", query),
                "https://vk.com/al_audio.php",
            ])
            .output()
            .map_err(|e| e.to_string())?;

        if output.status.success() {
            let decoded = decode_cp1251(&output.stdout);
            Ok(decoded)
        } else {
            Err(String::from_utf8_lossy(&output.stderr).into_owned())
        }
    }
    #[cfg(target_os = "android")]
    {
        let _ = query;
        Err("VK search not supported natively on Android".to_string())
    }
}

#[tauri::command]
async fn search_zvuk_tracks(query: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_zvuk_tracks(query))
        .await
        .map_err(|error| error.to_string())?
}

fn fetch_zvuk_tracks(query: String) -> Result<String, String> {
    #[cfg(not(target_os = "android"))]
    {
        let payload = serde_json::json!({
            "query": "query Search($q: String!) { search(query: $q, limit: 25, tracks: true) { tracks { items { id title duration credits release { title image { src } } } } } }",
            "variables": { "q": query }
        })
        .to_string();

        let mut command = {
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                const CREATE_NO_WINDOW: u32 = 0x08000000;
                let mut cmd = std::process::Command::new("curl.exe");
                cmd.creation_flags(CREATE_NO_WINDOW);
                cmd
            }
            #[cfg(not(windows))]
            {
                std::process::Command::new("curl")
            }
        };

        let output = command
            .args([
                "-sS", "-L", "-k",
                "--connect-timeout", "5",
                "--max-time", "8",
                "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "-H", "Content-Type: application/json",
                "-H", "Accept: application/json",
                "-H", "Origin: https://zvuk.com",
                "-H", "Referer: https://zvuk.com/",
                "--data", &payload,
                "https://zvuk.com/api/v1/graphql",
            ])
            .output()
            .map_err(|e| e.to_string())?;

        if output.status.success() {
            let body = String::from_utf8_lossy(&output.stdout).into_owned();
            if body.trim_start().starts_with('{') {
                return Ok(body);
            }
            if body.contains("servicepipe") || body.contains("Ошибка доступа") {
                return Err("Zvuk blocked by ServicePipe (VPN/anti-bot)".to_string());
            }
        }
        Err("Zvuk search unavailable".to_string())
    }
    #[cfg(target_os = "android")]
    {
        let _ = query;
        Err("Zvuk native search not supported on Android".to_string())
    }
}

fn extract_xml_tag<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    let open_tag = format!("<{}>", tag);
    let close_tag = format!("</{}>", tag);
    let start = xml.find(&open_tag)? + open_tag.len();
    let end = xml[start..].find(&close_tag)? + start;
    Some(&xml[start..end])
}

fn sha256_bytes(input: &[u8]) -> [u8; 32] {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let mut msg = input.to_vec();
    let bit_len = (msg.len() as u64) * 8;
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());
    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        for (idx, val) in [a, b, c, d, e, f, g, hh].iter().enumerate() {
            h[idx] = h[idx].wrapping_add(*val);
        }
    }
    let mut out = [0u8; 32];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> [u8; 32] {
    let mut k_pad = [0u8; 64];
    if key.len() > 64 {
        let hashed = sha256_bytes(key);
        k_pad[..32].copy_from_slice(&hashed);
    } else {
        k_pad[..key.len()].copy_from_slice(key);
    }
    let mut ipad = [0x36u8; 64];
    let mut opad = [0x5cu8; 64];
    for i in 0..64 {
        ipad[i] ^= k_pad[i];
        opad[i] ^= k_pad[i];
    }
    let mut inner = Vec::with_capacity(64 + data.len());
    inner.extend_from_slice(&ipad);
    inner.extend_from_slice(data);
    let inner_hash = sha256_bytes(&inner);
    let mut outer = [0u8; 96];
    outer[..64].copy_from_slice(&opad);
    outer[64..].copy_from_slice(&inner_hash);
    sha256_bytes(&outer)
}

fn base64_encode_nopad(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((data.len() * 4 + 2) / 3);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
        out.push(TABLE[(b0 >> 2) & 0x3f] as char);
        out.push(TABLE[((b0 & 0x03) << 4) | ((b1 >> 4) & 0x0f)] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((b1 & 0x0f) << 2) | ((b2 >> 6) & 0x03)] as char);
        }
        if chunk.len() > 2 {
            out.push(TABLE[b2 & 0x3f] as char);
        }
    }
    out
}

fn fetch_yandex_lossless_file_info(clean_id: &str, proxy_url: Option<String>, auth_header: Option<String>) -> Option<String> {
    let auth = auth_header?;
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?
        .as_secs();
    let sign_payload = format!("{ts}{clean_id}losslessflacflac-mp4aache-aacmp3raw");
    let sig = hmac_sha256(b"kzqU4XhfCaY6B6JTHODeq5", sign_payload.as_bytes());
    let sign = base64_encode_nopad(&sig)
        .replace('+', "%2B")
        .replace('/', "%2F");
    let url = format!(
        "https://api.music.yandex.net/get-file-info?ts={ts}&trackId={clean_id}&quality=lossless&codecs=flac,flac-mp4,aac,he-aac,mp3&transports=raw&sign={sign}"
    );
    let raw = fetch_with_curl_auth(url, false, proxy_url, Some(auth)).ok()?;
    let json: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let info = &json["result"]["downloadInfo"];
    let stream_url = info["url"]
        .as_str()
        .or_else(|| info["urls"].as_array().and_then(|arr| arr.first()).and_then(|v| v.as_str()))?;
    if stream_url.starts_with("https://") {
        Some(stream_url.to_string())
    } else {
        None
    }
}

fn fetch_yandex_stream(track_id: &str, proxy_url: Option<String>, yandex_token: Option<String>) -> Result<String, String> {
    let clean_id = track_id.trim_start_matches("ym:");
    if clean_id.is_empty() || !clean_id.chars().all(|c| c.is_ascii_digit()) {
        return Err("Invalid track id".to_string());
    }

    let auth_header = yandex_token
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .map(|t| format!("Authorization: OAuth {}", t.trim_start_matches("OAuth ").trim()));

    if let Some(lossless_url) = fetch_yandex_lossless_file_info(clean_id, proxy_url.clone(), auth_header.clone()) {
        return Ok(lossless_url);
    }

    let download_info_api = format!("https://api.music.yandex.net/tracks/{}/download-info", clean_id);
    let info_raw = fetch_with_curl_auth(download_info_api, false, proxy_url.clone(), auth_header.clone())?;
    let info_json: serde_json::Value = serde_json::from_str(&info_raw).map_err(|e| e.to_string())?;

    let full_items: Vec<&serde_json::Value> = info_json["result"]
        .as_array()
        .map(|arr| arr.iter().filter(|item| item["preview"].as_bool() == Some(false)).collect())
        .unwrap_or_default();

    let best_item = full_items
        .iter()
        .max_by_key(|item| item["bitrateInKbps"].as_u64().unwrap_or(0))
        .copied();

    let download_info_url = best_item
        .and_then(|item| item["downloadInfoUrl"].as_str())
        .ok_or_else(|| "No full stream for this track".to_string())?;

    if best_item.and_then(|item| item["direct"].as_bool()) == Some(true)
        && !download_info_url.contains("/get-mp3/")
    {
        return Ok(download_info_url.to_string());
    }

    let xml_raw = fetch_with_curl_auth(download_info_url.to_string(), false, proxy_url, auth_header)?;

    let host = extract_xml_tag(&xml_raw, "host").ok_or_else(|| "Missing host".to_string())?;
    let path = extract_xml_tag(&xml_raw, "path").ok_or_else(|| "Missing path".to_string())?;
    let ts = extract_xml_tag(&xml_raw, "ts").ok_or_else(|| "Missing ts".to_string())?;
    let s = extract_xml_tag(&xml_raw, "s").ok_or_else(|| "Missing s".to_string())?;

    let path_slice = if path.starts_with('/') { &path[1..] } else { &path };
    let salt = "XGRlBW9FXlekgbPrrVORZlNGaSQ5AwXfaKRrUC";
    let sign_src = format!("{}{}{}", salt, path_slice, s);
    let digest = md5::compute(sign_src.as_bytes());

    let direct_url = format!("https://{}/get-mp3/{:x}/{}{}", host, digest, ts, path);
    Ok(direct_url)
}


#[tauri::command]
fn set_app_window_icon(
    #[allow(unused_variables)] app: tauri::AppHandle,
    #[allow(unused_variables)] rgba: Option<Vec<u8>>,
    #[allow(unused_variables)] width: u32,
    #[allow(unused_variables)] height: u32,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let icon = if let Some(bytes) = rgba {
            if width == 0 || height == 0 || bytes.len() != (width as usize) * (height as usize) * 4 {
                return Err("Invalid icon dimensions".to_string());
            }
            tauri::image::Image::new_owned(bytes, width, height)
        } else {
            tauri::include_image!("icons/icon.png").to_owned()
        };
        for (_, window) in app.webview_windows() {
            let _ = window.set_icon(icon.clone());
        }
    }
    Ok(())
}

#[tauri::command]
async fn resolve_yandex_stream(track_id: String, proxy_url: Option<String>, yandex_token: Option<String>) -> Result<String, String> {
    let proxy_url = normalized_proxy_url(proxy_url)?.or_else(load_network_proxy);
    tauri::async_runtime::spawn_blocking(move || fetch_yandex_stream(&track_id, proxy_url, yandex_token))
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(windows)]
mod audio_relay;

#[tauri::command]
fn send_windows_notification(title: String, body: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let script = r#"
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$t = [System.Security.SecurityElement]::Escape($env:SOUNDY_NOTIF_TITLE)
$b = [System.Security.SecurityElement]::Escape($env:SOUNDY_NOTIF_BODY)
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml("<toast><visual><binding template='ToastGeneric'><text>$t</text><text>$b</text></binding></visual></toast>")
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show($toast)
"#;
        let mut cmd = std::process::Command::new("powershell.exe");
        cmd.creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
            .env("SOUNDY_NOTIF_TITLE", title)
            .env("SOUNDY_NOTIF_BODY", body);
        cmd.spawn().map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = (title, body);
        Ok(())
    }
}

#[tauri::command]
fn start_audio_relay() -> Result<String, String> {
    #[cfg(windows)]
    { audio_relay::start() }
    #[cfg(not(windows))]
    { Err("Desktop audio relay is available on Windows".into()) }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    register_soundy_protocol();
    if let Some(deep) = std::env::args().find(|a| a.starts_with("soundy://")) {
        if let Ok(mut guard) = PENDING_DEEP_LINK.lock() {
            *guard = Some(deep);
        }
    }
    apply_saved_webview_proxy();
    init_discord_rpc();
    let builder = tauri::Builder::default();
    #[cfg(target_os = "android")]
    let builder = builder.plugin(accounts::android_plugin());
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(deep) = args.iter().find(|a| a.starts_with("soundy://")).cloned() {
                if let Ok(mut guard) = PENDING_DEEP_LINK.lock() {
                    *guard = Some(deep.clone());
                }
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.emit("soundy-deep-link", deep);
                }
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    #[cfg(windows)]
    let builder = builder.on_window_event(|window, event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            if desktop_startup::try_hide(window).unwrap_or(false) {
                api.prevent_close();
            }
        }
    });
    let context = tauri::generate_context!();
    #[cfg(all(windows, dev, debug_assertions))]
    let context = {
        let mut context = context;
        if let Some(window) = context.config_mut().app.windows.iter_mut().find(|window| window.label == "main") {
            window.url = tauri::WebviewUrl::App("index.html".into());
        }
        context
    };
    builder.setup(|app| {
            #[cfg(desktop)]
            {
                let icon = tauri::include_image!("icons/icon.png");
                for (_, window) in app.webview_windows() {
                    let _ = window.set_icon(icon.clone());
                }
            }
            let _ = app;
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            accounts::account_request,
            win_minimize,
            win_toggle_maximize,
            win_toggle_fullscreen,
            win_close,
            win_is_maximized,
            desktop_startup::desktop_startup_settings,
            desktop_startup::set_desktop_startup_setting,
            desktop_startup::desktop_window_hidden,
            minimize_window,
            toggle_maximize,
            close_window,
            get_user_playlists,
            get_user_settings,
            get_home_modern,
            get_home_releases,
            get_home_artists,
            get_cached_lyrics,
            save_cached_lyrics,
            proxy_fetch,
            save_network_proxy,
            search_vk_tracks,
            search_zvuk_tracks,
            set_app_window_icon,
            resolve_yandex_stream,
            start_audio_relay,
            send_windows_notification,
            set_discord_activity,
            clear_discord_activity,
            take_pending_deep_link,
        ])
        .run(context)
        .expect("error while running tauri application");
}
