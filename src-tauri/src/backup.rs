//! Yedekleme ve geri yükleme. Tauri'den bağımsızdır; dosya iletişim kutuları
//! `commands.rs`'dedir.
//!
//! - Yedek, veritabanının `VACUUM INTO` ile alınmış tek dosyalık bir kopyasıdır:
//!   listeler, görevler, adımlar, ekler, ayarlar ve parola kasası (şifreli
//!   hâliyle) birlikte taşınır. SQLite dosya biçimi işletim sisteminden
//!   bağımsız olduğundan yedek Windows, macOS ve Linux arasında taşınabilir.
//! - Kasadaki kayıtlar yedekte de şifrelidir; açmak için yedeğin alındığı
//!   andaki ana parola gerekir. Görevler ve ekler ise şifresizdir.
//! - Geri yükleme iki adımdır: `prepare` seçilen dosyayı veri klasöründe bir
//!   çalışma kopyasına alır, doğrular ve gerekirse güncel şemaya yükseltir;
//!   asıl veritabanına dokunmaz. `restore` önce mevcut verinin bir kopyasını
//!   `yedekler/` klasörüne kaydeder, sonra çalışma kopyasını SQLite yedekleme
//!   API'siyle açık bağlantıya tek seferde aktarır.

use std::path::{Path, PathBuf};
use std::thread::sleep;
use std::time::Duration;

use chrono::Local;
use rusqlite::backup::{Backup, StepResult};
use rusqlite::Connection;

use crate::db::{self, AppError, AppResult};
use crate::models::BackupInfo;

/// Son yedeğin alındığı zaman. Ayarlarda ve yedeğin kendi içinde tutulur.
pub const LAST_BACKUP: &str = "last_backup";
/// Geri yüklemeden önce mevcut verinin kopyalarının tutulduğu klasör (veri klasöründe).
pub const SAFETY_DIR: &str = "yedekler";
/// Geri yüklenmek üzere hazırlanan yedeğin çalışma kopyası (veri klasöründe).
pub const WORK_FILE: &str = "geri-yukleme.tmp";

const NOT_BACKUP: &str = "Seçilen dosya bir Yapılacaklar yedeği değil.";

pub fn default_file_name() -> String {
    format!("Yapilacaklar-yedek-{}.db", Local::now().format("%Y-%m-%d"))
}

pub fn safety_file_name() -> String {
    format!("geri-yukleme-oncesi-{}.db", Local::now().format("%Y-%m-%d-%H%M%S"))
}

fn path_str(p: &Path) -> AppResult<&str> {
    p.to_str()
        .ok_or_else(|| AppError::from("Dosya yolunda desteklenmeyen karakterler var."))
}

/// Yolun sonuna ek koyar (ör. `-wal`, `.part`).
fn with_suffix(p: &Path, suffix: &str) -> PathBuf {
    let mut s = p.as_os_str().to_owned();
    s.push(suffix);
    PathBuf::from(s)
}

/// SQLite dosyasını ve varsa yan dosyalarını siler.
pub fn remove_db_files(p: &Path) {
    for suffix in ["", "-wal", "-shm", "-journal"] {
        let _ = std::fs::remove_file(with_suffix(p, suffix));
    }
}

fn count(c: &Connection, table: &str) -> AppResult<i64> {
    Ok(c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))?)
}

/// Güncel şemadaki bir veritabanının içeriğini özetler. `path` kullanıcıya
/// gösterilecek dosyadır.
fn summary(c: &Connection, path: &Path) -> AppResult<BackupInfo> {
    Ok(BackupInfo {
        path: path.display().to_string(),
        file_name: path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        saved_at: db::get_setting(c, LAST_BACKUP)?,
        lists: count(c, "lists")?,
        tasks: count(c, "tasks")?,
        attachments: count(c, "attachments")?,
        vault: count(c, "vault")? > 0,
        vault_entries: count(c, "vault_entries")?,
    })
}

/// Açık veritabanının tutarlı bir kopyasını `dest`'e yazar. Kopya önce yanına
/// geçici bir dosyaya yazılıp sonra yerine taşınır; böylece yarıda kalan bir
/// yedekleme var olan bir yedeği bozmaz.
pub fn export(c: &Connection, dest: &Path) -> AppResult<BackupInfo> {
    let part = with_suffix(dest, ".part");
    remove_db_files(&part);
    let result: AppResult<BackupInfo> = (|| {
        c.execute("VACUUM INTO ?1", [path_str(&part)?])?;
        let now = db::now_str();
        let info = {
            let out = Connection::open(&part)?;
            // Yedek, WAL yan dosyaları olmadan tek başına taşınabilsin.
            let _: String = out.query_row("PRAGMA journal_mode = DELETE", [], |r| r.get(0))?;
            db::set_setting(&out, LAST_BACKUP, &now)?;
            summary(&out, dest)?
        };
        std::fs::rename(&part, dest)?;
        db::set_setting(c, LAST_BACKUP, &now)?;
        Ok(info)
    })();
    if let Err(e) = &result {
        remove_db_files(&part);
        return Err(AppError(format!("Yedek kaydedilemedi. {e}")));
    }
    result
}

