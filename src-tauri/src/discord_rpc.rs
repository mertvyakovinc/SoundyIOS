use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct DiscordActivityPayload {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub cover_url: Option<String>,
    pub duration_sec: Option<u64>,
    pub current_time_sec: Option<u64>,
    pub is_playing: bool,
}

#[cfg(not(desktop))]
pub fn init_discord_rpc() {}

#[cfg(not(desktop))]
pub fn update_activity(_payload: Option<DiscordActivityPayload>) {}

#[cfg(desktop)]
mod imp {
    use super::*;
    use std::fs::{File, OpenOptions};
    use std::io::{Read, Write};
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::{Mutex, OnceLock};
    use std::thread;
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

    const SOUNDY_DISCORD_CLIENT_ID: &str = "1129859263741837373";

    pub enum RpcMessage {
        Update(Option<DiscordActivityPayload>),
    }

    static RPC_SENDER: OnceLock<Mutex<Sender<RpcMessage>>> = OnceLock::new();

    fn truncate_str(s: &str, max_len: usize) -> String {
        if s.chars().count() > max_len {
            let mut truncated: String = s.chars().take(max_len.saturating_sub(3)).collect();
            truncated.push_str("...");
            truncated
        } else {
            s.to_string()
        }
    }

    pub fn init_discord_rpc() {
        let (tx, rx) = channel::<RpcMessage>();
        if RPC_SENDER.set(Mutex::new(tx)).is_ok() {
            thread::spawn(move || {
                discord_rpc_worker(rx);
            });
        }
    }

    pub fn update_activity(payload: Option<DiscordActivityPayload>) {
        if let Some(mutex) = RPC_SENDER.get() {
            if let Ok(sender) = mutex.lock() {
                let _ = sender.send(RpcMessage::Update(payload));
            }
        }
    }

    struct DiscordPipe {
        file: File,
    }

    impl DiscordPipe {
        fn connect() -> Option<Self> {
            for i in 0..10 {
                let path = format!(r"\\.\pipe\discord-ipc-{}", i);
                if let Ok(file) = OpenOptions::new().read(true).write(true).open(&path) {
                    let mut pipe = DiscordPipe { file };
                    if pipe.handshake().is_ok() {
                        return Some(pipe);
                    }
                }
            }
            None
        }

        fn write_frame(&mut self, opcode: u32, payload: &str) -> std::io::Result<()> {
            let bytes = payload.as_bytes();
            let len = bytes.len() as u32;
            let mut buf = Vec::with_capacity(8 + bytes.len());
            buf.extend_from_slice(&opcode.to_le_bytes());
            buf.extend_from_slice(&len.to_le_bytes());
            buf.extend_from_slice(bytes);
            self.file.write_all(&buf)?;
            self.file.flush()?;
            Ok(())
        }

        fn read_frame(&mut self) -> std::io::Result<(u32, String)> {
            let mut hdr = [0u8; 8];
            self.file.read_exact(&mut hdr)?;
            let opcode = u32::from_le_bytes([hdr[0], hdr[1], hdr[2], hdr[3]]);
            let len = u32::from_le_bytes([hdr[4], hdr[5], hdr[6], hdr[7]]) as usize;
            let mut payload = vec![0u8; len];
            self.file.read_exact(&mut payload)?;
            let text = String::from_utf8_lossy(&payload).to_string();
            Ok((opcode, text))
        }

        fn handshake(&mut self) -> std::io::Result<()> {
            let handshake_json = serde_json::json!({
                "v": 1,
                "client_id": SOUNDY_DISCORD_CLIENT_ID
            }).to_string();
            self.write_frame(0, &handshake_json)?;
            let (opcode, _) = self.read_frame()?;
            if opcode == 1 {
                Ok(())
            } else {
                Err(std::io::Error::new(std::io::ErrorKind::Other, "Invalid handshake response"))
            }
        }

