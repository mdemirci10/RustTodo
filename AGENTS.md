# AGENTS.md

Bu dosya, bu depoda çalışan yapay zekâ kodlama ajanlarına yol gösterir. Kullanıcıya yönelik açıklamalar (özellikler, kurulum, teknolojiler) [README.md](README.md)'dedir.

Yapılacaklar; Rust + Tauri 2 ile yazılmış, verileri yerel SQLite'ta tutan bir Windows masaüstü görev yöneticisidir. Arayüz `ui/` altında derleme adımı olmayan düz HTML/CSS/JS'dir. **Arayüz metinleri, hata mesajları ve kod yorumları Türkçedir**; yenileri de Türkçe yazılmalıdır.

## Komutlar

Cargo projesi `src-tauri/` içindedir; Cargo komutlarını orada çalıştırın.

| İş | Komut |
|---|---|
| Uygulamayı geliştirme kipinde çalıştır | `cargo tauri dev` |
| Tüm testler | `cargo test` |
| Tek test (ad parçasıyla filtrelenir) | `cargo test turkish_search` |
| Bir modülün testleri | `cargo test recurrence::` |
| Lint (şu an uyarısız) | `cargo clippy --all-targets` |
| Kurulum dosyası (NSIS) | `cargo tauri build` |
| Arayüzü Rust derlemeden önizle | `powershell -NoProfile -ExecutionPolicy Bypass -File dev\serve.ps1` → <http://localhost:5178/> |
| README GIF'lerini yeniden üret | önizleme sunucusu açıkken `python dev\record_gifs.py [sahne-adı]` |

