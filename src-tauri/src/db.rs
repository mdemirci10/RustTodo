//! SQLite veri katmanı. Tüm işlevler bir `Connection` alır; Tauri'den bağımsızdır
//! ve birim testleriyle doğrulanır.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::{Local, NaiveDate, NaiveDateTime};
use rusqlite::{params, Connection, OptionalExtension, Params, Row};

use crate::models::*;
use crate::recurrence;

// ---------------------------------------------------------------------------
// Hata türü
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct AppError(pub String);

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for AppError {}

impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        AppError(format!("Veritabanı hatası: {e}"))
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        AppError(format!("Dosya hatası: {e}"))
    }
}

impl From<&str> for AppError {
    fn from(s: &str) -> Self {
        AppError(s.to_string())
    }
}

impl From<String> for AppError {
    fn from(s: String) -> Self {
        AppError(s)
    }
}

impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.0)
    }
}

pub type AppResult<T> = Result<T, AppError>;

/// Microsoft To Do ile aynı sınır: dosya başına 25 MB.
pub const MAX_ATTACHMENT: usize = 25 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Tarih yardımcıları (yerel saat, "YYYY-AA-GG" ve "YYYY-AA-GGTSS:DD")
// ---------------------------------------------------------------------------

pub fn now_str() -> String {
    Local::now().format("%Y-%m-%dT%H:%M:%S").to_string()
}

pub fn today() -> NaiveDate {
    Local::now().date_naive()
}

pub fn date_str(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

pub fn today_str() -> String {
    date_str(today())
}

pub fn parse_date(s: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(s.get(..10)?, "%Y-%m-%d").ok()
}

pub fn parse_dt(s: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s.get(..16)?, "%Y-%m-%dT%H:%M").ok()
}

fn dt_str(d: NaiveDateTime) -> String {
    d.format("%Y-%m-%dT%H:%M").to_string()
}

fn norm_date(s: Option<&str>) -> AppResult<Option<String>> {
    match s.map(str::trim) {
        None | Some("") => Ok(None),
        Some(v) => parse_date(v)
            .map(|d| Some(date_str(d)))
            .ok_or_else(|| AppError::from("Geçersiz tarih.")),
    }
}

fn norm_dt(s: Option<&str>) -> AppResult<Option<String>> {
    match s.map(str::trim) {
        None | Some("") => Ok(None),
        Some(v) => parse_dt(v)
            .map(|d| Some(dt_str(d)))
            .ok_or_else(|| AppError::from("Geçersiz tarih veya saat.")),
    }
}

fn norm_rule(s: Option<&str>) -> AppResult<Option<String>> {
    match s.map(str::trim) {
        None | Some("") => Ok(None),
        Some(v) if recurrence::next_date(v, today()).is_some() => Ok(Some(v.to_string())),
        Some(_) => Err("Geçersiz yineleme kuralı.".into()),
    }
}

fn clean_title(s: &str) -> AppResult<String> {
    let t: String = s.trim().chars().take(255).collect();
    if t.is_empty() {
        return Err("Ad boş olamaz.".into());
    }
    Ok(t)
}

/// Türkçe büyük/küçük harf ve noktalı/noktasız i farkını yok sayan arama biçimi.
pub fn fold(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'İ' | 'I' | 'ı' => 'i',
            _ => c,
        })
        .flat_map(char::to_lowercase)
        .collect()
}

// ---------------------------------------------------------------------------
// Açılış ve şema
// ---------------------------------------------------------------------------

pub(crate) const SCHEMA_V1: &str = r#"
CREATE TABLE groups (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    position    REAL    NOT NULL DEFAULT 0,
    collapsed   INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL
);

CREATE TABLE lists (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL,
    theme           TEXT    NOT NULL DEFAULT 'blue',
    group_id        INTEGER REFERENCES groups(id) ON DELETE SET NULL,
    position        REAL    NOT NULL DEFAULT 0,
    sort_by         TEXT    NOT NULL DEFAULT 'manual',
    sort_asc        INTEGER NOT NULL DEFAULT 1,
    show_completed  INTEGER NOT NULL DEFAULT 1,
    is_default      INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT    NOT NULL
);

CREATE TABLE tasks (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id         INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    title           TEXT    NOT NULL,
    note            TEXT    NOT NULL DEFAULT '',
    completed       INTEGER NOT NULL DEFAULT 0,
    completed_at    TEXT,
    important       INTEGER NOT NULL DEFAULT 0,
    my_day          TEXT,
    due_date        TEXT,
    reminder_at     TEXT,
    reminder_fired  INTEGER NOT NULL DEFAULT 0,
    repeat_rule     TEXT,
    categories      TEXT    NOT NULL DEFAULT '',
    position        REAL    NOT NULL DEFAULT 0,
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL
);
CREATE INDEX idx_tasks_list     ON tasks(list_id);
CREATE INDEX idx_tasks_my_day   ON tasks(my_day);
CREATE INDEX idx_tasks_reminder ON tasks(reminder_at) WHERE reminder_fired = 0;

CREATE TABLE steps (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id     INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title       TEXT    NOT NULL,
    completed   INTEGER NOT NULL DEFAULT 0,
    position    REAL    NOT NULL DEFAULT 0
);
CREATE INDEX idx_steps_task ON steps(task_id);

CREATE TABLE attachments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id     INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    mime        TEXT    NOT NULL DEFAULT '',
    size        INTEGER NOT NULL,
    data        BLOB    NOT NULL,
    created_at  TEXT    NOT NULL
);
CREATE INDEX idx_attachments_task ON attachments(task_id);

CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;

/// Parola kasası (`vault.rs`). `vault` tek satırlıktır: ana paroladan türetilen
/// anahtarla şifrelenmiş veri anahtarını ve Argon2 ayarlarını tutar.
const SCHEMA_V2: &str = r#"
CREATE TABLE vault (
    id           INTEGER PRIMARY KEY CHECK (id = 1),
    salt         BLOB    NOT NULL,
    wrapped_key  BLOB    NOT NULL,
    kdf_m        INTEGER NOT NULL,
    kdf_t        INTEGER NOT NULL,
    kdf_p        INTEGER NOT NULL,
    created_at   TEXT    NOT NULL
);

CREATE TABLE vault_entries (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    data        BLOB    NOT NULL,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
);
"#;

/// Veri klasöründeki veritabanı dosyasının adı.
pub const DB_FILE: &str = "yapilacaklar.db";

