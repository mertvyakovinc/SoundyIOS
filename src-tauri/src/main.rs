// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Crash diagnostic logger
    std::panic::set_hook(Box::new(|info| {
        let backtrace = std::backtrace::Backtrace::capture();
        let msg = format!(
            "--- Soundy Crash Report ---\nTimestamp: {:?}\nInfo: {}\nLocation: {:?}\nBacktrace:\n{:?}\n",
            std::time::SystemTime::now(),
            info,
            info.location(),
            backtrace
        );
        #[cfg(target_os = "windows")]
        {
            let data_root = std::env::var_os("LOCALAPPDATA")
                .map(std::path::PathBuf::from)
                .unwrap_or_else(std::env::temp_dir);
            let soundy_dir = data_root.join("Soundy");
            let _ = std::fs::create_dir_all(&soundy_dir);
            let _ = std::fs::write(soundy_dir.join("crash.log"), msg);
        }
        #[cfg(not(target_os = "windows"))]
        let _ = std::fs::write("crash.log", msg);
    }));

    soundytauri_lib::run();
}
