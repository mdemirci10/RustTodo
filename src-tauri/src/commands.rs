//! Arayüzün `invoke` ile çağırdığı Tauri komutları. Parametre adları JavaScript
//! tarafında da snake_case kullanılır.

use std::sync::MutexGuard;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use rusqlite::Connection;
use tauri::State;

use crate::db::{self, AppError, AppResult};
use crate::models::*;
use crate::AppState;

fn lock<'a>(state: &'a State<'_, AppState>) -> AppResult<MutexGuard<'a, Connection>> {
    state
        .db
        .lock()
        .map_err(|_| AppError::from("Veritabanına erişilemedi."))
}

#[tauri::command(rename_all = "snake_case")]
pub fn get_state(state: State<'_, AppState>) -> AppResult<Snapshot> {
    let c = lock(&state)?;
    db::snapshot(&c, &state.data_dir)
}

#[tauri::command(rename_all = "snake_case")]
pub fn get_tasks(
    state: State<'_, AppState>,
    view: String,
    list_id: Option<i64>,
    query: Option<String>,
) -> AppResult<Vec<Task>> {
    let c = lock(&state)?;
    db::get_tasks(&c, &view, list_id, query.as_deref())
}

#[tauri::command(rename_all = "snake_case")]
pub fn get_task(state: State<'_, AppState>, id: i64) -> AppResult<TaskDetail> {
    let c = lock(&state)?;
    db::get_task_detail(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn create_task(state: State<'_, AppState>, input: NewTask) -> AppResult<Task> {
    let c = lock(&state)?;
    db::create_task(&c, &input)
}

#[tauri::command(rename_all = "snake_case")]
pub fn update_task(
    state: State<'_, AppState>,
    id: i64,
    patch: TaskPatch,
) -> AppResult<UpdateResult> {
    let c = lock(&state)?;
    db::update_task(&c, id, &patch)
}

#[tauri::command(rename_all = "snake_case")]
pub fn delete_task(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let c = lock(&state)?;
    db::delete_task(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn reorder_tasks(state: State<'_, AppState>, ids: Vec<i64>) -> AppResult<()> {
    let c = lock(&state)?;
    db::reorder_tasks(&c, &ids)
}

#[tauri::command(rename_all = "snake_case")]
pub fn add_step(state: State<'_, AppState>, task_id: i64, title: String) -> AppResult<Step> {
    let c = lock(&state)?;
    db::add_step(&c, task_id, &title)
}

#[tauri::command(rename_all = "snake_case")]
pub fn update_step(
    state: State<'_, AppState>,
    id: i64,
    title: Option<String>,
    completed: Option<bool>,
) -> AppResult<Step> {
    let c = lock(&state)?;
    db::update_step(&c, id, title.as_deref(), completed)
}

#[tauri::command(rename_all = "snake_case")]
pub fn delete_step(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let c = lock(&state)?;
    db::delete_step(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn promote_step(state: State<'_, AppState>, id: i64) -> AppResult<Task> {
    let c = lock(&state)?;
    db::promote_step(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn reorder_steps(state: State<'_, AppState>, ids: Vec<i64>) -> AppResult<()> {
    let c = lock(&state)?;
    db::reorder_steps(&c, &ids)
}

/// `data`: dosyanın base64 kodlanmış içeriği.
#[tauri::command(rename_all = "snake_case")]
pub fn add_attachment(
    state: State<'_, AppState>,
    task_id: i64,
    name: String,
    mime: String,
    data: String,
) -> AppResult<Attachment> {
    let bytes = STANDARD
        .decode(data.as_bytes())
        .map_err(|_| AppError::from("Dosya okunamadı."))?;
    let c = lock(&state)?;
    db::add_attachment(&c, task_id, &name, &mime, &bytes)
}

#[tauri::command(rename_all = "snake_case")]
pub fn open_attachment(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let path = {
        let c = lock(&state)?;
        db::export_attachment(&c, id, &std::env::temp_dir().join("Yapilacaklar"))?
    };
    open::that(&path).map_err(|e| AppError(format!("Dosya açılamadı: {e}")))
}

#[tauri::command(rename_all = "snake_case")]
pub fn delete_attachment(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let c = lock(&state)?;
    db::delete_attachment(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn create_list(state: State<'_, AppState>, name: Option<String>) -> AppResult<ListInfo> {
    let c = lock(&state)?;
    db::create_list(&c, name.as_deref())
}

#[tauri::command(rename_all = "snake_case")]
pub fn update_list(
    state: State<'_, AppState>,
    id: i64,
    patch: ListPatch,
) -> AppResult<ListInfo> {
    let c = lock(&state)?;
    db::update_list(&c, id, &patch)
}

#[tauri::command(rename_all = "snake_case")]
pub fn delete_list(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let c = lock(&state)?;
    db::delete_list(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn duplicate_list(state: State<'_, AppState>, id: i64) -> AppResult<ListInfo> {
    let c = lock(&state)?;
    db::duplicate_list(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn create_group(state: State<'_, AppState>, name: Option<String>) -> AppResult<GroupInfo> {
    let c = lock(&state)?;
    db::create_group(&c, name.as_deref())
}

#[tauri::command(rename_all = "snake_case")]
pub fn update_group(
    state: State<'_, AppState>,
    id: i64,
    name: Option<String>,
    collapsed: Option<bool>,
) -> AppResult<GroupInfo> {
    let c = lock(&state)?;
    db::update_group(&c, id, name.as_deref(), collapsed)
}

#[tauri::command(rename_all = "snake_case")]
pub fn delete_group(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let c = lock(&state)?;
    db::delete_group(&c, id)
}

#[tauri::command(rename_all = "snake_case")]
pub fn reorder_sidebar(state: State<'_, AppState>, items: Vec<SidebarItem>) -> AppResult<()> {
    let c = lock(&state)?;
    db::reorder_sidebar(&c, &items)
}

#[tauri::command(rename_all = "snake_case")]
pub fn set_setting(state: State<'_, AppState>, key: String, value: String) -> AppResult<()> {
    let c = lock(&state)?;
    db::set_setting(&c, &key, &value)
}

#[tauri::command(rename_all = "snake_case")]
pub fn open_data_folder(state: State<'_, AppState>) -> AppResult<()> {
    open::that(&state.data_dir).map_err(|e| AppError(format!("Klasör açılamadı: {e}")))
}
