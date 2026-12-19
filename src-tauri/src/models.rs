//! Arayüz ile Rust arasında taşınan veri yapıları.

use std::collections::HashMap;

use serde::{Deserialize, Deserializer, Serialize};

#[derive(Serialize, Clone, Debug)]
pub struct Task {
    pub id: i64,
    pub list_id: i64,
    pub list_name: String,
    pub list_theme: String,
    pub title: String,
    pub note: String,
    pub completed: bool,
    pub completed_at: Option<String>,
    pub important: bool,
    /// Görev bugünün "Günüm" listesinde mi?
    pub in_my_day: bool,
    /// Göreve "Günüm" eklendiği gün (YYYY-AA-GG).
    pub my_day: Option<String>,
    pub due_date: Option<String>,
    pub reminder_at: Option<String>,
    pub repeat_rule: Option<String>,
    pub categories: Vec<String>,
    pub position: f64,
    pub created_at: String,
    pub updated_at: String,
    pub steps_total: i64,
    pub steps_done: i64,
    pub attachment_count: i64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Step {
    pub id: i64,
    pub task_id: i64,
    pub title: String,
    pub completed: bool,
    pub position: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Attachment {
    pub id: i64,
    pub task_id: i64,
    pub name: String,
    pub mime: String,
    pub size: i64,
    pub created_at: String,
}

#[derive(Serialize, Debug)]
pub struct TaskDetail {
    #[serde(flatten)]
    pub task: Task,
    pub steps: Vec<Step>,
    pub attachments: Vec<Attachment>,
}

#[derive(Serialize, Clone, Debug)]
pub struct ListInfo {
    pub id: i64,
    pub name: String,
    pub theme: String,
    pub group_id: Option<i64>,
    pub position: f64,
    pub sort_by: String,
    pub sort_asc: bool,
    pub show_completed: bool,
    pub is_default: bool,
    /// Tamamlanmamış görev sayısı.
    pub count: i64,
}

#[derive(Serialize, Clone, Debug)]
pub struct GroupInfo {
    pub id: i64,
    pub name: String,
    pub position: f64,
    pub collapsed: bool,
}

#[derive(Serialize, Debug, Default)]
pub struct Counts {
    pub my_day: i64,
    pub important: i64,
    pub planned: i64,
    pub all: i64,
    pub completed: i64,
}

#[derive(Serialize, Debug)]
pub struct Snapshot {
    pub today: String,
    pub lists: Vec<ListInfo>,
    pub groups: Vec<GroupInfo>,
    pub counts: Counts,
    pub settings: HashMap<String, String>,
    pub user_name: String,
    pub data_dir: String,
}

#[derive(Serialize, Debug)]
pub struct UpdateResult {
    pub task: Task,
    /// Yinelenen bir görev tamamlandığında oluşturulan bir sonraki görev.
    pub spawned: Option<Task>,
}

#[derive(Deserialize, Default, Debug)]
pub struct NewTask {
    pub list_id: Option<i64>,
    pub title: String,
    #[serde(default)]
    pub important: bool,
    #[serde(default)]
    pub my_day: bool,
    pub due_date: Option<String>,
    pub reminder_at: Option<String>,
    pub repeat_rule: Option<String>,
}

/// Kısmi güncelleme. `Option<Option<T>>` alanlarında:
/// alan yok → dokunma, `null` → temizle, değer → ayarla.
#[derive(Deserialize, Default, Debug)]
pub struct TaskPatch {
    pub title: Option<String>,
    pub note: Option<String>,
    pub completed: Option<bool>,
    pub important: Option<bool>,
    pub my_day: Option<bool>,
    #[serde(default, deserialize_with = "double_option")]
    pub due_date: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    pub reminder_at: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    pub repeat_rule: Option<Option<String>>,
    pub categories: Option<Vec<String>>,
    pub list_id: Option<i64>,
}

#[derive(Deserialize, Default, Debug)]
pub struct ListPatch {
    pub name: Option<String>,
    pub theme: Option<String>,
    pub sort_by: Option<String>,
    pub sort_asc: Option<bool>,
    pub show_completed: Option<bool>,
    #[serde(default, deserialize_with = "double_option")]
    pub group_id: Option<Option<i64>>,
}

#[derive(Deserialize, Debug)]
pub struct SidebarItem {
    pub kind: String,
    pub id: i64,
    pub group_id: Option<i64>,
}

/// Parola kasasındaki bir kaydın şifrelenen alanları. Arayüz güncellemede
/// her zaman tüm alanları gönderir; eksik alan boş metin sayılır.
#[derive(Serialize, Deserialize, Default, Clone, Debug)]
#[serde(default)]
pub struct VaultFields {
    pub title: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub note: String,
}

#[derive(Serialize, Debug)]
pub struct VaultEntry {
    pub id: i64,
    #[serde(flatten)]
    pub fields: VaultFields,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Serialize, Debug)]
pub struct VaultStatus {
    /// Ana parola belirlenip kasa oluşturuldu mu?
    pub initialized: bool,
    /// Kasa şu an açık mı (veri anahtarı bellekte mi)?
    pub unlocked: bool,
}

/// Bir yedek dosyasının özeti: kaydedilen ya da geri yüklenmek üzere seçilen yedek.
#[derive(Serialize, Debug)]
pub struct BackupInfo {
    pub path: String,
    pub file_name: String,
    /// Yedeğin alındığı zaman (`YYYY-MM-DDTHH:MM:SS`). Uygulamanın kendi
    /// yedeklerinde vardır; elle kopyalanmış bir veritabanında `None` olabilir.
    pub saved_at: Option<String>,
    pub lists: i64,
    pub tasks: i64,
    pub attachments: i64,
    /// Parola kasası oluşturulmuş mu?
    pub vault: bool,
    pub vault_entries: i64,
}

pub fn double_option<'de, T, D>(de: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Option::<T>::deserialize(de).map(Some)
}
