use serde::Serialize;

#[derive(Serialize, serde::Deserialize)]
pub struct AccountResponse {
    status: u16,
    body: String,
}

#[tauri::command]
pub async fn account_request(
    #[allow(unused_variables)] app: tauri::AppHandle,
    path: String,
    method: String,
    body: Option<String>,
    token: Option<String>,
) -> Result<AccountResponse, String> {
    let moderation_target = path.strip_prefix("/api/admin/users/").is_some_and(|id| {
        id.len() == 16 && id.bytes().all(|c| c.is_ascii_hexdigit())
    });
    let chat_peer = path.strip_prefix("/api/chat/dm/").is_some_and(|id| {
        id.len() == 16 && id.bytes().all(|c| c.is_ascii_hexdigit())
    });
    let allowed = matches!((method.as_str(), path.as_str()),
        ("GET", "/api/me" | "/api/admin/users" | "/api/chat/global" | "/api/chat/conversations" | "/api/auth/security") |
        ("POST", "/api/me" | "/api/sync" | "/api/auth/logout" | "/api/auth/password" |
            "/api/auth/sessions/revoke" | "/api/auth/2fa/verify" | "/api/auth/2fa/setup" |
            "/api/auth/2fa/enable" | "/api/auth/2fa/disable" | "/api/auth/2fa/recovery" |
            "/api/chat/global" | "/api/chat/presence" |
            "/api/auth/register/send-code" | "/api/auth/register" |
            "/api/auth/login/send-code" | "/api/auth/login/code" | "/api/auth/login" |
            "/api/auth/reset-password/send-code" | "/api/auth/reset-password")
    ) || (method == "POST" && moderation_target) || (chat_peer && matches!(method.as_str(), "GET" | "POST"));
    if !allowed || body.as_ref().is_some_and(|s| s.len() > 7 * 1024 * 1024) ||
        token.as_ref().is_some_and(|s| s.len() != 43 || !s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')) {
        return Err("Invalid account request".into());
    }
    #[cfg(target_os = "android")]
    {
        use tauri::Manager;
        let transport = app.state::<tauri::plugin::PluginHandle<tauri::Wry>>();
        return transport.run_mobile_plugin_async("request", serde_json::json!({
            "path": path, "method": method, "body": body, "token": token,
        })).await.map_err(|_| "Account request failed".to_string());
    }
    #[cfg(not(target_os = "android"))]
    tauri::async_runtime::spawn_blocking(move || request(&path, &method, body.as_deref(), token.as_deref()))
        .await.map_err(|_| "Account request failed".to_string())?
}

#[cfg(desktop)]
fn request(path: &str, method: &str, body: Option<&str>, token: Option<&str>) -> Result<AccountResponse, String> {
    request_with_resolve(path, method, body, token, false)
        .or_else(|_| request_with_resolve(path, method, body, token, true))
}

#[cfg(desktop)]
fn request_with_resolve(path: &str, method: &str, body: Option<&str>, token: Option<&str>, resolve_direct: bool) -> Result<AccountResponse, String> {
    use std::{io::Write, process::{Command, Stdio}};
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut command = Command::new(std::path::Path::new(
            &std::env::var_os("SystemRoot").ok_or("Windows directory unavailable")?
        ).join("System32").join("curl.exe"));
        command.creation_flags(0x08000000);
        command
    };
    #[cfg(not(windows))]
    let mut command = Command::new("curl");

    if resolve_direct {
        command.args(["--resolve", "soundy.space:443:31.77.57.120"]);
    }

    // Send credentials on stdin, so they don't appear in the process command line.
    let mut config = String::new();
    if let Some(token) = token {
        config.push_str(&format!("header = \"X-Soundy-Token: {token}\"\n"));
    }
    if let Some(body) = body {
        let quoted = body.replace('\\', "\\\\").replace('"', "\\\"")
            .replace('\n', "\\n").replace('\r', "\\r").replace('\t', "\\t");
        config.push_str(&format!("header = \"Content-Type: application/json\"\ndata-binary = \"{quoted}\"\n"));
    }

    let mut child = command.args([
        "-q", "--config", "-", "--silent", "--show-error", "--proto", "=https",
        "--connect-timeout", "6", "--max-time", "15", "--max-filesize", "33554432",
        "--request", method, "--write-out", "\n%{http_code}", "--",
        &format!("https://soundy.space{path}"),
    ]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null())
        .spawn().map_err(|_| "Could not start account request")?;
    let write = child.stdin.take().ok_or("Missing request input")?.write_all(config.as_bytes());
    let output = child.wait_with_output().map_err(|_| "Account request failed")?;
    if write.is_err() || !output.status.success() { return Err("Account request failed".into()); }
    let raw = String::from_utf8(output.stdout).map_err(|_| "Invalid account response")?;
    let (body, status) = raw.rsplit_once('\n').ok_or("Missing response status")?;
    Ok(AccountResponse { status: status.parse().map_err(|_| "Invalid response status")?, body: body.into() })
}

#[cfg(all(not(desktop), not(target_os = "android")))]
fn request(_: &str, _: &str, _: Option<&str>, _: Option<&str>) -> Result<AccountResponse, String> {
    Err("Native account transport is available on desktop".into())
}


#[cfg(target_os = "android")]
pub fn android_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    use tauri::Manager;
    tauri::plugin::Builder::new("soundy-accounts")
        .setup(|app, api| {
            app.manage(api.register_android_plugin("com.soundy.desktop", "AccountsPlugin")?);
            Ok(())
        })
        .build()
}