/// `init`'in yükselttiği en son şema sürümü (`PRAGMA user_version`). Yeni bir
/// şema adımı eklerken bunu da artırın; yedekten geri yükleme daha yeni bir
/// sürümle alınmış yedekleri bununla reddeder.
pub const SCHEMA_VERSION: i64 = 2;

/// SQLite başlığındaki `application_id` ("YAPL"); yedek dosyalarını tanımak için.
/// 1.1.0'dan önce oluşturulan veritabanlarında 0'dır, `init` ayarlar.
pub const APP_ID: i64 = 0x5941_504C;

pub fn open(path: &Path) -> AppResult<Connection> {
    let conn = Connection::open(path)?;
    init(&conn)?;
    Ok(conn)
}

pub fn init(conn: &Connection) -> AppResult<()> {
    conn.busy_timeout(Duration::from_secs(5))?;
    let _mode: String = conn.query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;

    let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version < 1 {
        let tx = conn.unchecked_transaction()?;
        tx.execute_batch(SCHEMA_V1)?;
        tx.execute(
            "INSERT INTO lists (name, theme, position, is_default, created_at)
             VALUES (?1, 'blue', 0, 1, ?2)",
            params!["Görevler", now_str()],
        )?;
        tx.execute_batch("PRAGMA user_version = 1;")?;
        tx.commit()?;
    }
    if version < 2 {
        let tx = conn.unchecked_transaction()?;
        tx.execute_batch(SCHEMA_V2)?;
        tx.execute_batch("PRAGMA user_version = 2;")?;
        tx.commit()?;
    }
    let app_id: i64 = conn.query_row("PRAGMA application_id", [], |r| r.get(0))?;
    if app_id != APP_ID {
        conn.execute_batch(&format!("PRAGMA application_id = {APP_ID};"))?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

pub fn get_setting(c: &Connection, key: &str) -> AppResult<Option<String>> {
    Ok(c
        .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0))
        .optional()?)
}

pub fn set_setting(c: &Connection, key: &str, value: &str) -> AppResult<()> {
    c.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

pub fn flag(c: &Connection, key: &str, default: bool) -> AppResult<bool> {
    Ok(match get_setting(c, key)?.as_deref() {
        Some("1") => true,
        Some("0") => false,
        _ => default,
    })
}

fn all_settings(c: &Connection) -> AppResult<HashMap<String, String>> {
    let mut st = c.prepare("SELECT key, value FROM settings")?;
    let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    let mut map = HashMap::new();
    for row in rows {
        let (k, v) = row?;
        map.insert(k, v);
    }
    Ok(map)
}

// ---------------------------------------------------------------------------
// Listeler ve gruplar
// ---------------------------------------------------------------------------

const LIST_SELECT: &str = "SELECT l.id, l.name, l.theme, l.group_id, l.position, l.sort_by,
        l.sort_asc, l.show_completed, l.is_default,
        (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.completed = 0)
    FROM lists l";

fn list_from_row(r: &Row) -> rusqlite::Result<ListInfo> {
    Ok(ListInfo {
        id: r.get(0)?,
        name: r.get(1)?,
        theme: r.get(2)?,
        group_id: r.get(3)?,
        position: r.get(4)?,
        sort_by: r.get(5)?,
        sort_asc: r.get(6)?,
        show_completed: r.get(7)?,
        is_default: r.get(8)?,
        count: r.get(9)?,
    })
}

pub fn get_lists(c: &Connection) -> AppResult<Vec<ListInfo>> {
    let mut st = c.prepare(&format!("{LIST_SELECT} ORDER BY l.position, l.id"))?;
    let rows = st.query_map([], list_from_row)?;
    let lists = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(lists)
}

pub fn get_list(c: &Connection, id: i64) -> AppResult<ListInfo> {
    c.query_row(&format!("{LIST_SELECT} WHERE l.id = ?1"), [id], list_from_row)
        .optional()?
        .ok_or_else(|| AppError::from("Liste bulunamadı."))
}

fn default_list_id(c: &Connection) -> AppResult<i64> {
    Ok(c.query_row(
        "SELECT id FROM lists WHERE is_default = 1 ORDER BY id LIMIT 1",
        [],
        |r| r.get(0),
    )?)
}

fn unique_name(c: &Connection, table: &str, base: &str) -> AppResult<String> {
    let sql = format!("SELECT COUNT(*) FROM {table} WHERE name = ?1");
    let exists = |n: &str| -> AppResult<bool> {
        Ok(c.query_row(&sql, [n], |r| r.get::<_, i64>(0))? > 0)
    };
    if !exists(base)? {
        return Ok(base.to_string());
    }
    for i in 1.. {
        let candidate = format!("{base} ({i})");
        if !exists(&candidate)? {
            return Ok(candidate);
        }
    }
    unreachable!()
}

/// Kenar çubuğundaki (gruplar + gruba ait olmayan listeler) en büyük sıranın bir fazlası.
fn next_sidebar_pos(c: &Connection) -> AppResult<f64> {
    Ok(c.query_row(
        "SELECT COALESCE(MAX(p), 0) + 1 FROM (
            SELECT position AS p FROM lists WHERE is_default = 0
            UNION ALL SELECT position AS p FROM groups)",
        [],
        |r| r.get(0),
    )?)
}

pub fn create_list(c: &Connection, name: Option<&str>) -> AppResult<ListInfo> {
    let name = match name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(n) => clean_title(n)?,
        None => unique_name(c, "lists", "Adsız liste")?,
    };
    let pos = next_sidebar_pos(c)?;
    c.execute(
        "INSERT INTO lists (name, theme, position, created_at) VALUES (?1, 'blue', ?2, ?3)",
        params![name, pos, now_str()],
    )?;
    get_list(c, c.last_insert_rowid())
}