        fn set_activity(&mut self, payload: Option<&DiscordActivityPayload>) -> std::io::Result<()> {
            let now_unix = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();

            let activity_value = match payload {
                Some(p) => {
                    let raw_title = if p.title.trim().is_empty() {
                        "Без названия".to_string()
                    } else {
                        p.title.trim().to_string()
                    };
                    let details = truncate_str(&raw_title, 120);

                    let raw_state = if p.is_playing {
                        if p.artist.trim().is_empty() {
                            "Soundy".to_string()
                        } else {
                            p.artist.trim().to_string()
                        }
                    } else {
                        if p.artist.trim().is_empty() {
                            "На паузе".to_string()
                        } else {
                            format!("{} (На паузе)", p.artist.trim())
                        }
                    };
                    let state = truncate_str(&raw_state, 120);

                    let mut act = serde_json::Map::new();
                    act.insert("details".into(), serde_json::Value::String(details));
                    act.insert("state".into(), serde_json::Value::String(state));

                    if p.is_playing {
                        let cur = p.current_time_sec.unwrap_or(0);
                        let start = now_unix.saturating_sub(cur);
                        let mut ts = serde_json::Map::new();
                        ts.insert("start".into(), serde_json::Value::Number(start.into()));
                        if let Some(dur) = p.duration_sec {
                            if dur > cur {
                                let end = start + dur;
                                ts.insert("end".into(), serde_json::Value::Number(end.into()));
                            }
                        }
                        act.insert("timestamps".into(), serde_json::Value::Object(ts));
                    }

                    let mut assets = serde_json::Map::new();
                    if let Some(ref cover) = p.cover_url {
                        if !cover.is_empty() && (cover.starts_with("http://") || cover.starts_with("https://")) {
                            assets.insert("large_image".into(), serde_json::Value::String(cover.clone()));
                            let album_or_title = p.album.as_ref().filter(|a| !a.is_empty()).unwrap_or(&p.title);
                            assets.insert("large_text".into(), serde_json::Value::String(truncate_str(album_or_title, 120)));
                        }
                    }

                    if p.is_playing {
                        assets.insert("small_image".into(), serde_json::Value::String("play".into()));
                        assets.insert("small_text".into(), serde_json::Value::String("Слушает в Soundy".into()));
                    } else {
                        assets.insert("small_image".into(), serde_json::Value::String("pause".into()));
                        assets.insert("small_text".into(), serde_json::Value::String("На паузе".into()));
                    }
                    act.insert("assets".into(), serde_json::Value::Object(assets));

                    let buttons = serde_json::json!([
                        {
                            "label": "Слушать в Soundy",
                            "url": "https://soundy.space"
                        }
                    ]);
                    act.insert("buttons".into(), buttons);

                    serde_json::Value::Object(act)
                }
                None => serde_json::Value::Null,
            };

            let frame_json = serde_json::json!({
                "cmd": "SET_ACTIVITY",
                "args": {
                    "pid": std::process::id(),
                    "activity": activity_value
                },
                "nonce": format!("soundy-{}", now_unix)
            }).to_string();

            self.write_frame(1, &frame_json)?;
            let _ = self.read_frame();
            Ok(())
        }
    }

    fn discord_rpc_worker(rx: Receiver<RpcMessage>) {
        let mut pipe: Option<DiscordPipe> = None;
        let mut last_connect_attempt = Instant::now() - Duration::from_secs(10);
        let mut current_payload: Option<DiscordActivityPayload> = None;

        loop {
            match rx.recv_timeout(Duration::from_secs(4)) {
                Ok(RpcMessage::Update(payload)) => {
                    current_payload = payload;
                    while let Ok(RpcMessage::Update(newer_payload)) = rx.try_recv() {
                        current_payload = newer_payload;
                    }
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    if let Some(ref mut p) = pipe {
                        let _ = p.set_activity(None);
                    }
                    break;
                }
            }

            if pipe.is_none() {
                if last_connect_attempt.elapsed() >= Duration::from_secs(3) {
                    last_connect_attempt = Instant::now();
                    pipe = DiscordPipe::connect();
                }
            }

            if let Some(ref mut p) = pipe {
                if let Err(e) = p.set_activity(current_payload.as_ref()) {
                    eprintln!("[Discord RPC] Pipe communication error: {:?}. Reconnecting...", e);
                    pipe = None;
                    last_connect_attempt = Instant::now();
                }
            }
        }
    }
}

#[cfg(desktop)]
pub use imp::{init_discord_rpc, update_activity};

