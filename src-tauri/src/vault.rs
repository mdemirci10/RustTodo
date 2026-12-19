//! Parola kasası. Tauri'den bağımsızdır; tüm işlevler bir `Connection` alır.
//!
//! - Ana paroladan Argon2id ile 32 baytlık bir anahtar şifreleme anahtarı (KEK)
//!   türetilir. Ana parolanın kendisi hiçbir yerde saklanmaz.
//! - Kayıtları şifreleyen veri anahtarı kasa oluşturulurken rastgele üretilir,
//!   KEK ile şifrelenir ve `vault` tablosunda saklanır. Ana parola değişince
//!   yalnızca bu anahtar yeniden şifrelenir, kayıtlara dokunulmaz.
//! - Her kayıt (başlık, kullanıcı adı, parola, adres, not) JSON olarak
//!   XChaCha20-Poly1305 ile şifrelenir. Saklanan biçim: `nonce (24 bayt) || şifreli metin`.
//! - Veri anahtarı yalnızca kasa açıkken bellekte (`AppState::vault`) tutulur.

use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::aead::rand_core::RngCore;
use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use rusqlite::{params, Connection, OptionalExtension};
use zeroize::{Zeroize, Zeroizing};

use crate::db::{now_str, AppError, AppResult};
use crate::models::{VaultEntry, VaultFields};

/// Bellekte tutulan veri anahtarı; düşürülünce sıfırlanır.
pub type Key = Zeroizing<[u8; 32]>;

pub const MIN_MASTER_LEN: usize = 8;
const NONCE_LEN: usize = 24;
const SALT_LEN: usize = 16;

/// OWASP'ın Argon2id için önerdiği en düşük değerler (19 MiB, 2 geçiş, 1 iş parçacığı).
/// Değerler kasayla birlikte saklanır; ileride artırılırsa eski kasalar açılmaya devam eder.
const KDF_M: u32 = 19 * 1024;
const KDF_T: u32 = 2;
const KDF_P: u32 = 1;

struct Meta {
    salt: Vec<u8>,
    wrapped_key: Vec<u8>,
    m: u32,
    t: u32,
    p: u32,
}

fn meta(c: &Connection) -> AppResult<Option<Meta>> {
    Ok(c
        .query_row(
            "SELECT salt, wrapped_key, kdf_m, kdf_t, kdf_p FROM vault WHERE id = 1",
            [],
            |r| {
                Ok(Meta {
                    salt: r.get(0)?,
                    wrapped_key: r.get(1)?,
                    m: r.get(2)?,
                    t: r.get(3)?,
                    p: r.get(4)?,
                })
            },
        )
        .optional()?)
}

pub fn is_initialized(c: &Connection) -> AppResult<bool> {
    Ok(meta(c)?.is_some())
}