/// Dosyanın bu uygulamanın bir veritabanı ya da yedeği olduğunu ve bu sürümle
/// açılabildiğini denetler.
fn check(c: &Connection) -> AppResult<()> {
    // Veritabanı olmayan bir dosyada ilk sorgu hata verir.
    let header = c
        .query_row("PRAGMA application_id", [], |r| r.get::<_, i64>(0))
        .and_then(|id| Ok((id, c.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))?)));
    let (app_id, version) = header.map_err(|_| AppError::from(NOT_BACKUP))?;
    // 1.1.0'dan önceki veritabanlarında application_id 0'dır.
    if app_id != db::APP_ID && app_id != 0 {
        return Err(NOT_BACKUP.into());
    }
    if version > db::SCHEMA_VERSION {
        return Err(
            "Bu yedek uygulamanın daha yeni bir sürümüyle alınmış. Geri yüklemek için önce uygulamayı güncelleyin."
                .into(),
        );
    }
    let tables: i64 = c.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
           AND name IN ('lists', 'tasks', 'steps', 'attachments', 'settings')",
        [],
        |r| r.get(0),
    )?;
    if version < 1 || tables != 5 {
        return Err(NOT_BACKUP.into());
    }
    let ok: String = c.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
    if ok != "ok" {
        return Err("Yedek dosyası bozuk; geri yüklenemez.".into());
    }
    Ok(())
}

/// Seçilen yedeği `work` çalışma kopyasına alır, doğrular ve güncel şemaya
/// yükseltir. Başarısız olursa çalışma kopyası silinir.
pub fn prepare(src: &Path, work: &Path) -> AppResult<BackupInfo> {
    remove_db_files(work);
    let result: AppResult<BackupInfo> = (|| {
        std::fs::copy(src, work)?;
        let c = Connection::open(work)?;
        check(&c)?;
        db::init(&c)?;
        summary(&c, src)
    })();
    if result.is_err() {
        remove_db_files(work);
    }
    result
}

/// Mevcut verinin bir kopyasını `safety`'ye kaydeder, sonra `prepare` ile
/// hazırlanmış `work`'ü açık bağlantıya aktarır. Aktarım tek bir işlemdir:
/// başarısız olursa mevcut veri olduğu gibi kalır.
pub fn restore(live: &mut Connection, work: &Path, safety: &Path) -> AppResult<()> {
    let saved: AppResult<()> = (|| {
        if let Some(dir) = safety.parent() {
            std::fs::create_dir_all(dir)?;
        }
        remove_db_files(safety);
        live.execute("VACUUM INTO ?1", [path_str(safety)?])?;
        Ok(())
    })();
    if let Err(e) = saved {
        return Err(AppError(format!(
            "Mevcut verilerin kopyası alınamadığı için geri yükleme yapılmadı. {e}"
        )));
    }

    let src = Connection::open(work)?;
    {
        let b = Backup::new(&src, live)?;
        let mut waits = 0;
        loop {
            match b.step(-1)? {
                StepResult::Done => break,
                StepResult::More => {}
                _ if waits < 50 => {
                    waits += 1;
                    sleep(Duration::from_millis(100));
                }
                _ => return Err("Veritabanı meşgul olduğu için geri yükleme yapılamadı.".into()),
            }
        }
    }
    db::init(live)
}

