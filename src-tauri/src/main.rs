// Sürüm derlemesinde arka planda konsol penceresi açılmasın.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod commands;
mod db;
#[cfg(target_os = "macos")]
mod macos_menu;
mod models;
mod recurrence;
mod reminders;
mod vault;

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::Manager;

/// Uygulama genelinde paylaşılan durum: tek bir SQLite bağlantısı ve kasa
/// açıkken parola kasasının veri anahtarı (yalnızca bellekte tutulur).
pub struct AppState {
    pub db: Mutex<rusqlite::Connection>,
    pub vault: Mutex<Option<vault::Key>>,
    pub data_dir: PathBuf,
}

fn main() {
    let builder = tauri::Builder::default();
    // macOS'ta Türkçe uygulama menüsü; ⌘C/⌘V gibi düzenleme kısayolları buna bağlıdır.
    #[cfg(target_os = "macos")]
    let builder = builder.menu(macos_menu::build);
    builder
        .plugin(tauri_plugin_notification::init())
        // Yalnızca Rust'tan (yedekleme komutları) kullanılır; arayüze izin verilmez.
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            // Yarıda kalmış bir geri yüklemenin çalışma kopyası.
            backup::remove_db_files(&data_dir.join(backup::WORK_FILE));
            let conn = db::open(&data_dir.join(db::DB_FILE))?;
            app.manage(AppState {
                db: Mutex::new(conn),
                vault: Mutex::new(None),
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
            commands::vault_status,
            commands::vault_setup,
            commands::vault_unlock,
            commands::vault_lock,
            commands::vault_change_master,
            commands::vault_reset,
            commands::vault_list,
            commands::vault_create,
            commands::vault_update,
            commands::vault_delete,
            commands::backup_export,
            commands::backup_import_prepare,
            commands::backup_import_finish,
            commands::open_backup_folder,
        ])
        .run(tauri::generate_context!())
        .expect("Yapılacaklar başlatılamadı");
}
