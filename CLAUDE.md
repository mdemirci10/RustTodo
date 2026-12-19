# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Projenin komutları, mimarisi ve kuralları tüm kodlama ajanları için ortak olarak AGENTS.md'de tutulur:

@AGENTS.md

## Claude Code'a özel

- Arayüz önizlemesi `.claude/launch.json` içinde `arayuz-onizleme` adıyla tanımlıdır (`dev/serve.ps1`, port 5178). Arayüzdeki değişiklikleri bununla tarayıcıda doğrulayın; önizleme `dev/mock.js`'deki örnek verilerle açılır.
- Gerçek uygulamayı (`cargo tauri dev` ya da kurulu sürüm) denerken kullanıcının gerçek veritabanını (`%APPDATA%\tr.yerel.yapilacaklar\`) kullandığını unutmayın; deneme verisi için önizlemeyi tercih edin.
