//! Arayüzün `invoke` ile çağırdığı Tauri komutları. Parametre adları JavaScript
//! tarafında da snake_case kullanılır.

use std::path::{Path, PathBuf};
use std::sync::MutexGuard;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use rusqlite::Connection;
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::db::{self, AppError, AppResult};
use crate::models::*;
use crate::{backup, vault};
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

// ---------------------------------------------------------------------------
// Parola kasası. Kilit sırası her zaman önce veritabanı, sonra kasa anahtarıdır.
// Argon2 türetmesi zaman aldığından ana parola alan komutlar (`async`) ana
// iş parçacığını bloklamadan çalışır.
// ---------------------------------------------------------------------------

fn vault_slot<'a>(
    state: &'a State<'_, AppState>,
) -> AppResult<MutexGuard<'a, Option<vault::Key>>> {
    state
        .vault
        .lock()
        .map_err(|_| AppError::from("Parola kasasına erişilemedi."))
}

/// Kasa açıksa anahtarla birlikte `f`'yi çalıştırır.
fn with_key<T>(
    state: &State<'_, AppState>,
    f: impl FnOnce(&Connection, &vault::Key) -> AppResult<T>,
) -> AppResult<T> {
    let c = lock(state)?;
    let slot = vault_slot(state)?;
    let key = slot
        .as_ref()
        .ok_or_else(|| AppError::from("Parola kasası kilitli."))?;
    f(&c, key)
}