fn derive_kek(master: &str, salt: &[u8], m: u32, t: u32, p: u32) -> AppResult<Key> {
    let params =
        Params::new(m, t, p, Some(32)).map_err(|_| AppError::from("Kasa ayarları bozuk."))?;
    let mut out = Zeroizing::new([0u8; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(master.as_bytes(), salt, &mut out[..])
        .map_err(|_| AppError::from("Anahtar türetilemedi."))?;
    Ok(out)
}

fn seal(key: &[u8; 32], plain: &[u8]) -> AppResult<Vec<u8>> {
    let cipher = XChaCha20Poly1305::new(key.into());
    let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let ct = cipher
        .encrypt(&nonce, plain)
        .map_err(|_| AppError::from("Şifreleme başarısız."))?;
    let mut out = Vec::with_capacity(NONCE_LEN + ct.len());
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    Ok(out)
}

/// Doğrulama başarısızsa (yanlış anahtar ya da bozuk veri) `None` döner.
fn open(key: &[u8; 32], data: &[u8]) -> Option<Zeroizing<Vec<u8>>> {
    if data.len() < NONCE_LEN {
        return None;
    }
    let (nonce, ct) = data.split_at(NONCE_LEN);
    XChaCha20Poly1305::new(key.into())
        .decrypt(XNonce::from_slice(nonce), ct)
        .ok()
        .map(Zeroizing::new)
}

fn check_master(master: &str) -> AppResult<()> {
    if master.chars().count() < MIN_MASTER_LEN {
        return Err(format!("Ana parola en az {MIN_MASTER_LEN} karakter olmalı.").into());
    }
    Ok(())
}

/// Veri anahtarını yeni bir tuzla ana paroladan türetilen KEK ile şifreler ve kaydeder.
fn store_key(c: &Connection, master: &str, key: &Key) -> AppResult<()> {
    let mut salt = [0u8; SALT_LEN];
    OsRng.fill_bytes(&mut salt);
    let kek = derive_kek(master, &salt, KDF_M, KDF_T, KDF_P)?;
    let wrapped = seal(&kek, &key[..])?;
    c.execute(
        "INSERT INTO vault (id, salt, wrapped_key, kdf_m, kdf_t, kdf_p, created_at)
         VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET salt = excluded.salt, wrapped_key = excluded.wrapped_key,
            kdf_m = excluded.kdf_m, kdf_t = excluded.kdf_t, kdf_p = excluded.kdf_p",
        params![&salt[..], wrapped, KDF_M, KDF_T, KDF_P, now_str()],
    )?;
    Ok(())
}

/// Yeni bir kasa oluşturur ve açık kasanın anahtarını döndürür.
pub fn setup(c: &Connection, master: &str) -> AppResult<Key> {
    if is_initialized(c)? {
        return Err("Parola kasası zaten oluşturulmuş.".into());
    }
    check_master(master)?;
    let mut key = Zeroizing::new([0u8; 32]);
    OsRng.fill_bytes(&mut key[..]);
    store_key(c, master, &key)?;
    Ok(key)
}

/// Ana parola yanlışsa `Ok(None)` döner.
fn unwrap_key(c: &Connection, master: &str) -> AppResult<Option<Key>> {
    let m = meta(c)?.ok_or_else(|| AppError::from("Parola kasası henüz oluşturulmadı."))?;
    let kek = derive_kek(master, &m.salt, m.m, m.t, m.p)?;
    let Some(plain) = open(&kek, &m.wrapped_key) else {
        return Ok(None);
    };
    let mut key = Zeroizing::new([0u8; 32]);
    if plain.len() != key.len() {
        return Err("Kasa anahtarı bozuk.".into());
    }
    key.copy_from_slice(&plain);
    Ok(Some(key))
}

pub fn unlock(c: &Connection, master: &str) -> AppResult<Key> {
    unwrap_key(c, master)?.ok_or_else(|| AppError::from("Ana parola yanlış."))
}

/// Ana parolayı değiştirir. Kayıtlar aynı veri anahtarıyla şifreli kalır.
pub fn change_master(c: &Connection, old: &str, new: &str) -> AppResult<()> {
    let key = unwrap_key(c, old)?.ok_or_else(|| AppError::from("Mevcut ana parola yanlış."))?;
    check_master(new)?;
    store_key(c, new, &key)
}

/// Kasayı ve tüm kayıtları siler (ana parola unutulduğunda yeniden başlamak için).
pub fn reset(c: &Connection) -> AppResult<()> {
    let tx = c.unchecked_transaction()?;
    tx.execute("DELETE FROM vault_entries", [])?;
    tx.execute("DELETE FROM vault", [])?;
    tx.commit()?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Kayıtlar
// ---------------------------------------------------------------------------

fn clip(s: &str, max: usize) -> String {
    s.chars().take(max).collect()
}

fn clean(f: &VaultFields) -> AppResult<VaultFields> {
    let title = clip(f.title.trim(), 255);
    if title.is_empty() {
        return Err("Ad boş olamaz.".into());
    }
    Ok(VaultFields {
        title,
        username: clip(f.username.trim(), 255),
        // Parolanın baş ve sondaki boşlukları da parolanın parçası olabilir.
        password: clip(&f.password, 1024),
        url: clip(f.url.trim(), 2048),
        note: clip(&f.note, 20_000),
    })
}

fn encrypt_fields(key: &Key, f: &VaultFields) -> AppResult<Vec<u8>> {
    let mut json = serde_json::to_vec(f).map_err(|e| AppError(e.to_string()))?;
    let out = seal(key, &json);
    json.zeroize();
    out
}

fn decrypt_fields(key: &Key, data: &[u8]) -> AppResult<VaultFields> {
    let plain = open(key, data).ok_or_else(|| AppError::from("Kayıt çözülemedi."))?;
    serde_json::from_slice(&plain).map_err(|_| AppError::from("Kayıt bozuk."))
}

fn get_entry(c: &Connection, key: &Key, id: i64) -> AppResult<VaultEntry> {
    let (data, created_at, updated_at): (Vec<u8>, String, String) = c
        .query_row(
            "SELECT data, created_at, updated_at FROM vault_entries WHERE id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::from("Kayıt bulunamadı."))?;
    Ok(VaultEntry {
        id,
        fields: decrypt_fields(key, &data)?,
        created_at,
        updated_at,
    })
}

/// Tüm kayıtları çözerek döndürür. Sıralama arayüzde (Türkçe alfabeye göre) yapılır.
pub fn list(c: &Connection, key: &Key) -> AppResult<Vec<VaultEntry>> {
    let mut st =
        c.prepare("SELECT id, data, created_at, updated_at FROM vault_entries ORDER BY id")?;
    let rows = st.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, Vec<u8>>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
        ))
    })?;
    let mut out = Vec::new();
    for row in rows {
        let (id, data, created_at, updated_at) = row?;
        out.push(VaultEntry {
            id,
            fields: decrypt_fields(key, &data)?,
            created_at,
            updated_at,
        });
    }
    Ok(out)
}

pub fn create(c: &Connection, key: &Key, f: &VaultFields) -> AppResult<VaultEntry> {
    let data = encrypt_fields(key, &clean(f)?)?;
    let now = now_str();
    c.execute(
        "INSERT INTO vault_entries (data, created_at, updated_at) VALUES (?1, ?2, ?2)",
        params![data, now],
    )?;
    get_entry(c, key, c.last_insert_rowid())
}