pub fn update_list(c: &Connection, id: i64, p: &ListPatch) -> AppResult<ListInfo> {
    let tx = c.unchecked_transaction()?;
    if let Some(name) = &p.name {
        let name = clean_title(name)?;
        tx.execute(
            "UPDATE lists SET name = ?1 WHERE id = ?2 AND is_default = 0",
            params![name, id],
        )?;
    }
    if let Some(theme) = &p.theme {
        tx.execute("UPDATE lists SET theme = ?1 WHERE id = ?2", params![theme, id])?;
    }
    if let Some(sort_by) = &p.sort_by {
        tx.execute("UPDATE lists SET sort_by = ?1 WHERE id = ?2", params![sort_by, id])?;
    }
    if let Some(asc) = p.sort_asc {
        tx.execute("UPDATE lists SET sort_asc = ?1 WHERE id = ?2", params![asc, id])?;
    }
    if let Some(show) = p.show_completed {
        tx.execute(
            "UPDATE lists SET show_completed = ?1 WHERE id = ?2",
            params![show, id],
        )?;
    }
    if let Some(group_id) = p.group_id {
        tx.execute(
            "UPDATE lists SET group_id = ?1 WHERE id = ?2 AND is_default = 0",
            params![group_id, id],
        )?;
    }
    tx.commit()?;
    get_list(c, id)
}

pub fn delete_list(c: &Connection, id: i64) -> AppResult<()> {
    let list = get_list(c, id)?;
    if list.is_default {
        return Err("Varsayılan \"Görevler\" listesi silinemez.".into());
    }
    c.execute("DELETE FROM lists WHERE id = ?1", [id])?;
    Ok(())
}

pub fn duplicate_list(c: &Connection, id: i64) -> AppResult<ListInfo> {
    let src = get_list(c, id)?;
    let tx = c.unchecked_transaction()?;
    let name = unique_name(&tx, "lists", &format!("{} kopyası", src.name))?;
    let (group_id, pos) = if src.is_default {
        (None, next_sidebar_pos(&tx)?)
    } else {
        (src.group_id, src.position + 0.5)
    };
    let now = now_str();
    tx.execute(
        "INSERT INTO lists (name, theme, group_id, position, sort_by, sort_asc, show_completed, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![name, src.theme, group_id, pos, src.sort_by, src.sort_asc, src.show_completed, now],
    )?;
    let new_list = tx.last_insert_rowid();

    let task_ids: Vec<i64> = {
        let mut st = tx.prepare("SELECT id FROM tasks WHERE list_id = ?1 ORDER BY position")?;
        let rows = st.query_map([id], |r| r.get(0))?;
        rows.collect::<Result<Vec<_>, _>>()?
    };
    for old in task_ids {
        tx.execute(
            "INSERT INTO tasks (list_id, title, note, completed, completed_at, important, my_day,
                due_date, reminder_at, reminder_fired, repeat_rule, categories, position, created_at, updated_at)
             SELECT ?1, title, note, completed, completed_at, important, my_day, due_date,
                reminder_at, reminder_fired, repeat_rule, categories, position, ?2, ?2
             FROM tasks WHERE id = ?3",
            params![new_list, now, old],
        )?;
        let new_task = tx.last_insert_rowid();
        tx.execute(
            "INSERT INTO steps (task_id, title, completed, position)
             SELECT ?1, title, completed, position FROM steps WHERE task_id = ?2",
            params![new_task, old],
        )?;
        tx.execute(
            "INSERT INTO attachments (task_id, name, mime, size, data, created_at)
             SELECT ?1, name, mime, size, data, created_at FROM attachments WHERE task_id = ?2",
            params![new_task, old],
        )?;
    }
    tx.commit()?;
    get_list(c, new_list)
}

fn group_from_row(r: &Row) -> rusqlite::Result<GroupInfo> {
    Ok(GroupInfo {
        id: r.get(0)?,
        name: r.get(1)?,
        position: r.get(2)?,
        collapsed: r.get(3)?,
    })
}

pub fn get_groups(c: &Connection) -> AppResult<Vec<GroupInfo>> {
    let mut st =
        c.prepare("SELECT id, name, position, collapsed FROM groups ORDER BY position, id")?;
    let rows = st.query_map([], group_from_row)?;
    let groups = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(groups)
}

fn get_group(c: &Connection, id: i64) -> AppResult<GroupInfo> {
    c.query_row(
        "SELECT id, name, position, collapsed FROM groups WHERE id = ?1",
        [id],
        group_from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::from("Grup bulunamadı."))
}

pub fn create_group(c: &Connection, name: Option<&str>) -> AppResult<GroupInfo> {
    let name = match name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(n) => clean_title(n)?,
        None => unique_name(c, "groups", "Adsız grup")?,
    };
    let pos = next_sidebar_pos(c)?;
    c.execute(
        "INSERT INTO groups (name, position, created_at) VALUES (?1, ?2, ?3)",
        params![name, pos, now_str()],
    )?;
    get_group(c, c.last_insert_rowid())
}

pub fn update_group(
    c: &Connection,
    id: i64,
    name: Option<&str>,
    collapsed: Option<bool>,
) -> AppResult<GroupInfo> {
    if let Some(name) = name {
        let name = clean_title(name)?;
        c.execute("UPDATE groups SET name = ?1 WHERE id = ?2", params![name, id])?;
    }
    if let Some(collapsed) = collapsed {
        c.execute(
            "UPDATE groups SET collapsed = ?1 WHERE id = ?2",
            params![collapsed, id],
        )?;
    }
    get_group(c, id)
}

/// Grubu çözer: içindeki listeler korunur, gruptan çıkarılır.
pub fn delete_group(c: &Connection, id: i64) -> AppResult<()> {
    let tx = c.unchecked_transaction()?;
    tx.execute("UPDATE lists SET group_id = NULL WHERE group_id = ?1", [id])?;
    tx.execute("DELETE FROM groups WHERE id = ?1", [id])?;
    tx.commit()?;
    Ok(())
}