fn vault_status_of(c: &Connection, slot: &Option<vault::Key>) -> AppResult<VaultStatus> {
    Ok(VaultStatus {
        initialized: vault::is_initialized(c)?,
        unlocked: slot.is_some(),
    })
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_status(state: State<'_, AppState>) -> AppResult<VaultStatus> {
    let c = lock(&state)?;
    let slot = vault_slot(&state)?;
    vault_status_of(&c, &slot)
}

#[tauri::command(async, rename_all = "snake_case")]
pub fn vault_setup(state: State<'_, AppState>, master: String) -> AppResult<VaultStatus> {
    let c = lock(&state)?;
    let key = vault::setup(&c, &master)?;
    let mut slot = vault_slot(&state)?;
    *slot = Some(key);
    vault_status_of(&c, &slot)
}

#[tauri::command(async, rename_all = "snake_case")]
pub fn vault_unlock(state: State<'_, AppState>, master: String) -> AppResult<VaultStatus> {
    let c = lock(&state)?;
    let key = vault::unlock(&c, &master)?;
    let mut slot = vault_slot(&state)?;
    *slot = Some(key);
    vault_status_of(&c, &slot)
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_lock(state: State<'_, AppState>) -> AppResult<()> {
    *vault_slot(&state)? = None;
    Ok(())
}

#[tauri::command(async, rename_all = "snake_case")]
pub fn vault_change_master(
    state: State<'_, AppState>,
    old_master: String,
    new_master: String,
) -> AppResult<()> {
    let c = lock(&state)?;
    vault::change_master(&c, &old_master, &new_master)
}

/// Kasayı ve tüm kayıtları siler.
#[tauri::command(rename_all = "snake_case")]
pub fn vault_reset(state: State<'_, AppState>) -> AppResult<()> {
    let c = lock(&state)?;
    vault::reset(&c)?;
    *vault_slot(&state)? = None;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_list(state: State<'_, AppState>) -> AppResult<Vec<VaultEntry>> {
    with_key(&state, vault::list)
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_create(state: State<'_, AppState>, entry: VaultFields) -> AppResult<VaultEntry> {
    with_key(&state, |c, k| vault::create(c, k, &entry))
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_update(
    state: State<'_, AppState>,
    id: i64,
    entry: VaultFields,
) -> AppResult<VaultEntry> {
    with_key(&state, |c, k| vault::update(c, k, id, &entry))
}

#[tauri::command(rename_all = "snake_case")]
pub fn vault_delete(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    with_key(&state, |c, _| vault::delete(c, id))
}

// ---------------------------------------------------------------------------
// Yedekleme (`backup.rs`). Dosya iletişim kutuları Rust tarafında açılır; bu
// yüzden arayüze dosya sistemi veya iletişim kutusu izni verilmez. İletişim
// kutusu açıkken veritabanı kilitlenmez.
// ---------------------------------------------------------------------------

fn picked(p: Option<FilePath>) -> AppResult<Option<PathBuf>> {
    p.map(|p| p.into_path().map_err(|_| AppError::from("Seçilen dosyanın yolu kullanılamıyor.")))
        .transpose()
}

fn same_file(a: &Path, b: &Path) -> bool {
    matches!((std::fs::canonicalize(a), std::fs::canonicalize(b)), (Ok(x), Ok(y)) if x == y)
}

/// Kaydetme iletişim kutusunu açar ve yedeği seçilen dosyaya yazar.
/// Kullanıcı vazgeçerse `None` döner.
#[tauri::command(async, rename_all = "snake_case")]
pub fn backup_export(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> AppResult<Option<BackupInfo>> {
    let dest = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Yedeği kaydet")
        .set_file_name(backup::default_file_name())
        .add_filter("Yapılacaklar yedeği", &["db"])
        .blocking_save_file();
    let Some(dest) = picked(dest)? else {
        return Ok(None);
    };
    let c = lock(&state)?;
    backup::export(&c, &dest).map(Some)
}

/// Açma iletişim kutusunu açar, seçilen yedeği doğrulayıp geri yüklemeye
/// hazırlar ve özetini döndürür. Mevcut veriye dokunmaz; ardından
/// `backup_import_finish` çağrılmalıdır.
#[tauri::command(async, rename_all = "snake_case")]
pub fn backup_import_prepare(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> AppResult<Option<BackupInfo>> {
    let src = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Geri yüklenecek yedeği seçin")
        .add_filter("Yapılacaklar yedeği", &["db"])
        .add_filter("Tüm dosyalar", &["*"])
        .blocking_pick_file();
    let Some(src) = picked(src)? else {
        return Ok(None);
    };
    if same_file(&src, &state.data_dir.join(db::DB_FILE)) {
        return Err("Bu dosya uygulamanın şu an kullandığı veritabanı. Bir yedek dosyası seçin.".into());
    }
    backup::prepare(&src, &state.data_dir.join(backup::WORK_FILE)).map(Some)
}

/// `apply` ise hazırlanan yedeği geri yükler (önce mevcut verinin kopyasını
/// `yedekler/` klasörüne alır), değilse hazırlanan kopyayı siler.
#[tauri::command(async, rename_all = "snake_case")]
pub fn backup_import_finish(state: State<'_, AppState>, apply: bool) -> AppResult<()> {
    let work = state.data_dir.join(backup::WORK_FILE);
    if !apply {
        backup::remove_db_files(&work);
        return Ok(());
    }
    if !work.exists() {
        return Err("Önce geri yüklenecek yedeği seçin.".into());
    }
    let safety = state
        .data_dir
        .join(backup::SAFETY_DIR)
        .join(backup::safety_file_name());
    let result = {
        let mut c = lock(&state)?;
        let r = backup::restore(&mut c, &work, &safety);
        // Kasa anahtarı önceki veriye aitti; kasa kilitlenir.
        *vault_slot(&state)? = None;
        r
    };
    backup::remove_db_files(&work);
    result
}

#[tauri::command(rename_all = "snake_case")]
pub fn open_backup_folder(state: State<'_, AppState>) -> AppResult<()> {
    let dir = state.data_dir.join(backup::SAFETY_DIR);
    std::fs::create_dir_all(&dir)?;
    open::that(&dir).map_err(|e| AppError(format!("Klasör açılamadı: {e}")))
}