// ---------------------------------------------------------------------------
// Testler
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{NewTask, VaultFields};
    use crate::vault;

    /// Teste özgü boş bir geçici klasör.
    fn tmp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("yapilacaklar-yedek-test-{name}"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn task(c: &Connection, title: &str) {
        db::create_task(
            c,
            &NewTask {
                title: title.into(),
                ..Default::default()
            },
        )
        .unwrap();
    }

    fn titles(c: &Connection) -> Vec<String> {
        db::get_tasks(c, "all", None, None)
            .unwrap()
            .into_iter()
            .map(|t| t.title)
            .collect()
    }

    #[test]
    fn export_prepare_and_restore() {
        let dir = tmp("gidis-donus");
        let old = db::open(&dir.join("eski.db")).unwrap();
        task(&old, "Süt al");
        let key = vault::setup(&old, "ana parola 1").unwrap();
        let fields = VaultFields {
            title: "E-posta".into(),
            password: "s3cr3t".into(),
            ..Default::default()
        };
        vault::create(&old, &key, &fields).unwrap();

        // İkinci yedek aynı dosyanın üzerine yazılabilir.
        let file = dir.join("yedek.db");
        export(&old, &file).unwrap();
        let info = export(&old, &file).unwrap();
        assert_eq!((info.lists, info.tasks, info.vault_entries), (1, 1, 1));
        assert!(info.vault);
        assert_eq!(info.saved_at, db::get_setting(&old, LAST_BACKUP).unwrap());
        assert!(!with_suffix(&file, ".part").exists());
        assert!(!with_suffix(&file, "-wal").exists());

        let mut new = db::open(&dir.join("yeni.db")).unwrap();
        task(&new, "Bu bilgisayardaki görev");
        let work = dir.join(WORK_FILE);
        let seen = prepare(&file, &work).unwrap();
        assert_eq!(seen.tasks, 1);
        assert_eq!(seen.file_name, "yedek.db");
        assert!(seen.saved_at.is_some());

        let safety = dir.join(SAFETY_DIR).join("onceki.db");
        restore(&mut new, &work, &safety).unwrap();
        assert_eq!(titles(&new), ["Süt al"]);
        // Kasa yedekle gelir ve aynı ana parolayla açılır.
        let key = vault::unlock(&new, "ana parola 1").unwrap();
        assert_eq!(vault::list(&new, &key).unwrap()[0].fields.password, "s3cr3t");
        // Geri yüklemeden önceki veri kopyada durur.
        let before = Connection::open(&safety).unwrap();
        assert_eq!(titles(&before), ["Bu bilgisayardaki görev"]);
        // Geri yüklenen veritabanında çalışmaya devam edilebilir.
        task(&new, "Yeni görev");
        assert_eq!(titles(&new).len(), 2);
    }

    #[test]
    fn upgrades_old_database_copy() {
        let dir = tmp("eski-surum");
        let file = dir.join("yapilacaklar.db");
        {
            let c = Connection::open(&file).unwrap();
            c.execute_batch(db::SCHEMA_V1).unwrap();
            c.execute_batch(
                "INSERT INTO lists (name, theme, position, is_default, created_at)
                   VALUES ('Görevler', 'blue', 0, 1, '2026-01-01T09:00:00');
                 INSERT INTO tasks (list_id, title, created_at, updated_at)
                   VALUES (1, 'Eski görev', '2026-01-01T09:00:00', '2026-01-01T09:00:00');
                 PRAGMA user_version = 1;",
            )
            .unwrap();
        }
        let work = dir.join(WORK_FILE);
        let info = prepare(&file, &work).unwrap();
        assert_eq!((info.tasks, info.saved_at, info.vault), (1, None, false));

        let mut live = db::open(&dir.join("canli.db")).unwrap();
        restore(&mut live, &work, &dir.join("onceki.db")).unwrap();
        assert_eq!(titles(&live), ["Eski görev"]);
        let v: i64 = live.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        let id: i64 = live.query_row("PRAGMA application_id", [], |r| r.get(0)).unwrap();
        assert_eq!((v, id), (db::SCHEMA_VERSION, db::APP_ID));
    }

    #[test]
    fn rejects_other_files() {
        let dir = tmp("gecersiz");
        let work = dir.join(WORK_FILE);
        let err = |p: &Path| prepare(p, &work).unwrap_err().0;

        let text = dir.join("not.txt");
        std::fs::write(&text, "bu bir veritabanı değil").unwrap();
        assert_eq!(err(&text), NOT_BACKUP);

        let other = dir.join("baska.db");
        Connection::open(&other)
            .unwrap()
            .execute_batch("CREATE TABLE t (x); PRAGMA user_version = 1;")
            .unwrap();
        assert_eq!(err(&other), NOT_BACKUP);

        let newer = dir.join("yeni-surum.db");
        {
            let c = db::open(&newer).unwrap();
            c.execute_batch("PRAGMA user_version = 99;").unwrap();
        }
        assert!(err(&newer).contains("daha yeni bir sürümüyle"));

        assert!(prepare(&dir.join("olmayan.db"), &work).is_err());
        // Başarısız denemeler çalışma kopyası bırakmaz.
        assert!(!work.exists());
    }
}
