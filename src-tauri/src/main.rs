#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod desktop;
mod monitoring;
mod startup;
use sconfig::{archive, covers, discovery, files, migration, storage, switching, updater};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

/// Read on every close request, so it must not wait for the library lock.
struct CloseToTray(AtomicBool);

fn icon() -> tauri::image::Image<'static> {
    tauri::image::Image::new_owned(include_bytes!("../icons/sconfig.rgba").to_vec(), 128, 128)
}

fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn show_tray(app: &AppHandle, on: bool) -> tauri::Result<()> {
    app.state::<CloseToTray>().0.store(on, Ordering::Relaxed);
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_visible(on)?;
    }
    Ok(())
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open SConfig", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    TrayIconBuilder::with_id("main")
        .icon(icon())
        .tooltip("SConfig")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show_window(app);
        }))
        .setup(|app| {
            let portable = std::env::args_os().any(|a| a == "--portable");
            let dir = if portable {
                std::env::current_exe()?
                    .parent()
                    .ok_or("Missing executable folder")?
                    .join("SConfigData")
            } else {
                app.path().app_local_data_dir()?
            };
            // These names are retained solely to import installations made before the rename.
            let previous = dir
                .parent()
                .ok_or("Missing workspace parent")?
                .join(if portable {
                    "SwitchboardData"
                } else {
                    "local.switchboard.configmanager"
                });
            if !dir.exists() && previous.join("library.sqlite3").is_file() {
                if let Err(error) = files::game_closed(std::path::Path::new("switchboard.exe")) {
                    rfd::MessageDialog::new()
                        .set_title("SConfig")
                        .set_description("Close the previous version of the app, then open SConfig again. SConfig will import your saved library and profiles on first launch.")
                        .set_level(rfd::MessageLevel::Warning)
                        .show();
                    return Err(error.into());
                }
                migration::import_workspace(&previous, &dir)?;
            }
            let store = storage::Store::open(&dir)?;
            let (changes,receiver)=std::sync::mpsc::channel();
            let tray = store.flag("tray", true);
            app.manage(CloseToTray(AtomicBool::new(tray)));
            app.manage(Mutex::new(desktop::Session {
                store,
                grants: Default::default(),
                watcher: None,
                changes,
            }));
            monitoring::start(app.handle().clone(),receiver);
            let window = app
                .config()
                .app
                .windows
                .first()
                .ok_or("Missing main window configuration")?;
            // Started by Windows at sign-in: stay out of the way.
            let quiet = std::env::args_os().any(|a| a == "--tray");
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), window)?
                .visible(!(quiet && tray))
                .build()?;
            window.set_icon(icon())?;
            if quiet && !tray {
                window.minimize()?;
            }
            create_tray(app.handle())?;
            show_tray(app.handle(), tray)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<CloseToTray>().0.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if paths.len() == 1
                    && paths[0]
                        .extension()
                        .is_some_and(|e| e.eq_ignore_ascii_case("zip"))
                {
                    let app = window.app_handle().clone();
                    let path = paths[0].clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        desktop::dropped_archive(&app, path)
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![desktop::request])
        .run(tauri::generate_context!())
        .expect("Unable to start SConfig");
}