- Testler `db.rs` ve `recurrence.rs` içindedir, bellek içi SQLite kullanır ve pencere açmaz. Veri katmanındaki bir değişiklik `db.rs` testleriyle doğrulanabilir.
- Kod şu an `rustfmt` biçiminde **değildir**; `cargo fmt` neredeyse her dosyayı değiştirir. İstenmedikçe toplu biçimlendirme yapmayın, yalnızca değiştirdiğiniz kodu düzenleyin.
- Node.js/npm yoktur ve gerekmez. Arayüze paket yöneticisi, paketleyici veya derleme adımı eklemeyin.
- Yerel `.cargo/config.toml` (gitignore'da) derleme çıktısını proje dışına taşıyabilir. Çıktıyı `src-tauri/target` yerine `cargo metadata --format-version 1 --no-deps` çıktısındaki `target_directory` altında arayın.

## Mimari

### Veri akışı

- `ui/app.js` tek bir IIFE'dir, global durum `S` nesnesindedir. Her değişiklik `call(cmd, args)` ile bir Rust komutunu çağırır, ardından `refresh()` durumu (`get_state`, `get_tasks`, açık ayrıntı) yeniden yükler ve `renderAll()` DOM'u `innerHTML` ile baştan çizer. İstemcide önbellek veya iyimser (optimistic) güncelleme yoktur.
- `commands.rs` ince bir katmandır: `AppState` içindeki `Mutex<rusqlite::Connection>`'ı kilitler ve `db.rs`'deki aynı adlı fonksiyona devreder. **İş mantığı `db.rs`'dedir**; `db.rs` Tauri'ye bağımlı değildir, testler doğrudan onu çağırır.
- `main.rs` komutları `generate_handler!` ile kaydeder ve `reminders::spawn` ile arka plan iş parçacığını başlatır.
- `reminders.rs` 15 saniyede bir `db::take_due_reminders` çağırır. Bu fonksiyon `reminder_fired = 1` yaptığı için her anımsatıcı bir kez tetiklenir. Ardından Windows bildirimi gösterilir ve `reminders` olayı yayılır; `app.js` bunu `onReminders` ile dinler.
- Rust hataları `AppError` olarak düz metne serileşir; `call()` bunları toast olarak gösterir. Kullanıcıya görünen hata metinleri Türkçedir.

### Üç yerde tutulan komut sözleşmesi

Bir komut eklerken veya parametrelerini ya da dönüş biçimini değiştirirken şunları **birlikte** güncelleyin:

1. `src-tauri/src/commands.rs` ve `main.rs` içindeki `generate_handler!` listesi.
2. `src-tauri/src/models.rs`: JSON alanları snake_case'dir. Komutlar `rename_all = "snake_case"` kullandığından JS tarafında parametreler de snake_case gönderilir (`invoke('add_step', { task_id, title })`).
3. `dev/mock.js` içindeki `H` nesnesi. Tauri bulunamazsa `app.js` `../dev/mock.js`'i yükler ve `window.__MOCK_INVOKE__`'yu kullanır. Mock; sıralama, sayaçlar, yineleme ve Günüm mantığını JS'te yeniden uygular. Rust ile uyumsuz kalırsa hata yalnızca önizlemede ya da yalnızca gerçek uygulamada görünür. Mock verisi `localStorage`'da `yapilacaklar.mock.v1` anahtarındadır; veri biçimini değiştirirseniz anahtarı artırın, yoksa eski tarayıcı verisi yüklenir.

### Veri modeli kuralları (`db.rs`)

- **Tarih/saatler yerel saatle düz metindir**, saat dilimi yoktur: tarih `YYYY-MM-DD`, anımsatıcı `YYYY-MM-DDTHH:MM`, zaman damgası `YYYY-MM-DDTHH:MM:SS`. Girdiler `norm_date` / `norm_dt` ile normalleştirilir.
- `tasks.my_day` bir tarihtir. Görev yalnızca `my_day` bugüne eşitse Günüm'dedir (`in_my_day`); böylece Günüm her gün kendiliğinden boşalır.
- `position` REAL'dir ve **tüm görevler için tek bir sıradır**; listeler arası görünümler (Günüm, Önemli) de `ORDER BY t.position` kullanır. Yeni görev `add_to_top` ayarına göre en küçük−1 ya da en büyük+1 konumunu alır. `reorder_tasks(ids)` yalnızca verilen görevlerin mevcut konum değerlerini kendi aralarında yeniden dağıtır, diğer görevlere dokunmaz.
- Kısmi güncellemeler (`TaskPatch`, `ListPatch`) `Option<Option<T>>` + `double_option` kullanır: alan yoksa dokunulmaz, `null` ise temizlenir, değer varsa ayarlanır. JS tarafında bir alanı temizlemek için açıkça `null` gönderin.
- Yinelenen bir görev tamamlanınca `update_task` aynı transaction içinde `spawn_next` ile sonrakini oluşturur ve `UpdateResult.spawned` olarak döndürür. Kural biçimi (`aralık|birim|günler`) `recurrence.rs`'in başındaki yorumda açıklanmıştır; mock'taki `nextDate` aynı kuralı uygular.
- `categories` veritabanında virgülle ayrılmış metin, API'de `Vec<String>`'dir.
- Ekler `attachments.data` BLOB sütunundadır (dosya başına en çok 25 MB, `MAX_ATTACHMENT`). Arayüz içeriği base64 gönderir. Açılırken `%TEMP%\Yapilacaklar\<id>\` altına yazılıp `open::that` ile açılır.
- Ayarlar `settings` anahtar/değer tablosundadır; bayraklar `'1'`/`'0'` olarak saklanır (`db::flag`, `app.js`'teki `flag()`). Akıllı listelerin görünüm tercihleri (tema, sıralama) `view_<tür>` anahtarında JSON olarak, kullanıcı listelerininki `lists` tablosunun sütunlarında tutulur (`viewPrefs()` / `setViewPrefs()`).
- Şema sürümü `PRAGMA user_version` ile izlenir. Şemayı değiştirirken `init` içine yeni bir adım ekleyin (`if version < 2 { …; PRAGMA user_version = 2 }`). `SCHEMA_V1`'i değiştirmeyin; mevcut kullanıcı veritabanları onunla oluşturuldu.
- Türkçe arama katlaması (`İ`, `I`, `ı` → `i`, sonra küçük harf) Rust'ta `db::fold`, mock'ta `fold` içindedir. İkisi aynı kalmalıdır.

### Sıralama

Sunucu varsayılan sırayı döndürür (`position`; Planlanan'da tarih, Tamamlanan'da tamamlanma zamanı). Kullanıcının seçtiği sıralama (`sort_by`: önem, son tarih, alfabetik…) ve "yıldızlıları üste taşı" (`star_to_top`) **istemci tarafında** `app.js` içinde uygulanır. Sürükle-bırakla yeniden sıralama yalnızca `manual` sıralamada ve liste, Günüm ve Önemli görünümlerinde çalışır (`canReorder`).

### Arayüz

- Simgeler Segoe Fluent Icons glif kodlarıyla çizilir (`G` nesnesi, `ic()`); harici simge kütüphanesi yoktur.
- Temalar `THEMES` dizisindedir (10 renk ve `themes/*.svg` kullanan 5 `photo-*` manzara). Koyu mod `body.dark` sınıfıyla, renkler `styles.css`'teki CSS değişkenleriyle yönetilir.
- `tauri.conf.json`: `withGlobalTauri: true` (arayüz `window.__TAURI__` kullanır, modül yoktur), `csp: null` ve `dragDropEnabled: false`. Sonuncusu HTML5 sürükle-bırakın (dosya bırakma dahil) WebView içinde çalışması için gereklidir; değiştirmeyin.
- Tauri izinleri `capabilities/default.json`'dadır (yalnızca `core:default` ve `notification:default`). Yeni bir eklenti eklerseniz iznini buraya ekleyin.

### Paketleme ve sürüm

- Uygulama kimliği `tr.yerel.yapilacaklar`'dır ve veri klasörü (`%APPDATA%\tr.yerel.yapilacaklar\yapilacaklar.db`) buna bağlıdır. Kimliği değiştirmek mevcut kullanıcıların verisini görünmez yapar.
- Sürüm numarası üç yerde elle tutulur: `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` ve `ui/app.js`'teki "Hakkında" metni. Birlikte güncelleyin.
- Kurulum dosyaları git'e girmez (`kurulum/` gitignore'dadır); GitHub Releases'e yüklenir.
- Arayüzde görünür bir değişiklik yaptıysanız README'deki GIF'lerin (`docs/gifs/`) güncelliğini yitirip yitirmediğine bakın.
