# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Projenin komutları, mimarisi ve kuralları tüm kodlama ajanları için ortak olarak AGENTS.md'de tutulur:

@AGENTS.md

## Claude Code'a özel

- Arayüz önizlemesi `.claude/launch.json` içinde Windows'ta `arayuz-onizleme` (`dev/serve.ps1`), macOS'ta `arayuz-onizleme-mac` (`dev/serve.py`) adıyla tanımlıdır (port 5178). Arayüzdeki değişiklikleri bununla tarayıcıda doğrulayın; önizleme `dev/mock.js`'deki örnek verilerle açılır. macOS'taki önizleme tarayıcısında Segoe yazı tipleri olmadığından simgeler `ui/fonts/simgeler.ttf`'ten gelir; renkli emojiler önizleme tarayıcısında çizilmeyebilir, gerçek uygulamada çizilir.
- Gerçek uygulamayı (`cargo tauri dev` ya da kurulu sürüm) denerken kullanıcının gerçek veritabanını (Windows: `%APPDATA%\tr.yerel.yapilacaklar\`, macOS: `~/Library/Application Support/tr.yerel.yapilacaklar/`) kullandığını unutmayın; deneme verisi için önizlemeyi tercih edin.
