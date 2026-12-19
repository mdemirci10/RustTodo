//! macOS uygulama menüsü (yalnızca macOS'ta derlenir).
//!
//! macOS'ta Kes/Kopyala/Yapıştır/Geri al gibi kısayollar menüdeki öğeler
//! üzerinden çalışır; menü olmazsa metin kutularında ⌘C/⌘V çalışmaz. Tauri'nin
//! varsayılan menüsü İngilizce olduğundan aynı öğeler burada Türkçe adlarla
//! kurulur. Uygulamanın kendi kısayolları (⌘N, ⌘F…) menüye eklenmez; onları
//! arayüz (`app.js`, `onGlobalKey`) yakalar. Bu yüzden menüye o tuşlara bağlı
//! yeni bir öğe eklemeyin, yoksa tuş arayüze ulaşmaz.

use tauri::menu::{AboutMetadata, Menu, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Runtime};

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let info = app.package_info();
    let about = AboutMetadata {
        name: Some(info.name.clone()),
        version: Some(info.version.to_string()),
        copyright: app.config().bundle.copyright.clone(),
        ..Default::default()
    };
    let sep = || PredefinedMenuItem::separator(app);

    let app_menu = Submenu::with_items(
        app,
        &info.name,
        true,
        &[
            &PredefinedMenuItem::about(app, Some("Yapılacaklar Hakkında"), Some(about))?,
            &sep()?,
            &PredefinedMenuItem::services(app, Some("Servisler"))?,
            &sep()?,
            &PredefinedMenuItem::hide(app, Some("Yapılacaklar'ı Gizle"))?,
            &PredefinedMenuItem::hide_others(app, Some("Diğerlerini Gizle"))?,
            &PredefinedMenuItem::show_all(app, Some("Tümünü Göster"))?,
            &sep()?,
            &PredefinedMenuItem::quit(app, Some("Yapılacaklar'dan Çık"))?,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "Düzen",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("Geri Al"))?,
            &PredefinedMenuItem::redo(app, Some("Yinele"))?,
            &sep()?,
            &PredefinedMenuItem::cut(app, Some("Kes"))?,
            &PredefinedMenuItem::copy(app, Some("Kopyala"))?,
            &PredefinedMenuItem::paste(app, Some("Yapıştır"))?,
            &PredefinedMenuItem::select_all(app, Some("Tümünü Seç"))?,
        ],
    )?;

    let view_menu = Submenu::with_items(
        app,
        "Görüntü",
        true,
        &[&PredefinedMenuItem::fullscreen(app, Some("Tam Ekrana Geç"))?],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "Pencere",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("Simge Durumuna Küçült"))?,
            &PredefinedMenuItem::maximize(app, Some("Büyüt"))?,
            &sep()?,
            &PredefinedMenuItem::close_window(app, Some("Pencereyi Kapat"))?,
        ],
    )?;

    Menu::with_items(app, &[&app_menu, &edit_menu, &view_menu, &window_menu])
}
