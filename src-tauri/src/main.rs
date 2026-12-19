// Sürüm derlemesinde arka planda konsol penceresi açılmasın.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod db;
mod models;
mod recurrence;
mod reminders;

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::Manager;

/// Uygulama genelinde paylaşılan durum: tek bir SQLite bağlantısı.
pub struct AppState {
    pub db: Mutex<rusqlite::Connection>,
    pub data_dir: PathBuf,
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let conn = db::open(&data_dir.join("yapilacaklar.db"))?;
            app.manage(AppState {
                db: Mutex::new(conn),
                data_dir,
            });
            reminders::spawn(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::get_tasks,
            commands::get_task,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::reorder_tasks,
            commands::add_step,
            commands::update_step,
            commands::delete_step,
            commands::promote_step,
            commands::reorder_steps,
            commands::add_attachment,
            commands::open_attachment,
            commands::delete_attachment,
            commands::create_list,
            commands::update_list,
            commands::delete_list,
            commands::duplicate_list,
            commands::create_group,
            commands::update_group,
            commands::delete_group,
            commands::reorder_sidebar,
            commands::set_setting,
            commands::open_data_folder,
        ])
        .run(tauri::generate_context!())
        .expect("Yapılacaklar başlatılamadı");
}
