# Yapılacaklar

[![Rust](https://img.shields.io/badge/Rust-2021-b7410e?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2-24c8db?logo=tauri&logoColor=white)](https://tauri.app/)
[![SQLite](https://img.shields.io/badge/SQLite-yerel-003b57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4?logo=windows&logoColor=white)](#kurulum-son-kullanıcı)
[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-green)](LICENSE)

Rust (Tauri 2) ile yazılmış, Microsoft To Do düzenini örnek alan Türkçe bir Windows masaüstü görev yöneticisi. Tüm veriler bilgisayarınızdaki yerel bir **SQLite** veritabanında saklanır; internet bağlantısı veya hesap gerekmez.

![Listeler arasında gezinme](docs/gifs/01-listeler.gif)

## Ekran görüntüleri

### Görev ekleme ve ayrıntılar

Görev ekleme, yıldızlama, ayrıntı panelinde adım, son tarih ve not ekleme; yinelenen bir görevi tamamlama.

![Görev ekleme ve ayrıntı paneli](docs/gifs/02-gorev-ayrintilari.gif)

### Temalar ve koyu mod

Her liste için renk veya manzara arka planı seçme; Ayarlar'dan koyu temaya geçme.

![Liste temaları ve koyu mod](docs/gifs/03-temalar.gif)

### Arama ve sürükle-bırak

Türkçe karakter duyarlı arama ("DİŞ" araması "Diş hekimi"ni bulur), görevleri sürükleyerek sıralama ve kenar çubuğundaki *Önemli*'ye bırakma.

![Arama ve sürükle-bırak](docs/gifs/04-arama-surukle-birak.gif)

## Özellikler

- **Akıllı listeler:** Günüm, Önemli, Planlanan, Tümü, Tamamlandı ve varsayılan *Görevler* listesi (Ayarlar'dan gizlenebilir).
- **Listeler ve gruplar:** Yeni liste/grup oluşturma, yeniden adlandırma, çoğaltma, silme, listeyi gruba taşıma; sürükle-bırak ile sıralama. Liste adının başına emoji yazılırsa liste simgesi olur (ör. `🛒 Market`).
- **Görev ayrıntıları:** Adımlar (alt görevler; adımı göreve dönüştürme dahil), Günüm'e ekleme, anımsatıcı, son tarih, yineleme, kategoriler, dosya ekleri (25 MB'a kadar) ve not.
- **Yinelenen görevler:** Günlük, hafta içi, haftalık, aylık, yıllık veya özel (ör. "2 haftada bir Pzt ve Çar"). Tamamlanınca bir sonraki görev otomatik oluşur.
- **Anımsatıcılar:** Zamanı gelince Windows bildirimi ve uygulama içi uyarı.
- **Sıralama:** Önem, son tarih, Günüm'e eklenme, alfabetik, oluşturulma tarihi; artan/azalan.
- **Öneriler:** Gecikmiş, yaklaşan ve son eklenen görevleri Günüm'e tek tıkla ekleme.
- **Arama:** Başlık, not ve adımlarda Türkçe karakter duyarlı arama (İ/ı doğru eşleşir).
- **Görünüm:** Açık/koyu/Windows teması; her liste için 10 renk ve 5 manzara arka planı.
- **Sürükle-bırak:** Görevleri sıralama, kenar çubuğundaki bir listeye/Önemli'ye/Günüm'e bırakarak taşıma, dosyaları panele bırakarak ekleme.
- **Klavye kısayolları:** aşağıdaki tabloya bakın.

### Klavye kısayolları

| Kısayol | İşlev |
|---|---|
| `Ctrl+N` | Yeni görev |
| `Ctrl+L` | Yeni liste |
| `Ctrl+F` | Ara |
| `Ctrl+D` | Seçili görevi tamamla |
| `Ctrl+T` | Seçili görevi Günüm'e ekle/kaldır |
| `Ctrl+I` | Seçili görevi önemli yap |
| `Ctrl+P` | Listeyi yazdır |
| `Ctrl+R` / `F5` | Yenile |
| `Delete` | Seçili görevi sil |
| `Esc` | Paneli / menüyü kapat |
| `↑` / `↓` | Görevler arasında gezin |

## Kullanılan teknolojiler

Uygulama iki katmandan oluşur: iş mantığını ve veriyi yöneten bir **Rust** arka ucu ile Windows'un yerleşik **WebView2** motorunda çalışan, derleme adımı olmayan bir web arayüzü. İki katman **Tauri**'nin IPC köprüsü üzerinden konuşur: arayüz `invoke()` ile Rust komutlarını çağırır, Rust tarafı da olay (event) göndererek arayüzü haberdar eder.

```mermaid
flowchart LR
  subgraph UI["Arayüz · WebView2"]
    A["index.html · styles.css · app.js"]
  end
  subgraph RS["Arka uç · Rust"]
    B["commands.rs<br/>Tauri komutları"]
    C["db.rs<br/>şema, geçişler, sorgular"]
    D["recurrence.rs<br/>yineleme kuralları"]
    E["reminders.rs<br/>arka plan iş parçacığı"]
  end
  F[("yapilacaklar.db<br/>SQLite")]
  G["Windows bildirimi"]
  A -- "invoke()" --> B
  B --> C
  C --> D
  C <--> F
  E --> C
  E -- "reminders olayı" --> A
  E --> G
```

| Katman | Teknoloji | Ne için kullanılıyor |
|---|---|---|
| Dil | **[Rust](https://www.rust-lang.org/)** (2021 sürümü, ≥ 1.77) | Tüm iş mantığı, veri erişimi ve arka plan işleri |
| Masaüstü çatısı | **[Tauri 2](https://tauri.app/)** | Pencere yönetimi, Rust ↔ JavaScript köprüsü (`#[tauri::command]` / `invoke`), olaylar ve paketleme |
| Görüntüleme motoru | **Microsoft Edge WebView2** | Arayüzü çizer. Chromium'u uygulamanın içine gömmek yerine Windows'ta hazır bulunan motor kullanıldığı için çıktı çok küçüktür |
| Veritabanı | **[SQLite](https://www.sqlite.org/)** · [`rusqlite`](https://crates.io/crates/rusqlite) (`bundled`) | Görevler, listeler, gruplar, adımlar, ayarlar ve dosya ekleri (BLOB). SQLite uygulamanın içine derlenir, ayrı bir DLL gerekmez |
| Bildirimler | [`tauri-plugin-notification`](https://crates.io/crates/tauri-plugin-notification) | Anımsatıcı zamanı gelince Windows bildirimi |
| Serileştirme | [`serde`](https://serde.rs/), `serde_json` | Rust veri türlerini arayüze JSON olarak aktarma |
| Tarih ve saat | [`chrono`](https://crates.io/crates/chrono) | Son tarih, anımsatıcı ve yineleme hesapları |
| Dosya ekleri | [`base64`](https://crates.io/crates/base64) | Arayüzden gelen dosya içeriğini çözme |
| Sistem entegrasyonu | [`open`](https://crates.io/crates/open) | Ekleri ve veri klasörünü Windows'taki varsayılan uygulamayla açma |
| Arayüz | **HTML, CSS, saf JavaScript** | Herhangi bir çatı (React vb.) veya derleme adımı yok; Node.js gerekmez |
| Görsel dil | Segoe UI Variable, Segoe Fluent Icons, SVG | Windows 11 Fluent görünümü; CSS değişkenleriyle açık/koyu tema ve liste renkleri; manzara arka planları SVG |
| Kurulum paketi | **NSIS** (Tauri paketleyicisi) | Yönetici izni istemeyen, kullanıcı başına kurulum; WebView2 eksikse indirip kurar |

### Teknik ayrıntılar

- **Tamamen yerel:** Uygulama ağ isteği yapmaz; tüm veriler `%APPDATA%` altındaki tek bir SQLite dosyasındadır.
- **Veri erişimi:** SQLite bağlantısı Tauri durumunda `Mutex<rusqlite::Connection>` olarak tutulur. WAL günlük kipi ve yabancı anahtar denetimi açıktır; şema sürümü `PRAGMA user_version` ile izlenir ve geçişler (migration) açılışta uygulanır. Birden çok kaydı değiştiren işlemler tek bir veritabanı işlemi (transaction) içinde yapılır.
- **Yinelenen görevler:** Kural `aralık|birim|günler` biçiminde saklanır (ör. `1|week|1,2,3,4,5` hafta içi, `2|week|1,3` iki haftada bir Pazartesi ve Çarşamba). Yinelenen bir görev tamamlandığında bir sonraki görev aynı işlem içinde oluşturulur.
- **Anımsatıcılar:** Ayrı bir iş parçacığı 15 saniyede bir zamanı gelen anımsatıcıları denetler, Windows bildirimi gösterir ve arayüze `reminders` olayını gönderir.
- **Türkçe arama:** Karşılaştırmadan önce metin "katlanır" (`İ`, `I`, `ı` → `i`, ardından küçük harf); böylece "DİŞ", "diş" ve "Diş" birbirini bulur.
- **Küçük çıktı:** Sürüm profili LTO, `codegen-units = 1`, `strip` ve `panic = "abort"` ile derlenir; kurulum dosyası yaklaşık 2,3 MB'tır.
- **Testler:** `db.rs` ve `recurrence.rs` içindeki birim testleri bellek içi SQLite ile çalışır (`cargo test`).
- **Tarayıcı önizlemesi:** `dev/mock.js`, Rust komutlarını taklit eden ve verileri `localStorage`'da tutan sahte bir arka uçtur. Tauri bulunamazsa arayüz bunu yükler; böylece arayüz Rust derlemeden geliştirilebilir. Bu dosya kurulum paketine girmez.

## Kurulum (son kullanıcı)

[Sürümler (Releases)](https://github.com/mdemirci10/RustTodo/releases/latest) sayfasından `Yapilacaklar_1.0.0_x64-setup.exe` dosyasını indirip çalıştırın. Kurulum yönetici izni istemez; uygulama yalnızca o kullanıcı için kurulur. Başlat menüsünde **Yapılacaklar** klasörü oluşur.

- Gereksinim: Windows 10 veya 11 (64 bit). Uygulama Microsoft Edge WebView2 kullanır; Windows 11'de zaten yüklüdür. Eksikse kurulum programı internetten indirip kurar.
- Kaldırma: *Ayarlar → Uygulamalar → Yüklü uygulamalar → Yapılacaklar → Kaldır*.

> **Not:** Kurulum dosyası kod imzalı olmadığı için Windows SmartScreen ilk çalıştırmada uyarı gösterebilir. *Ek bilgi → Yine de çalıştır* ile devam edebilirsiniz.

### Verilerin konumu

Veritabanı şu dosyadadır:

```
%APPDATA%\tr.yerel.yapilacaklar\yapilacaklar.db
```

Uygulamadaki *Ayarlar → Veri klasörünü aç* bağlantısı bu klasörü açar. Yedek almak için uygulamayı kapatıp bu klasörü kopyalamanız yeterlidir. Uygulamayı kaldırmak verilerinizi silmez.

## Geliştirme

### Gereksinimler

- [Rust](https://rustup.rs/) (stable, `x86_64-pc-windows-msvc`)
- Visual Studio 2022 Build Tools, **C++ ile masaüstü geliştirme** iş yükü
- Tauri CLI:

```powershell
cargo install tauri-cli --version "^2" --locked
```

Node.js gerekmez; arayüz derleme adımı olmayan düz HTML/CSS/JS'dir.

### Çalıştırma, test ve derleme

`src-tauri` klasöründe:

```powershell
cargo tauri dev
```

```powershell
cargo test
```

```powershell
cargo tauri build
```

`cargo tauri build` kurulum dosyasını `src-tauri\target\release\bundle\nsis\` altına üretir.

> **OneDrive kullanıyorsanız:** Derleme çıktısı birkaç GB tutar. Eşitlenmemesi için proje kökünde `.cargo\config.toml` oluşturup çıktıyı proje dışına yönlendirebilirsiniz (bu dosya kullanıcıya özel yol içerdiği için depoya eklenmez):
>
> ```toml
> [build]
> target-dir = "C:/Users/<kullanıcı>/.cargo-target/yapilacaklar"
> ```

### Arayüzü tarayıcıda önizleme

Rust derlemeden arayüz üzerinde çalışmak için `dev\serve.ps1` küçük bir yerel sunucu başlatır (port 5178). Tauri yoksa arayüz `dev\mock.js` içindeki sahte arka ucu (tarayıcının `localStorage`'ı) kullanır:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File dev\serve.ps1
```

Ardından <http://localhost:5178/> adresini açın.

### Hareketli ekran görüntülerini yeniden üretme

`docs/gifs/` altındaki GIF'ler `dev/record_gifs.py` ile üretilir. Betik, önizleme sunucusundaki arayüzü yüklü Microsoft Edge ile [Playwright](https://playwright.dev/python/) üzerinden otomatik olarak kullanır, kareleri yakalar ve ffmpeg ile GIF'e çevirir. Önizleme sunucusu çalışırken:

```powershell
pip install playwright imageio-ffmpeg
```

```powershell
python dev\record_gifs.py
```

### Proje yapısı

```
src-tauri/
  src/main.rs         Uygulama girişi, durum ve komut kaydı
  src/commands.rs     Arayüzün çağırdığı Tauri komutları
  src/db.rs           SQLite şeması, geçişler ve tüm veri işlemleri (+ testler)
  src/models.rs       Arayüzle paylaşılan veri türleri
  src/recurrence.rs   Yineleme kuralları (+ testler)
  src/reminders.rs    Anımsatıcıları denetleyen arka plan iş parçacığı
  tauri.conf.json     Pencere ve NSIS kurulum ayarları
ui/
  index.html, styles.css, app.js   Arayüz
  themes/*.svg                     Manzara arka planları
dev/
  serve.ps1, mock.js  Tarayıcı önizlemesi için sunucu ve sahte arka uç
  record_gifs.py      README'deki GIF'leri üreten betik
docs/gifs/            README'deki hareketli ekran görüntüleri
app-icon.svg          Uygulama simgesi kaynağı (cargo tauri icon app-icon.svg)
```

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile yayınlanmaktadır.

---

Bu proje Microsoft ile ilişkili değildir; "Microsoft To Do" adı ve logosu kullanılmamıştır.
