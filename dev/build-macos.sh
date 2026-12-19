#!/bin/bash
# Yapılacaklar'ın macOS kurulum dosyasını (.dmg) üretir.
#
# Kullanım (proje kökünden):
#   dev/build-macos.sh              Apple Silicon (M1/M2/M3/M4…) için
#   dev/build-macos.sh --universal  Apple Silicon + Intel Mac için tek paket
#
# Çıktı: kurulum/Yapilacaklar_<sürüm>_<mimari>.dmg (kurulum/ git'e girmez; ad, GitHub
# Releases'teki Windows dosyası gibi ASCII yazılır)
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"

case "${1:-}" in
  "") TARGET="aarch64-apple-darwin"; ARCH="aarch64"; NEED=(aarch64-apple-darwin) ;;
  --universal) TARGET="universal-apple-darwin"; ARCH="universal"; NEED=(aarch64-apple-darwin x86_64-apple-darwin) ;;
  *) echo "Bilinmeyen seçenek: $1 (yalnızca --universal kullanılabilir)" >&2; exit 2 ;;
esac

hata() { echo "Hata: $*" >&2; exit 1; }

[[ "$(uname -s)" == "Darwin" ]] || hata "Bu betik yalnızca macOS'ta çalışır."
xcode-select -p >/dev/null 2>&1 \
  || hata "Xcode komut satırı araçları yok. Kurmak için: xcode-select --install"
command -v cargo >/dev/null 2>&1 \
  || hata "Rust bulunamadı. Kurmak için: https://rustup.rs"
cargo tauri --version >/dev/null 2>&1 \
  || hata "Tauri CLI bulunamadı. Kurmak için: cargo install tauri-cli --version \"^2\" --locked"

if command -v rustup >/dev/null 2>&1; then
  installed="$(rustup target list --installed)"
  for t in "${NEED[@]}"; do
    if ! grep -qx "$t" <<<"$installed"; then
      echo "Rust hedefi ekleniyor: $t"
      rustup target add "$t"
    fi
  done
fi

cd "$ROOT/src-tauri"
echo "Derleniyor ($TARGET)…"
cargo tauri build --target "$TARGET"

# Derleme çıktısı .cargo/config.toml ile başka bir klasöre taşınmış olabilir.
TARGET_DIR="$(cargo metadata --format-version 1 --no-deps | sed -E 's/.*"target_directory":"([^"]*)".*/\1/')"
BUNDLE="$TARGET_DIR/$TARGET/release/bundle"
VERSION="$(sed -nE 's/^version = "([^"]+)"/\1/p' Cargo.toml | head -n1)"
DMG="$(ls -t "$BUNDLE"/dmg/*.dmg 2>/dev/null | head -n1 || true)"
[[ -n "$DMG" ]] || hata "DMG dosyası bulunamadı: $BUNDLE/dmg/"

mkdir -p "$ROOT/kurulum"
OUT="$ROOT/kurulum/Yapilacaklar_${VERSION}_${ARCH}.dmg"
cp -f "$DMG" "$OUT"
echo
echo "Hazır: $OUT"
echo "Uygulama paketi: $BUNDLE/macos/"
