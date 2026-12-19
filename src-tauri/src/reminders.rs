//! Arka planda anımsatıcıları denetler; zamanı gelince Windows bildirimi gösterir
//! ve arayüze `reminders` olayı gönderir.

use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::db::{self, AppError, AppResult};
use crate::AppState;

pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        loop {
            if let Err(e) = tick(&app) {
                eprintln!("Anımsatıcı denetimi başarısız: {e}");
            }
            std::thread::sleep(Duration::from_secs(15));
        }
    });
}

fn tick(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<AppState>();
    let (due, enabled) = {
        let c = state
            .db
            .lock()
            .map_err(|_| AppError::from("Veritabanına erişilemedi."))?;
        let now = chrono::Local::now().format("%Y-%m-%dT%H:%M").to_string();
        let due = db::take_due_reminders(&c, &now)?;
        let enabled = db::flag(&c, "reminders", true)?;
        (due, enabled)
    };
    if due.is_empty() {
        return Ok(());
    }
    if enabled {
        for t in &due {
            let mut body = format!("Liste: {}", t.list_name);
            if let Some(d) = t.due_date.as_deref().and_then(db::parse_date) {
                body.push_str(&format!(" · Son tarih: {}", d.format("%d.%m.%Y")));
            }
            let _ = app
                .notification()
                .builder()
                .title(t.title.clone())
                .body(body)
                .show();
        }
    }
    let _ = app.emit("reminders", &due);
    Ok(())
}