pub fn reorder_sidebar(c: &Connection, items: &[SidebarItem]) -> AppResult<()> {
    let tx = c.unchecked_transaction()?;
    for (i, item) in items.iter().enumerate() {
        let pos = i as f64 + 1.0;
        if item.kind == "group" {
            tx.execute(
                "UPDATE groups SET position = ?1 WHERE id = ?2",
                params![pos, item.id],
            )?;
        } else {
            tx.execute(
                "UPDATE lists SET position = ?1, group_id = ?2 WHERE id = ?3 AND is_default = 0",
                params![pos, item.group_id, item.id],
            )?;
        }
    }
    tx.commit()?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Görevler
// ---------------------------------------------------------------------------

const TASK_SELECT: &str = "SELECT t.id, t.list_id, l.name, l.theme, t.title, t.note, t.completed,
        t.completed_at, t.important, t.my_day, t.due_date, t.reminder_at, t.repeat_rule,
        t.categories, t.position, t.created_at, t.updated_at,
        (SELECT COUNT(*) FROM steps s WHERE s.task_id = t.id),
        (SELECT COUNT(*) FROM steps s WHERE s.task_id = t.id AND s.completed = 1),
        (SELECT COUNT(*) FROM attachments a WHERE a.task_id = t.id)
    FROM tasks t JOIN lists l ON l.id = t.list_id";

fn task_from_row(r: &Row, today: &str) -> rusqlite::Result<Task> {
    let my_day: Option<String> = r.get(9)?;
    let categories: String = r.get(13)?;
    Ok(Task {
        id: r.get(0)?,
        list_id: r.get(1)?,
        list_name: r.get(2)?,
        list_theme: r.get(3)?,
        title: r.get(4)?,
        note: r.get(5)?,
        completed: r.get(6)?,
        completed_at: r.get(7)?,
        important: r.get(8)?,
        in_my_day: my_day.as_deref() == Some(today),
        my_day,
        due_date: r.get(10)?,
        reminder_at: r.get(11)?,
        repeat_rule: r.get(12)?,
        categories: categories
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .collect(),
        position: r.get(14)?,
        created_at: r.get(15)?,
        updated_at: r.get(16)?,
        steps_total: r.get(17)?,
        steps_done: r.get(18)?,
        attachment_count: r.get(19)?,
    })
}

fn query_tasks<P: Params>(c: &Connection, filter: &str, p: P) -> AppResult<Vec<Task>> {
    let today = today_str();
    let mut st = c.prepare(&format!("{TASK_SELECT} {filter}"))?;
    let rows = st.query_map(p, |r| task_from_row(r, &today))?;
    let tasks = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(tasks)
}

pub fn get_task(c: &Connection, id: i64) -> AppResult<Task> {
    query_tasks(c, "WHERE t.id = ?1", [id])?
        .into_iter()
        .next()
        .ok_or_else(|| AppError::from("Görev bulunamadı."))
}

pub fn get_task_detail(c: &Connection, id: i64) -> AppResult<TaskDetail> {
    Ok(TaskDetail {
        task: get_task(c, id)?,
        steps: get_steps(c, id)?,
        attachments: get_attachments(c, id)?,
    })
}

pub fn get_tasks(
    c: &Connection,
    view: &str,
    list_id: Option<i64>,
    query: Option<&str>,
) -> AppResult<Vec<Task>> {
    let today = today_str();
    match view {
        "myday" => {
            let due_today = flag(c, "myday_due_today", false)?;
            query_tasks(
                c,
                "WHERE t.my_day = ?1 OR (?2 AND t.completed = 0 AND t.due_date = ?1)
                 ORDER BY t.position",
                params![today, due_today],
            )
        }
        "important" => query_tasks(c, "WHERE t.important = 1 ORDER BY t.position", []),
        "planned" => query_tasks(
            c,
            "WHERE t.completed = 0 AND (t.due_date IS NOT NULL OR t.reminder_at IS NOT NULL)
             ORDER BY COALESCE(t.due_date, substr(t.reminder_at, 1, 10)), t.position",
            [],
        ),
        "all" => query_tasks(c, "ORDER BY l.position, t.position", []),
        "completed" => query_tasks(
            c,
            "WHERE t.completed = 1 ORDER BY t.completed_at DESC",
            [],
        ),
        "list" => {
            let id = list_id.ok_or_else(|| AppError::from("Liste belirtilmedi."))?;
            query_tasks(c, "WHERE t.list_id = ?1 ORDER BY t.position", [id])
        }
        "search" => search(c, query.unwrap_or("")),
        _ => Err("Bilinmeyen görünüm.".into()),
    }
}

fn search(c: &Connection, q: &str) -> AppResult<Vec<Task>> {
    let needle = fold(q.trim());
    if needle.is_empty() {
        return Ok(Vec::new());
    }
    let tasks = query_tasks(c, "ORDER BY t.completed, l.position, t.position", [])?;

    let mut step_text: HashMap<i64, String> = HashMap::new();
    {
        let mut st = c.prepare("SELECT task_id, title FROM steps")?;
        let rows = st.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for row in rows {
            let (id, title) = row?;
            let entry = step_text.entry(id).or_default();
            entry.push(' ');
            entry.push_str(&fold(&title));
        }
    }

    Ok(tasks
        .into_iter()
        .filter(|t| {
            fold(&t.title).contains(&needle)
                || fold(&t.note).contains(&needle)
                || step_text.get(&t.id).is_some_and(|s| s.contains(&needle))
        })
        .collect())
}

/// Konumlar tüm görevler arasında ortaktır; böylece yeni görev hem kendi
/// listesinde hem de Günüm / Önemli gibi listeler arası görünümlerde en üstte
/// (ya da ayara göre en altta) yer alır.
fn new_task_position(c: &Connection) -> AppResult<f64> {
    let sql = if flag(c, "add_to_top", true)? {
        "SELECT COALESCE(MIN(position), 0) - 1 FROM tasks"
    } else {
        "SELECT COALESCE(MAX(position), 0) + 1 FROM tasks"
    };
    Ok(c.query_row(sql, [], |r| r.get(0))?)
}

pub fn create_task(c: &Connection, n: &NewTask) -> AppResult<Task> {
    let title = clean_title(&n.title)?;
    let list_id = match n.list_id {
        Some(id) => id,
        None => default_list_id(c)?,
    };
    let due = norm_date(n.due_date.as_deref())?;
    let reminder = norm_dt(n.reminder_at.as_deref())?;
    let rule = norm_rule(n.repeat_rule.as_deref())?;
    // Microsoft To Do gibi: yineleme varsa ve son tarih yoksa bugün olur.
    let due = if rule.is_some() && due.is_none() {
        Some(today_str())
    } else {
        due
    };
    let pos = new_task_position(c)?;
    let now = now_str();
    c.execute(
        "INSERT INTO tasks (list_id, title, important, my_day, due_date, reminder_at,
            repeat_rule, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
        params![
            list_id,
            title,
            n.important,
            n.my_day.then(today_str),
            due,
            reminder,
            rule,
            pos,
            now
        ],
    )?;
    get_task(c, c.last_insert_rowid())
}

pub fn update_task(c: &Connection, id: i64, p: &TaskPatch) -> AppResult<UpdateResult> {
    let tx = c.unchecked_transaction()?;
    let current = get_task(&tx, id)?;

    if let Some(title) = &p.title {
        let title = clean_title(title)?;
        tx.execute("UPDATE tasks SET title = ?1 WHERE id = ?2", params![title, id])?;
    }
    if let Some(note) = &p.note {
        let note: String = note.chars().take(20_000).collect();
        tx.execute("UPDATE tasks SET note = ?1 WHERE id = ?2", params![note, id])?;
    }
    if let Some(important) = p.important {
        tx.execute(
            "UPDATE tasks SET important = ?1 WHERE id = ?2",
            params![important, id],
        )?;
    }
    if let Some(my_day) = p.my_day {
        tx.execute(
            "UPDATE tasks SET my_day = ?1 WHERE id = ?2",
            params![my_day.then(today_str), id],
        )?;
    }
    if let Some(due) = &p.due_date {
        let due = norm_date(due.as_deref())?;
        tx.execute("UPDATE tasks SET due_date = ?1 WHERE id = ?2", params![due, id])?;
    }
    if let Some(reminder) = &p.reminder_at {
        let reminder = norm_dt(reminder.as_deref())?;
        tx.execute(
            "UPDATE tasks SET reminder_at = ?1, reminder_fired = 0 WHERE id = ?2",
            params![reminder, id],
        )?;
    }
    if let Some(rule) = &p.repeat_rule {
        let rule = norm_rule(rule.as_deref())?;
        tx.execute(
            "UPDATE tasks SET repeat_rule = ?1 WHERE id = ?2",
            params![rule, id],
        )?;
        if rule.is_some() {
            tx.execute(
                "UPDATE tasks SET due_date = COALESCE(due_date, ?1) WHERE id = ?2",
                params![today_str(), id],
            )?;
        }
    }
    if let Some(categories) = &p.categories {
        let joined = categories
            .iter()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty() && !s.contains(','))
            .collect::<Vec<_>>()
            .join(",");
        tx.execute(
            "UPDATE tasks SET categories = ?1 WHERE id = ?2",
            params![joined, id],
        )?;
    }
    if let Some(list_id) = p.list_id {
        if list_id != current.list_id {
            let pos = new_task_position(&tx)?;
            tx.execute(
                "UPDATE tasks SET list_id = ?1, position = ?2 WHERE id = ?3",
                params![list_id, pos, id],
            )?;
        }
    }

    let mut spawned = None;
    if let Some(done) = p.completed {
        if done && !current.completed {
            tx.execute(
                "UPDATE tasks SET completed = 1, completed_at = ?1 WHERE id = ?2",
                params![now_str(), id],
            )?;
            let updated = get_task(&tx, id)?;
            if let Some(rule) = updated.repeat_rule.clone() {
                spawned = Some(spawn_next(&tx, &updated, &rule)?);
            }
        } else if !done && current.completed {
            tx.execute(
                "UPDATE tasks SET completed = 0, completed_at = NULL WHERE id = ?1",
                [id],
            )?;
        }
    }

    tx.execute(
        "UPDATE tasks SET updated_at = ?1 WHERE id = ?2",
        params![now_str(), id],
    )?;
    let task = get_task(&tx, id)?;
    tx.commit()?;
    Ok(UpdateResult { task, spawned })
}

