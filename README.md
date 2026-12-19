# Yapılacaklar

[![Rust](https://img.shields.io/badge/Rust-2021-b7410e?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2-24c8db?logo=tauri&logoColor=white)](https://tauri.app/)
[![SQLite](https://img.shields.io/badge/SQLite-yerel-003b57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4?logo=windows&logoColor=white)](#windows)
[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20%7C%20Intel-000000?logo=apple&logoColor=white)](#macos)
[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-green)](LICENSE)

Rust (Tauri 2) ile yazılmış, Microsoft To Do düzenini örnek alan Türkçe bir masaüstü görev yöneticisi. Windows ve macOS'ta (Apple Silicon ve Intel) çalışır. Tüm veriler bilgisayarınızdaki yerel bir **SQLite** veritabanında saklanır; internet bağlantısı veya hesap gerekmez.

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
- **Anımsatıcılar:** Zamanı gelince sistem bildirimi (Windows/macOS) ve uygulama içi uyarı.
- **Sıralama:** Önem, son tarih, Günüm'e eklenme, alfabetik, oluşturulma tarihi; artan/azalan.
- **Öneriler:** Gecikmiş, yaklaşan ve son eklenen görevleri Günüm'e tek tıkla ekleme.
- **Arama:** Başlık, not ve adımlarda Türkçe karakter duyarlı arama (İ/ı doğru eşleşir).
- **Görünüm:** Açık/koyu/sistem teması; her liste için 10 renk ve 5 manzara arka planı.
- **Sürükle-bırak:** Görevleri sıralama, kenar çubuğundaki bir listeye/Önemli'ye/Günüm'e bırakarak taşıma, dosyaları panele bırakarak ekleme.
- **Parolalar (basit parola kasası):** Site/uygulama adı, kullanıcı adı, parola, web adresi ve not saklama; kopyalama, göster/gizle, güçlü parola üretme ve arama. Kayıtlar bir ana parolayla şifrelenir; kasa elle veya belirlenen süre hareketsiz kalınca kilitlenir. Ana parola unutulursa kayıtlar kurtarılamaz (kasa yalnızca sıfırlanabilir).
- **Yedekleme ve geri yükleme:** *Ayarlar → Yedekleme* bölümünden tüm veriler (listeler, görevler, adımlar, ekler, ayarlar ve şifreli parola kasası) tek bir dosyaya kaydedilir ve başka bir bilgisayarda geri yüklenerek kalınan yerden devam edilir. Geri yüklemeden önce mevcut verilerin bir kopyası otomatik olarak saklanır.
- **Klavye kısayolları:** aşağıdaki tabloya bakın.

### Klavye kısayolları

macOS'ta `Ctrl` yerine `⌘` (Command), `Delete` yerine `⌫` kullanılır (ör. `⌘N` yeni görev).

| Kısayol | İşlev |
|---|---|
| `Ctrl+N` | Yeni görev |
| `Ctrl+L` | Yeni liste |
| `Ctrl+F` | Ara (Parolalar'da kayıtlar arasında) |
| `Ctrl+D` | Seçili görevi tamamla |
| `Ctrl+T` | Seçili görevi Günüm'e ekle/kaldır |
| `Ctrl+I` | Seçili görevi önemli yap |
| `Ctrl+P` | Listeyi yazdır |
| `Ctrl+R` / `F5` | Yenile |
| `Delete` | Seçili görevi veya parola kaydını sil |
| `Esc` | Paneli / menüyü kapat |
| `↑` / `↓` | Görevler arasında gezin |

## Kullanılan teknolojiler

Uygulama iki katmandan oluşur: iş mantığını ve veriyi yöneten bir **Rust** arka ucu ile işletim sisteminin yerleşik web motorunda (Windows'ta **WebView2**, macOS'ta **WKWebView**) çalışan, derleme adımı olmayan bir web arayüzü. İki katman **Tauri**'nin IPC köprüsü üzerinden konuşur: arayüz `invoke()` ile Rust komutlarını çağırır, Rust tarafı da olay (event) göndererek arayüzü haberdar eder.

```mermaid
flowchart LR
  subgraph UI["Arayüz · WebView2 / WKWebView"]
    A["index.html · styles.css · app.js"]
  end
  subgraph RS["Arka uç · Rust"]
    B["commands.rs<br/>Tauri komutları"]
    C["db.rs<br/>şema, geçişler, sorgular"]
    D["recurrence.rs<br/>yineleme kuralları"]
    E["reminders.rs<br/>arka plan iş parçacığı"]
    V["vault.rs<br/>parola kasası, şifreleme"]
    K["backup.rs<br/>yedekleme, geri yükleme"]
  end
  F[("yapilacaklar.db<br/>SQLite")]
  G["Sistem bildirimi"]
  A -- "invoke()" --> B
  B --> C
  B --> V
  B --> K
  C --> D
  C <--> F
  V <--> F
  K <--> F
  E --> C
  E -- "reminders olayı" --> A
  E --> G
```

| Katman | Teknoloji | Ne için kullanılıyor |
|---|---|---|
| Dil | **[Rust](https://www.rust-lang.org/)** (2021 sürümü, ≥ 1.77) | Tüm iş mantığı, veri erişimi ve arka plan işleri |
| Masaüstü çatısı | **[Tauri 2](https://tauri.app/)** | Pencere yönetimi, Rust ↔ JavaScript köprüsü (`#[tauri::command]` / `invoke`), olaylar ve paketleme |
| Görüntüleme motoru | **Microsoft Edge WebView2** (Windows), **WKWebView** (macOS) | Arayüzü çizer. Chromium'u uygulamanın içine gömmek yerine işletim sisteminde hazır bulunan motor kullanıldığı için çıktı çok küçüktür |
| Veritabanı | **[SQLite](https://www.sqlite.org/)** · [`rusqlite`](https://crates.io/crates/rusqlite) (`bundled`, `backup`) | Görevler, listeler, gruplar, adımlar, ayarlar ve dosya ekleri (BLOB). SQLite uygulamanın içine derlenir, ayrı bir DLL gerekmez. Geri yükleme SQLite'ın yedekleme API'sini kullanır |
| Bildirimler | [`tauri-plugin-notification`](https://crates.io/crates/tauri-plugin-notification) | Anımsatıcı zamanı gelince Windows/macOS bildirimi |
| Dosya iletişim kutuları | [`tauri-plugin-dialog`](https://crates.io/crates/tauri-plugin-dialog) | Yedeğin kaydedileceği ve geri yüklenecek dosyanın seçilmesi (yalnızca Rust tarafından açılır) |
| Serileştirme | [`serde`](https://serde.rs/), `serde_json` | Rust veri türlerini arayüze JSON olarak aktarma |
| Tarih ve saat | [`chrono`](https://crates.io/crates/chrono) | Son tarih, anımsatıcı ve yineleme hesapları |
| Dosya ekleri | [`base64`](https://crates.io/crates/base64) | Arayüzden gelen dosya içeriğini çözme |
| Sistem entegrasyonu | [`open`](https://crates.io/crates/open) | Ekleri ve veri klasörünü sistemdeki varsayılan uygulamayla açma |
| Parola kasası | [`argon2`](https://crates.io/crates/argon2), [`chacha20poly1305`](https://crates.io/crates/chacha20poly1305), [`zeroize`](https://crates.io/crates/zeroize) | Ana paroladan anahtar türetme (Argon2id), kayıtları şifreleme (XChaCha20-Poly1305) ve anahtarı bellekten silme |
| Arayüz | **HTML, CSS, saf JavaScript** | Herhangi bir çatı (React vb.) veya derleme adımı yok; Node.js gerekmez |
| Görsel dil | Segoe UI Variable, Segoe Fluent Icons, SVG | Windows 11 Fluent görünümü; CSS değişkenleriyle açık/koyu tema ve liste renkleri; manzara arka planları SVG. macOS'ta sistem yazı tipi ve [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons)'tan (MIT) üretilmiş küçük bir simge yazı tipi (`ui/fonts/`) kullanılır |
| Kurulum paketi | **NSIS** (Windows), **DMG** (macOS) · Tauri paketleyicisi | Windows'ta yönetici izni istemeyen, kullanıcı başına kurulum (WebView2 eksikse indirip kurar); macOS'ta Uygulamalar klasörüne sürüklenen `.app` paketi |

### Teknik ayrıntılar

- **Tamamen yerel:** Uygulama ağ isteği yapmaz; tüm veriler kullanıcının uygulama verisi klasöründeki (Windows'ta `%APPDATA%`, macOS'ta `~/Library/Application Support`) tek bir SQLite dosyasındadır.
- **Veri erişimi:** SQLite bağlantısı Tauri durumunda `Mutex<rusqlite::Connection>` olarak tutulur. WAL günlük kipi ve yabancı anahtar denetimi açıktır; şema sürümü `PRAGMA user_version` ile izlenir ve geçişler (migration) açılışta uygulanır. Birden çok kaydı değiştiren işlemler tek bir veritabanı işlemi (transaction) içinde yapılır.
- **Yinelenen görevler:** Kural `aralık|birim|günler` biçiminde saklanır (ör. `1|week|1,2,3,4,5` hafta içi, `2|week|1,3` iki haftada bir Pazartesi ve Çarşamba). Yinelenen bir görev tamamlandığında bir sonraki görev aynı işlem içinde oluşturulur.
- **Anımsatıcılar:** Ayrı bir iş parçacığı 15 saniyede bir zamanı gelen anımsatıcıları denetler, sistem bildirimi gösterir ve arayüze `reminders` olayını gönderir.
- **Parola kasası:** Ana paroladan Argon2id (19 MiB, 2 geçiş) ile bir anahtar türetilir; bu anahtar, kayıtları şifreleyen rastgele veri anahtarını şifreler. Her kayıt XChaCha20-Poly1305 ile ayrı ayrı şifrelenip `vault_entries` tablosunda saklanır; ana parola hiçbir yerde saklanmaz. Veri anahtarı yalnızca kasa açıkken bellekte durur, kilitlenince ve uygulama kapanınca silinir. Ana parola değiştirildiğinde yalnızca veri anahtarı yeniden şifrelenir. Bu basit bir kasadır: tarayıcı eklentisi, eşitleme veya panoyu otomatik temizleme yoktur; kopyalanan parola panoda kalır.
- **Yedekleme:** Yedek, veritabanının `VACUUM INTO` ile alınmış tutarlı bir kopyasıdır (tek bir SQLite dosyası). SQLite dosya biçimi işletim sisteminden bağımsız olduğu için dosya başka bir bilgisayara taşınabilir. Geri yüklenecek dosya önce bir çalışma kopyasına alınıp denetlenir (uygulama kimliği, şema sürümü, bütünlük) ve daha eski bir sürümle alınmışsa güncel şemaya yükseltilir. Onaydan sonra mevcut veriler `yedekler` klasörüne kopyalanır ve yedek, SQLite yedekleme API'siyle tek işlemde etkin veritabanına aktarılır. Görevler ve ekler yedekte şifresizdir. Parola kayıtları yedekte de şifreli kalır ve yedeğin alındığı andaki ana parolayla açılır.
- **Türkçe arama:** Karşılaştırmadan önce metin "katlanır" (`İ`, `I`, `ı` → `i`, ardından küçük harf); böylece "DİŞ", "diş" ve "Diş" birbirini bulur.
- **Küçük çıktı:** Sürüm profili LTO, `codegen-units = 1`, `strip` ve `panic = "abort"` ile derlenir; kurulum dosyası yaklaşık 2,3 MB'tır.
- **Testler:** `db.rs`, `recurrence.rs`, `vault.rs` ve `backup.rs` içindeki birim testleri bellek içi SQLite ya da geçici klasördeki dosyalarla çalışır (`cargo test`).
- **Tarayıcı önizlemesi:** `dev/mock.js`, Rust komutlarını taklit eden ve verileri `localStorage`'da tutan sahte bir arka uçtur. Tauri bulunamazsa arayüz bunu yükler; böylece arayüz Rust derlemeden geliştirilebilir. Bu dosya kurulum paketine girmez.

## Kurulum (son kullanıcı)

### Windows

[Sürümler (Releases)](https://github.com/mdemirci10/RustTodo/releases/latest) sayfasından en son sürümün kurulum dosyasını (`Yapilacaklar_<sürüm>_x64-setup.exe`) indirip çalıştırın. Kurulum yönetici izni istemez; uygulama yalnızca o kullanıcı için kurulur. Başlat menüsünde **Yapılacaklar** klasörü oluşur.

- Güncelleme: Uygulamayı kapatıp yeni sürümün kurulum dosyasını çalıştırın. Kurulum eskisinin üzerine yapılır ve verileriniz korunur.
- Gereksinim: Windows 10 veya 11 (64 bit). Uygulama Microsoft Edge WebView2 kullanır; Windows 11'de zaten yüklüdür. Eksikse kurulum programı internetten indirip kurar.
- Kaldırma: *Ayarlar → Uygulamalar → Yüklü uygulamalar → Yapılacaklar → Kaldır*.

> **Not:** Kurulum dosyası kod imzalı olmadığı için Windows SmartScreen ilk çalıştırmada uyarı gösterebilir. *Ek bilgi → Yine de çalıştır* ile devam edebilirsiniz.

### macOS

[Sürümler (Releases)](https://github.com/mdemirci10/RustTodo/releases/latest) sayfasından Mac'inize uygun DMG dosyasını indirip açın ve **Yapılacaklar** simgesini **Applications** (Uygulamalar) klasörüne sürükleyin:

| Mac | Dosya |
|---|---|
| Apple Silicon (M serisi işlemcili Mac'ler ve MacBook Neo) | `Yapilacaklar_<sürüm>_aarch64.dmg` |
| Intel işlemcili Mac'ler | `Yapilacaklar_<sürüm>_universal.dmg` (her iki türde de çalışır, ama iki kat büyüktür) |

- Gereksinim: macOS 11 Big Sur veya sonrası.
- İlk açılış: Uygulama Apple tarafından onaylanmadığı (notarize edilmediği) için macOS ilk açılışta *"Yapılacaklar" açılamadı* uyarısı gösterir. Uyarıyı kapatın, *Sistem Ayarları → Gizlilik ve Güvenlik* bölümünün altındaki **Yine de Aç** düğmesine tıklayın ve onaylayın. Bu yalnızca bir kez gerekir. İsterseniz Terminal'de şu komutla da açılabilir hâle getirebilirsiniz:

  ```bash
  xattr -dr com.apple.quarantine /Applications/Yapılacaklar.app
  ```

- Bildirimler: İlk anımsatıcıda macOS bildirim izni isteyebilir. İzni sonradan *Sistem Ayarları → Bildirimler → Yapılacaklar* bölümünden değiştirebilirsiniz.
- Güncelleme: Uygulamadan çıkıp (`⌘Q`) yeni sürümü Uygulamalar klasörüne sürükleyin ve eskisinin yerine koyun. Verileriniz korunur.
- Kaldırma: Uygulamayı Uygulamalar klasöründen Çöp Sepeti'ne sürükleyin.

### Verilerin konumu

Veritabanı şu dosyadadır:

| Sistem | Konum |
|---|---|
| Windows | `%APPDATA%\tr.yerel.yapilacaklar\yapilacaklar.db` |
| macOS | `~/Library/Application Support/tr.yerel.yapilacaklar/yapilacaklar.db` |

Uygulamadaki *Ayarlar → Veri klasörünü aç* bağlantısı bu klasörü açar. Uygulamayı kaldırmak verilerinizi silmez.

### Yedek alma ve başka bir bilgisayara taşıma

1. *Ayarlar → Yedekleme → Yedek al* ile tüm verilerinizi tek bir dosyaya (ör. `Yapilacaklar-yedek-2026-12-19.db`) kaydedin. Dosyayı bir USB belleğe veya bulut klasörüne koyun.
2. Yeni bilgisayarda (ya da formattan sonra) uygulamayı kurun, *Ayarlar → Yedekleme → Geri yükle* ile bu dosyayı seçin ve onaylayın.

- Yedek dosyası Windows ile macOS arasında da taşınabilir.
- Geri yükleme o bilgisayardaki tüm verilerin yerine yedektekileri koyar. Önceki verilerin bir kopyası veri klasöründeki `yedekler` klasörüne kaydedilir.
- Parolalara erişmek için yedeği aldığınızdaki ana parola gerekir.
- Yedek dosyasında görevler ve ekler şifresizdir; dosyayı güvendiğiniz bir yerde saklayın.
- Eski sürümlerden kalan bir `yapilacaklar.db` dosyası da (uygulama kapalıyken kopyalanmışsa) yedek gibi geri yüklenebilir.

## Geliştirme

### Gereksinimler

- [Rust](https://rustup.rs/) (stable)
- Windows'ta: Visual Studio 2022 Build Tools, **C++ ile masaüstü geliştirme** iş yükü
- macOS'ta: Xcode komut satırı araçları (`xcode-select --install`)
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

`cargo tauri build` Windows'ta kurulum dosyasını `src-tauri\target\release\bundle\nsis\` altına üretir. macOS'ta platforma özel ayarlar `src-tauri/tauri.macos.conf.json`'dan okunur ve `.app` ile `.dmg` üretilir.

### macOS kurulum dosyası

Proje kökünde:

```bash
dev/build-macos.sh
```

Betik gerekli araçları denetler, Apple Silicon için derler ve DMG'yi `kurulum/Yapilacaklar_<sürüm>_aarch64.dmg` olarak kopyalar. Hem Apple Silicon hem Intel Mac'te çalışan tek bir paket (`Yapilacaklar_<sürüm>_universal.dmg`) için:

```bash
dev/build-macos.sh --universal
```

Paket geçici (ad-hoc) olarak imzalanır, Apple Developer hesabıyla imzalanıp notarize edilmez; bu yüzden indirilen DMG'de yukarıdaki ilk açılış adımı gerekir.

> **OneDrive kullanıyorsanız:** Derleme çıktısı birkaç GB tutar. Eşitlenmemesi için proje kökünde `.cargo\config.toml` oluşturup çıktıyı proje dışına yönlendirebilirsiniz (bu dosya kullanıcıya özel yol içerdiği için depoya eklenmez):
>
> ```toml
> [build]
> target-dir = "C:/Users/<kullanıcı>/.cargo-target/yapilacaklar"
> ```

### Arayüzü tarayıcıda önizleme

Rust derlemeden arayüz üzerinde çalışmak için `dev\serve.ps1` (macOS'ta `dev/serve.py`) küçük bir yerel sunucu başlatır (port 5178). Tauri yoksa arayüz `dev\mock.js` içindeki sahte arka ucu (tarayıcının `localStorage`'ı) kullanır:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File dev\serve.ps1
```

```bash
python3 dev/serve.py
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
  src/vault.rs        Parola kasası: anahtar türetme ve şifreleme (+ testler)
  src/backup.rs       Yedekleme ve geri yükleme (+ testler)
  src/macos_menu.rs   macOS'taki Türkçe uygulama menüsü
  tauri.conf.json     Pencere ve NSIS kurulum ayarları
  tauri.macos.conf.json, Info.plist   macOS paketleme (DMG) ayarları
ui/
  index.html, styles.css, app.js   Arayüz
  themes/*.svg                     Manzara arka planları
  fonts/simgeler.ttf               macOS için simge yazı tipi
dev/
  serve.ps1, serve.py, mock.js  Tarayıcı önizlemesi için sunucu ve sahte arka uç
  build-macos.sh      macOS kurulum dosyasını (DMG) üreten betik
  simgeler.py         ui/fonts/simgeler.ttf dosyasını üreten betik
  record_gifs.py      README'deki GIF'leri üreten betik
docs/gifs/            README'deki hareketli ekran görüntüleri
app-icon.svg          Uygulama simgesi kaynağı (cargo tauri icon app-icon.svg)
```

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile yayınlanmaktadır.

---

Bu proje Microsoft ile ilişkili değildir; "Microsoft To Do" adı ve logosu kullanılmamıştır.
