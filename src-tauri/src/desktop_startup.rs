use serde::Serialize;
use tauri::Window;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StartupSettings {
    autostart: bool,
    close_to_tray: bool,
}

#[cfg(windows)]
mod windows {
    use std::io::{self, ErrorKind};
    use tauri::{
        AppHandle, Manager, Window,
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    };
    use winreg::{
        RegKey,
        enums::{HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE},
    };

    const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const SETTINGS_KEY: &str = r"Software\Soundy";
    const APP_NAME: &str = "Soundy";
    pub(super) const TRAY_ID: &str = "soundy-main";

    fn read_setting<T: winreg::types::FromRegValue>(
        path: &str,
        name: &str,
    ) -> io::Result<Option<T>> {
        let value = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(path, KEY_READ)
            .and_then(|key| key.get_value(name));
        match value {
            Ok(value) => Ok(Some(value)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    pub(super) fn autostart() -> io::Result<bool> {
        read_setting::<String>(RUN_KEY, APP_NAME)
            .map(|value| value.is_some_and(|value| !value.is_empty()))
    }

    pub(super) fn set_autostart(enabled: bool) -> Result<(), String> {
        let user = RegKey::predef(HKEY_CURRENT_USER);
        if enabled {
            if cfg!(debug_assertions) {
                return Err("Автозапуск доступен в релизной сборке Soundy.".into());
            }
            let exe = std::env::current_exe().map_err(|error| error.to_string())?;
            let command = format!("\"{}\"", exe.display());
            let (key, _) = user
                .create_subkey(RUN_KEY)
                .map_err(|error| error.to_string())?;
            key.set_value(APP_NAME, &command)
                .map_err(|error| error.to_string())
        } else {
            match user
                .open_subkey_with_flags(RUN_KEY, KEY_SET_VALUE)
                .and_then(|key| key.delete_value(APP_NAME))
            {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
                Err(error) => Err(error.to_string()),
            }
        }
    }

    pub(super) fn close_to_tray() -> io::Result<bool> {
        read_setting::<u32>(SETTINGS_KEY, "CloseToTray").map(|value| value == Some(1))
    }

    pub(super) fn set_close_to_tray(enabled: bool) -> io::Result<()> {
        let (key, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(SETTINGS_KEY)?;
        key.set_value("CloseToTray", &u32::from(enabled))
    }

    fn show_main_window(app: &AppHandle) {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }

    pub(super) fn hide_window(window: &Window) -> Result<(), String> {
        let app = window.app_handle();
        let tray = match app.tray_by_id(TRAY_ID) {
            Some(tray) => {
                tray.set_visible(true).map_err(|error| error.to_string())?;
                tray
            }
            None => {
                let open = MenuItem::with_id(
                    app,
                    "soundy-tray-open",
                    "Открыть Soundy",
                    true,
                    None::<&str>,
                )
                .map_err(|error| error.to_string())?;
                let exit = MenuItem::with_id(app, "soundy-tray-quit", "Выйти", true, None::<&str>)
                    .map_err(|error| error.to_string())?;
                let menu =
                    Menu::with_items(app, &[&open, &exit]).map_err(|error| error.to_string())?;
                TrayIconBuilder::with_id(TRAY_ID)
                    .icon(tauri::include_image!("icons/icon.png"))
                    .tooltip("Soundy")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "soundy-tray-open" => show_main_window(app),
                        "soundy-tray-quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if matches!(
                            event,
                            TrayIconEvent::Click {
                                button: MouseButton::Left,
                                button_state: MouseButtonState::Up,
                                ..
                            }
                        ) {
                            show_main_window(tray.app_handle());
                        }
                    })
                    .build(app)
                    .map_err(|error| error.to_string())?
            }
        };
        if let Err(error) = window.hide() {
            let _ = tray.set_visible(false);
            return Err(error.to_string());
        }
        Ok(())
    }
}

#[tauri::command]
pub(crate) fn desktop_startup_settings() -> Result<StartupSettings, String> {
    #[cfg(windows)]
    return Ok(StartupSettings {
        autostart: windows::autostart().map_err(|error| error.to_string())?,
        close_to_tray: windows::close_to_tray().map_err(|error| error.to_string())?,
    });
    #[cfg(not(windows))]
    Err("Параметры запуска доступны в Windows.".into())
}

#[tauri::command]
pub(crate) fn set_desktop_startup_setting(
    #[allow(unused_variables)] window: Window,
    setting: String,
    enabled: bool,
) -> Result<(), String> {
    #[cfg(windows)]
    match (setting.as_str(), enabled) {
        ("autostart", enabled) => windows::set_autostart(enabled),
        ("closeToTray", enabled) => {
            windows::set_close_to_tray(enabled).map_err(|error| error.to_string())?;
            if !enabled {
                use tauri::Manager;
                if let Some(tray) = window.app_handle().tray_by_id(windows::TRAY_ID) {
                    let _ = tray.set_visible(false);
                }
            }
            Ok(())
        }
        _ => Err("Неизвестный параметр запуска.".into()),
    }
    #[cfg(not(windows))]
    {
        let _ = (setting, enabled);
        Err("Параметры запуска доступны в Windows.".into())
    }
}

#[cfg(windows)]
pub(crate) fn try_hide(window: &Window) -> Result<bool, String> {
    if window.label() != "main" || !windows::close_to_tray().unwrap_or(false) {
        return Ok(false);
    }
    windows::hide_window(window)?;
    Ok(true)
}

#[tauri::command]
pub(crate) fn desktop_window_hidden(
    #[allow(unused_variables)] window: Window,
) -> Result<bool, String> {
    #[cfg(desktop)]
    return (|| Ok(window.is_minimized()? || !window.is_visible()?))()
        .map_err(|error: tauri::Error| error.to_string());
    #[cfg(not(desktop))]
    Ok(false)
}