/// Yinelenen görev tamamlandığında bir sonraki örneğini oluşturur.
fn spawn_next(c: &Connection, t: &Task, rule: &str) -> AppResult<Task> {
    let base = t.due_date.as_deref().and_then(parse_date).unwrap_or_else(today);
    let next = recurrence::next_date(rule, base).unwrap_or(base + chrono::Duration::days(1));
    let reminder = t
        .reminder_at
        .as_deref()
        .and_then(parse_dt)
        .map(|r| dt_str(r + (next - base)));
    let now = now_str();
    c.execute(
        "INSERT INTO tasks (list_id, title, note, important, due_date, reminder_at, repeat_rule,
            categories, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
        params![
            t.list_id,
            t.title,
            t.note,
            t.important,
            date_str(next),
            reminder,
            rule,
            t.categories.join(","),
            t.position,
            now
        ],
    )?;
    let new_id = c.last_insert_rowid();
    c.execute(
        "INSERT INTO steps (task_id, title, completed, position)
         SELECT ?1, title, 0, position FROM steps WHERE task_id = ?2",
        params![new_id, t.id],
    )?;
    get_task(c, new_id)
}

pub fn delete_task(c: &Connection, id: i64) -> AppResult<()> {
    c.execute("DELETE FROM tasks WHERE id = ?1", [id])?;
    Ok(())
}

/// Görünümdeki görevlerin mevcut konum değerlerini sıralayıp yeni sıraya
/// dağıtır. Böylece yalnızca bu görevlerin kendi aralarındaki sırası değişir;
/// diğer liste ve görünümlerdeki yerleri korunur.
pub fn reorder_tasks(c: &Connection, ids: &[i64]) -> AppResult<()> {
    let tx = c.unchecked_transaction()?;
    let mut slots = Vec::with_capacity(ids.len());
    for id in ids {
        let p: f64 = tx.query_row("SELECT position FROM tasks WHERE id = ?1", [id], |r| r.get(0))?;
        slots.push(p);
    }
    slots.sort_by(|a, b| a.total_cmp(b));
    // Aynı değere sahip konumlar sırayı belirsiz bırakmasın.
    for i in 1..slots.len() {
        if slots[i] <= slots[i - 1] {
            slots[i] = slots[i - 1] + 1e-6;
        }
    }
    for (id, p) in ids.iter().zip(slots) {
        tx.execute("UPDATE tasks SET position = ?1 WHERE id = ?2", params![p, id])?;
    }
    tx.commit()?;
    Ok(())
}