/// Kaydın tüm alanlarını verilenlerle değiştirir.
pub fn update(c: &Connection, key: &Key, id: i64, f: &VaultFields) -> AppResult<VaultEntry> {
    let data = encrypt_fields(key, &clean(f)?)?;
    let n = c.execute(
        "UPDATE vault_entries SET data = ?1, updated_at = ?2 WHERE id = ?3",
        params![data, now_str(), id],
    )?;
    if n == 0 {
        return Err("Kayıt bulunamadı.".into());
    }
    get_entry(c, key, id)
}

pub fn delete(c: &Connection, id: i64) -> AppResult<()> {
    c.execute("DELETE FROM vault_entries WHERE id = ?1", [id])?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Testler
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        db::init(&c).unwrap();
        c
    }

    fn fields(title: &str, password: &str) -> VaultFields {
        VaultFields {
            title: title.into(),
            username: "murat".into(),
            password: password.into(),
            url: "https://ornek.com".into(),
            note: String::new(),
        }
    }

    #[test]
    fn setup_unlock_and_wrong_password() {
        let c = mem();
        assert!(!is_initialized(&c).unwrap());
        assert!(unlock(&c, "herhangi").is_err());
        assert!(setup(&c, "kısa").is_err(), "8 karakterden kısa ana parola reddedilmeli");

        let key = setup(&c, "Gizli Parola 1").unwrap();
        assert!(is_initialized(&c).unwrap());
        assert!(setup(&c, "Başka Parola 2").is_err(), "ikinci kez kurulamaz");

        let again = unlock(&c, "Gizli Parola 1").unwrap();
        assert_eq!(*key, *again);
        let err = unlock(&c, "gizli parola 1").unwrap_err();
        assert_eq!(err.0, "Ana parola yanlış.");
    }

    #[test]
    fn entries_roundtrip_and_are_encrypted_at_rest() {
        let c = mem();
        let key = setup(&c, "Gizli Parola 1").unwrap();
        let e = create(&c, &key, &fields("  E-posta  ", " s3cr3t-Şifre ")).unwrap();
        assert_eq!(e.fields.title, "E-posta");
        assert_eq!(e.fields.password, " s3cr3t-Şifre ", "parola olduğu gibi saklanmalı");

        // Veritabanında düz metin görünmemeli.
        let raw: Vec<u8> = c
            .query_row("SELECT data FROM vault_entries WHERE id = ?1", [e.id], |r| r.get(0))
            .unwrap();
        let needle = "s3cr3t".as_bytes();
        assert!(!raw.windows(needle.len()).any(|w| w == needle));
        let needle = "E-posta".as_bytes();
        assert!(!raw.windows(needle.len()).any(|w| w == needle));

        let updated = update(&c, &key, e.id, &fields("E-posta", "yeni")).unwrap();
        assert_eq!(updated.fields.password, "yeni");
        assert!(update(&c, &key, e.id, &fields("   ", "x")).is_err(), "boş ad reddedilmeli");
        assert!(update(&c, &key, 999, &fields("Yok", "x")).is_err());

        create(&c, &key, &fields("Banka", "1234")).unwrap();
        let all = list(&c, &key).unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].fields.password, "yeni");

        delete(&c, e.id).unwrap();
        assert_eq!(list(&c, &key).unwrap().len(), 1);
    }

    #[test]
    fn wrong_key_cannot_read_entries() {
        let c = mem();
        let key = setup(&c, "Gizli Parola 1").unwrap();
        create(&c, &key, &fields("Banka", "1234")).unwrap();
        let other: Key = Zeroizing::new([7u8; 32]);
        assert!(list(&c, &other).is_err());
    }

    #[test]
    fn change_master_keeps_entries() {
        let c = mem();
        let key = setup(&c, "Eski Parola 1").unwrap();
        create(&c, &key, &fields("Banka", "1234")).unwrap();

        assert_eq!(
            change_master(&c, "yanlış parola", "Yeni Parola 2").unwrap_err().0,
            "Mevcut ana parola yanlış."
        );
        assert!(change_master(&c, "Eski Parola 1", "kısa").is_err());
        change_master(&c, "Eski Parola 1", "Yeni Parola 2").unwrap();

        assert!(unlock(&c, "Eski Parola 1").is_err());
        let key2 = unlock(&c, "Yeni Parola 2").unwrap();
        assert_eq!(*key, *key2, "veri anahtarı değişmemeli");
        assert_eq!(list(&c, &key2).unwrap()[0].fields.password, "1234");
    }

    #[test]
    fn reset_removes_everything() {
        let c = mem();
        let key = setup(&c, "Gizli Parola 1").unwrap();
        create(&c, &key, &fields("Banka", "1234")).unwrap();
        reset(&c).unwrap();
        assert!(!is_initialized(&c).unwrap());
        let n: i64 = c.query_row("SELECT COUNT(*) FROM vault_entries", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
        // Sıfırlandıktan sonra yeni bir kasa kurulabilir.
        setup(&c, "Yeni Parola 2").unwrap();
    }
}