fn touch(c: &Connection, task_id: i64) -> AppResult<()> {
    c.execute(
        "UPDATE tasks SET updated_at = ?1 WHERE id = ?2",
        params![now_str(), task_id],
    )?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Adımlar
// ---------------------------------------------------------------------------

fn step_from_row(r: &Row) -> rusqlite::Result<Step> {
    Ok(Step {
        id: r.get(0)?,
        task_id: r.get(1)?,
        title: r.get(2)?,
        completed: r.get(3)?,
        position: r.get(4)?,
    })
}

pub fn get_steps(c: &Connection, task_id: i64) -> AppResult<Vec<Step>> {
    let mut st = c.prepare(
        "SELECT id, task_id, title, completed, position FROM steps
         WHERE task_id = ?1 ORDER BY position, id",
    )?;
    let rows = st.query_map([task_id], step_from_row)?;
    let steps = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(steps)
}

fn get_step(c: &Connection, id: i64) -> AppResult<Step> {
    c.query_row(
        "SELECT id, task_id, title, completed, position FROM steps WHERE id = ?1",
        [id],
        step_from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::from("Adım bulunamadı."))
}

pub fn add_step(c: &Connection, task_id: i64, title: &str) -> AppResult<Step> {
    let title = clean_title(title)?;
    let pos: f64 = c.query_row(
        "SELECT COALESCE(MAX(position), 0) + 1 FROM steps WHERE task_id = ?1",
        [task_id],
        |r| r.get(0),
    )?;
    c.execute(
        "INSERT INTO steps (task_id, title, position) VALUES (?1, ?2, ?3)",
        params![task_id, title, pos],
    )?;
    let id = c.last_insert_rowid();
    touch(c, task_id)?;
    get_step(c, id)
}

pub fn update_step(
    c: &Connection,
    id: i64,
    title: Option<&str>,
    completed: Option<bool>,
) -> AppResult<Step> {
    if let Some(title) = title {
        let title = clean_title(title)?;
        c.execute("UPDATE steps SET title = ?1 WHERE id = ?2", params![title, id])?;
    }
    if let Some(completed) = completed {
        c.execute(
            "UPDATE steps SET completed = ?1 WHERE id = ?2",
            params![completed, id],
        )?;
    }
    let step = get_step(c, id)?;
    touch(c, step.task_id)?;
    Ok(step)
}

pub fn delete_step(c: &Connection, id: i64) -> AppResult<()> {
    if let Ok(step) = get_step(c, id) {
        c.execute("DELETE FROM steps WHERE id = ?1", [id])?;
        touch(c, step.task_id)?;
    }
    Ok(())
}

/// Adımı aynı listede ayrı bir göreve dönüştürür.
pub fn promote_step(c: &Connection, id: i64) -> AppResult<Task> {
    let step = get_step(c, id)?;
    let parent = get_task(c, step.task_id)?;
    let tx = c.unchecked_transaction()?;
    let task = create_task(
        &tx,
        &NewTask {
            list_id: Some(parent.list_id),
            title: step.title.clone(),
            ..Default::default()
        },
    )?;
    if step.completed {
        tx.execute(
            "UPDATE tasks SET completed = 1, completed_at = ?1 WHERE id = ?2",
            params![now_str(), task.id],
        )?;
    }
    tx.execute("DELETE FROM steps WHERE id = ?1", [id])?;
    tx.commit()?;
    get_task(c, task.id)
}

pub fn reorder_steps(c: &Connection, ids: &[i64]) -> AppResult<()> {
    let tx = c.unchecked_transaction()?;
    for (i, id) in ids.iter().enumerate() {
        tx.execute(
            "UPDATE steps SET position = ?1 WHERE id = ?2",
            params![i as f64, id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Dosya ekleri (veritabanında BLOB olarak saklanır)
// ---------------------------------------------------------------------------

fn attachment_from_row(r: &Row) -> rusqlite::Result<Attachment> {
    Ok(Attachment {
        id: r.get(0)?,
        task_id: r.get(1)?,
        name: r.get(2)?,
        mime: r.get(3)?,
        size: r.get(4)?,
        created_at: r.get(5)?,
    })
}

pub fn get_attachments(c: &Connection, task_id: i64) -> AppResult<Vec<Attachment>> {
    let mut st = c.prepare(
        "SELECT id, task_id, name, mime, size, created_at FROM attachments
         WHERE task_id = ?1 ORDER BY id",
    )?;
    let rows = st.query_map([task_id], attachment_from_row)?;
    let items = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(items)
}

pub fn add_attachment(
    c: &Connection,
    task_id: i64,
    name: &str,
    mime: &str,
    data: &[u8],
) -> AppResult<Attachment> {
    if data.len() > MAX_ATTACHMENT {
        return Err("Dosya boyutu 25 MB'ı aşamaz.".into());
    }
    let name = clean_title(name)?;
    c.execute(
        "INSERT INTO attachments (task_id, name, mime, size, data, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![task_id, name, mime, data.len() as i64, data, now_str()],
    )?;
    let id = c.last_insert_rowid();
    touch(c, task_id)?;
    c.query_row(
        "SELECT id, task_id, name, mime, size, created_at FROM attachments WHERE id = ?1",
        [id],
        attachment_from_row,
    )
    .map_err(Into::into)
}

/// Eki açılabilmesi için geçici bir klasöre yazar ve yolunu döndürür.
pub fn export_attachment(c: &Connection, id: i64, dir: &Path) -> AppResult<PathBuf> {
    let (name, data): (String, Vec<u8>) = c
        .query_row(
            "SELECT name, data FROM attachments WHERE id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::from("Dosya bulunamadı."))?;
    let safe: String = name
        .chars()
        .map(|ch| match ch {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let folder = dir.join(id.to_string());
    std::fs::create_dir_all(&folder)?;
    let path = folder.join(safe);
    std::fs::write(&path, data)?;
    Ok(path)
}

pub fn delete_attachment(c: &Connection, id: i64) -> AppResult<()> {
    c.execute("DELETE FROM attachments WHERE id = ?1", [id])?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Sayaçlar, anlık görüntü, anımsatıcılar
// ---------------------------------------------------------------------------

pub fn counts(c: &Connection) -> AppResult<Counts> {
    let today = today_str();
    let due_today = flag(c, "myday_due_today", false)?;
    let count = |sql: &str| -> AppResult<i64> { Ok(c.query_row(sql, [], |r| r.get(0))?) };
    Ok(Counts {
        my_day: c.query_row(
            "SELECT COUNT(*) FROM tasks WHERE completed = 0
             AND (my_day = ?1 OR (?2 AND due_date = ?1))",
            params![today, due_today],
            |r| r.get(0),
        )?,
        important: count("SELECT COUNT(*) FROM tasks WHERE completed = 0 AND important = 1")?,
        planned: count(
            "SELECT COUNT(*) FROM tasks WHERE completed = 0
             AND (due_date IS NOT NULL OR reminder_at IS NOT NULL)",
        )?,
        all: count("SELECT COUNT(*) FROM tasks WHERE completed = 0")?,
        completed: count("SELECT COUNT(*) FROM tasks WHERE completed = 1")?,
    })
}

pub fn snapshot(c: &Connection, data_dir: &Path) -> AppResult<Snapshot> {
    let settings = all_settings(c)?;
    let user_name = settings
        .get("user_name")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| std::env::var("USERNAME").ok())
        .unwrap_or_else(|| "Kullanıcı".to_string());
    Ok(Snapshot {
        today: today_str(),
        lists: get_lists(c)?,
        groups: get_groups(c)?,
        counts: counts(c)?,
        settings,
        user_name,
        data_dir: data_dir.display().to_string(),
    })
}

/// Zamanı gelmiş ve henüz bildirilmemiş anımsatıcıları döndürür ve bildirildi olarak işaretler.
pub fn take_due_reminders(c: &Connection, now: &str) -> AppResult<Vec<Task>> {
    let due = query_tasks(
        c,
        "WHERE t.completed = 0 AND t.reminder_fired = 0 AND t.reminder_at IS NOT NULL
           AND t.reminder_at <= ?1
         ORDER BY t.reminder_at",
        [now],
    )?;
    for t in &due {
        c.execute("UPDATE tasks SET reminder_fired = 1 WHERE id = ?1", [t.id])?;
    }
    Ok(due)
}

// ---------------------------------------------------------------------------
// Testler
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        init(&c).unwrap();
        c
    }

    fn new(title: &str) -> NewTask {
        NewTask {
            title: title.into(),
            ..Default::default()
        }
    }

    #[test]
    fn seeds_default_list() {
        let c = mem();
        let lists = get_lists(&c).unwrap();
        assert_eq!(lists.len(), 1);
        assert!(lists[0].is_default);
        assert_eq!(lists[0].name, "Görevler");
        // İkinci init şemayı yeniden kurmaz.
        init(&c).unwrap();
        assert_eq!(get_lists(&c).unwrap().len(), 1);
    }

    #[test]
    fn upgrades_v1_database() {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(SCHEMA_V1).unwrap();
        c.execute_batch("PRAGMA user_version = 1;").unwrap();
        init(&c).unwrap();
        let v: i64 = c.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, SCHEMA_VERSION);
        let n: i64 = c.query_row("SELECT COUNT(*) FROM vault_entries", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
    }

    #[test]
    fn smart_views_and_counts() {
        let c = mem();
        let a = create_task(&c, &NewTask { my_day: true, ..new("Süt al") }).unwrap();
        let b = create_task(&c, &NewTask { important: true, ..new("Rapor") }).unwrap();
        create_task(&c, &NewTask { due_date: Some("2030-01-05".into()), ..new("Vergi") }).unwrap();
        assert!(a.in_my_day);
        assert_eq!(a.list_name, "Görevler");

        assert_eq!(get_tasks(&c, "myday", None, None).unwrap().len(), 1);
        assert_eq!(get_tasks(&c, "important", None, None).unwrap()[0].id, b.id);
        assert_eq!(get_tasks(&c, "planned", None, None).unwrap().len(), 1);

        let n = counts(&c).unwrap();
        assert_eq!((n.my_day, n.important, n.planned, n.all, n.completed), (1, 1, 1, 3, 0));

        update_task(&c, a.id, &TaskPatch { completed: Some(true), ..Default::default() }).unwrap();
        let n = counts(&c).unwrap();
        assert_eq!((n.my_day, n.all, n.completed), (0, 2, 1));
        // Tamamlanan görev Günüm'de "Tamamlanan" bölümünde kalır.
        assert_eq!(get_tasks(&c, "myday", None, None).unwrap().len(), 1);
    }

    #[test]
    fn new_tasks_go_to_top_by_default() {
        let c = mem();
        let first = create_task(&c, &new("Bir")).unwrap();
        let second = create_task(&c, &new("İki")).unwrap();
        assert!(second.position < first.position);
        set_setting(&c, "add_to_top", "0").unwrap();
        let third = create_task(&c, &new("Üç")).unwrap();
        assert!(third.position > first.position);
    }

    #[test]
    fn new_task_tops_cross_list_views_and_reorder_keeps_others() {
        let c = mem();
        let other = create_list(&c, Some("Ev")).unwrap();
        let ids = |v: Vec<Task>| v.into_iter().map(|t| t.id).collect::<Vec<_>>();
        let a = create_task(&c, &NewTask { my_day: true, ..new("A") }).unwrap();
        let b = create_task(&c, &NewTask { my_day: true, ..new("B") }).unwrap();
        // Başka listedeki yeni görev Günüm'de de en üstte görünmeli.
        let x = create_task(&c, &NewTask { my_day: true, list_id: Some(other.id), ..new("X") })
            .unwrap();
        assert_eq!(ids(get_tasks(&c, "myday", None, None).unwrap()), vec![x.id, b.id, a.id]);

        // Görevler listesinde A ile B'nin yeri değişince X Günüm'de en üstte kalır.
        let def = get_lists(&c).unwrap().into_iter().find(|l| l.is_default).unwrap();
        reorder_tasks(&c, &[a.id, b.id]).unwrap();
        assert_eq!(ids(get_tasks(&c, "list", Some(def.id), None).unwrap()), vec![a.id, b.id]);
        assert_eq!(ids(get_tasks(&c, "myday", None, None).unwrap()), vec![x.id, a.id, b.id]);
    }

    #[test]
    fn completing_repeating_task_spawns_next() {
        let c = mem();
        let t = create_task(
            &c,
            &NewTask {
                due_date: Some("2026-12-18".into()),
                reminder_at: Some("2026-12-18T09:30".into()),
                repeat_rule: Some("1|week|1,2,3,4,5".into()),
                ..new("Günlük toplantı")
            },
        )
        .unwrap();
        add_step(&c, t.id, "Notları hazırla").unwrap();
        let s = get_steps(&c, t.id).unwrap();
        update_step(&c, s[0].id, None, Some(true)).unwrap();

        let res = update_task(&c, t.id, &TaskPatch { completed: Some(true), ..Default::default() })
            .unwrap();
        assert!(res.task.completed);
        let next = res.spawned.expect("yeni görev oluşmalı");
        assert_eq!(next.due_date.as_deref(), Some("2026-12-21"));
        assert_eq!(next.reminder_at.as_deref(), Some("2026-12-21T09:30"));
        assert_eq!(next.repeat_rule.as_deref(), Some("1|week|1,2,3,4,5"));
        assert!(!next.completed);
        let steps = get_steps(&c, next.id).unwrap();
        assert_eq!(steps.len(), 1);
        assert!(!steps[0].completed);
    }

    #[test]
    fn repeat_without_due_sets_today() {
        let c = mem();
        let t = create_task(&c, &NewTask { repeat_rule: Some("1|day|".into()), ..new("Su iç") })
            .unwrap();
        assert_eq!(t.due_date, Some(today_str()));
        assert!(create_task(&c, &NewTask { repeat_rule: Some("bozuk".into()), ..new("x") }).is_err());
    }

    #[test]
    fn patch_can_clear_fields() {
        let c = mem();
        let t = create_task(&c, &NewTask { due_date: Some("2027-03-01".into()), ..new("A") }).unwrap();
        let patch: TaskPatch = serde_json::from_str(r#"{"due_date": null}"#).unwrap();
        let r = update_task(&c, t.id, &patch).unwrap();
        assert_eq!(r.task.due_date, None);
        // Alan gönderilmezse dokunulmaz.
        let patch: TaskPatch = serde_json::from_str(r#"{"title": "B"}"#).unwrap();
        let t2 = create_task(&c, &NewTask { due_date: Some("2027-03-01".into()), ..new("C") }).unwrap();
        let r = update_task(&c, t2.id, &patch).unwrap();
        assert_eq!(r.task.title, "B");
        assert_eq!(r.task.due_date.as_deref(), Some("2027-03-01"));
    }

    #[test]
    fn turkish_search() {
        let c = mem();
        let t = create_task(&c, &new("İSTANBUL ışık faturası")).unwrap();
        add_step(&c, t.id, "Şubat dekontu").unwrap();
        create_task(&c, &new("Başka bir şey")).unwrap();
        assert_eq!(get_tasks(&c, "search", None, Some("istanbul")).unwrap().len(), 1);
        assert_eq!(get_tasks(&c, "search", None, Some("IŞIK")).unwrap().len(), 1);
        assert_eq!(get_tasks(&c, "search", None, Some("şubat")).unwrap().len(), 1);
        assert_eq!(get_tasks(&c, "search", None, Some("yok")).unwrap().len(), 0);
    }

    #[test]
    fn lists_groups_and_sidebar() {
        let c = mem();
        let a = create_list(&c, None).unwrap();
        let b = create_list(&c, None).unwrap();
        assert_eq!(a.name, "Adsız liste");
        assert_eq!(b.name, "Adsız liste (1)");
        let g = create_group(&c, Some("İş")).unwrap();
        reorder_sidebar(
            &c,
            &[
                SidebarItem { kind: "group".into(), id: g.id, group_id: None },
                SidebarItem { kind: "list".into(), id: b.id, group_id: Some(g.id) },
                SidebarItem { kind: "list".into(), id: a.id, group_id: None },
            ],
        )
        .unwrap();
        assert_eq!(get_list(&c, b.id).unwrap().group_id, Some(g.id));
        delete_group(&c, g.id).unwrap();
        assert_eq!(get_list(&c, b.id).unwrap().group_id, None);

        let def = get_lists(&c).unwrap().into_iter().find(|l| l.is_default).unwrap();
        assert!(delete_list(&c, def.id).is_err());
        update_list(&c, def.id, &ListPatch { name: Some("Değişmez".into()), ..Default::default() })
            .unwrap();
        assert_eq!(get_list(&c, def.id).unwrap().name, "Görevler");
    }

    #[test]
    fn duplicate_and_delete_list() {
        let c = mem();
        let l = create_list(&c, Some("Market")).unwrap();
        let t = create_task(&c, &NewTask { list_id: Some(l.id), ..new("Ekmek") }).unwrap();
        add_step(&c, t.id, "Tam buğday").unwrap();
        add_attachment(&c, t.id, "liste.txt", "text/plain", b"merhaba").unwrap();

        let copy = duplicate_list(&c, l.id).unwrap();
        assert_eq!(copy.name, "Market kopyası");
        assert_eq!(copy.count, 1);
        let copied = get_tasks(&c, "list", Some(copy.id), None).unwrap();
        assert_eq!(copied[0].steps_total, 1);
        assert_eq!(copied[0].attachment_count, 1);

        delete_list(&c, l.id).unwrap();
        assert!(get_task(&c, t.id).is_err());
        let n: i64 = c.query_row("SELECT COUNT(*) FROM steps", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 1, "silinen listenin adımları da silinmeli");
    }

    #[test]
    fn steps_and_promote() {
        let c = mem();
        let t = create_task(&c, &new("Taşınma")).unwrap();
        let s1 = add_step(&c, t.id, "Kutu al").unwrap();
        let s2 = add_step(&c, t.id, "Nakliyeci ara").unwrap();
        reorder_steps(&c, &[s2.id, s1.id]).unwrap();
        assert_eq!(get_steps(&c, t.id).unwrap()[0].id, s2.id);
        let promoted = promote_step(&c, s2.id).unwrap();
        assert_eq!(promoted.title, "Nakliyeci ara");
        assert_eq!(promoted.list_id, t.list_id);
        assert_eq!(get_steps(&c, t.id).unwrap().len(), 1);
    }

    #[test]
    fn attachments_roundtrip() {
        let c = mem();
        let t = create_task(&c, &new("Belge")).unwrap();
        let a = add_attachment(&c, t.id, "fatura:2026?.pdf", "application/pdf", &[1, 2, 3]).unwrap();
        assert_eq!(a.size, 3);
        let dir = std::env::temp_dir().join("yapilacaklar-test");
        let path = export_attachment(&c, a.id, &dir).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), vec![1, 2, 3]);
        assert!(path.file_name().unwrap().to_string_lossy().contains("fatura_2026_.pdf"));
        let big = vec![0u8; MAX_ATTACHMENT + 1];
        assert!(add_attachment(&c, t.id, "büyük.bin", "", &big).is_err());
    }

    #[test]
    fn reminders_fire_once() {
        let c = mem();
        create_task(&c, &NewTask { reminder_at: Some("2026-12-19T09:00".into()), ..new("Ara") })
            .unwrap();
        create_task(&c, &NewTask { reminder_at: Some("2026-12-19T18:00".into()), ..new("Sonra") })
            .unwrap();
        assert_eq!(take_due_reminders(&c, "2026-12-19T09:00").unwrap().len(), 1);
        assert_eq!(take_due_reminders(&c, "2026-12-19T09:05").unwrap().len(), 0);
        assert_eq!(take_due_reminders(&c, "2026-12-19T18:00").unwrap().len(), 1);
    }
}
