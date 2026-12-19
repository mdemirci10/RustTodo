"""ui/fonts/simgeler.ttf dosyasını üretir (yalnızca geliştirme).

Arayüz simgeleri Segoe Fluent Icons karakter kodlarıyla yazılır (app.js'teki
`G` nesnesi, index.html). Bu yazı tipi yalnızca Windows'ta bulunur. macOS'ta
simgelerin görünmesi için Microsoft'un açık kaynaklı Fluent UI System Icons
yazı tipinden (MIT lisansı) gereken simgeler alınıp aynı karakter kodlarına
yerleştirilir. styles.css bu dosyayı Segoe'den sonra yedek olarak kullanır.

app.js'e yeni bir Segoe simgesi eklerseniz aşağıdaki SIMGELER tablosuna da
karşılığını ekleyip betiği yeniden çalıştırın; yoksa o simge macOS'ta boş
görünür.

Gereksinimler: fontTools (`pip install fonttools`) ve
https://github.com/microsoft/fluentui-system-icons/tree/main/fonts içindeki
FluentSystemIcons-Regular.ttf/.json ile FluentSystemIcons-Filled.ttf/.json.

Kullanım: python3 dev/simgeler.py <fluent-fonts-klasörü>
"""

import json
import re
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "ui" / "fonts" / "simgeler.ttf"
FAMILY = "Yapilacaklar Simgeler"

# Segoe Fluent Icons kodu → Fluent UI System Icons adı. Simgeler çoğunlukla
# 11–18 px gösterildiğinden 16 px tasarımı tercih edilir; olmayanlarda 20 px.
SIMGELER = {
    0xE700: "navigation_16_regular",  # menu
    0xE706: "weather_sunny_16_regular",  # sun
    0xE70B: "note_16_regular",  # note
    0xE70D: "chevron_down_16_regular",  # chevDown
    0xE70E: "chevron_up_16_regular",  # chevUp
    0xE70F: "edit_16_regular",  # edit
    0xE710: "add_16_regular",  # add
    0xE711: "dismiss_16_regular",  # close
    0xE712: "more_horizontal_16_regular",  # more
    0xE713: "settings_16_regular",  # settings
    0xE721: "search_16_regular",  # search
    0xE723: "attach_16_regular",  # attach
    0xE72E: "lock_closed_16_regular",  # lock
    0xE734: "star_16_regular",  # star
    0xE735: "star_16_filled",  # starFill
    0xE73E: "checkmark_16_regular",  # check
    0xE749: "print_16_regular",  # print
    0xE74A: "arrow_up_16_regular",  # up
    0xE74D: "delete_16_regular",  # del
    0xE76B: "chevron_left_16_regular",  # chevLeft
    0xE76C: "chevron_right_16_regular",  # chevRight
    0xE774: "globe_16_regular",  # globe
    0xE77B: "person_16_regular",  # contact
    0xE787: "calendar_ltr_16_regular",  # calendar
    0xE80F: "home_16_regular",  # home
    0xE823: "clock_16_regular",  # clock
    0xE838: "folder_open_16_regular",  # folderOpen
    0xE890: "eye_16_regular",  # view
    0xE89F: "panel_right_contract_16_regular",  # paneClose
    0xE8A5: "document_16_regular",  # doc
    0xE8A9: "task_list_ltr_20_regular",  # all
    0xE8B1: "arrow_shuffle_16_regular",  # shuffle
    0xE8BF: "calendar_day_16_regular",  # calDay
    0xE8C0: "calendar_work_week_16_regular",  # calWeek
    0xE8C8: "copy_16_regular",  # copy
    0xE8CB: "arrow_sort_16_regular",  # sort
    0xE8D7: "key_16_regular",  # key
    0xE8DE: "folder_arrow_right_16_regular",  # moveTo
    0xE8EC: "tag_16_regular",  # tag
    0xE8EE: "arrow_repeat_all_16_regular",  # repeat
    0xE8FD: "text_bullet_list_ltr_16_regular",  # list
    0xE930: "checkmark_circle_16_regular",  # completed
    0xE946: "info_16_regular",  # info
    0xEA80: "lightbulb_16_regular",  # bulb
    0xEA8F: "alert_16_regular",  # bell
    0xED1A: "eye_off_16_regular",  # hide
    0xF168: "group_list_20_regular",  # group
    0xF169: "text_bullet_list_dismiss_20_regular",  # ungroup
}


class Kaynak:
    """Bir Fluent yazı tipi ve ad → karakter kodu eşlemesi."""

    def __init__(self, folder: Path, style: str):
        self.font = TTFont(folder / f"FluentSystemIcons-{style}.ttf")
        self.names = json.loads((folder / f"FluentSystemIcons-{style}.json").read_text("utf-8"))
        self.cmap = self.font.getBestCmap()
        self.glyphs = self.font.getGlyphSet()
        self.upm = self.font["head"].unitsPerEm

    def glyph(self, name: str):
        code = self.names.get(f"ic_fluent_{name}")
        if code is None:
            sys.exit(f"Fluent yazı tipinde bulunamadı: {name}")
        return self.glyphs[self.cmap[code]]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    kaynak = {s: Kaynak(folder, s) for s in ("Regular", "Filled")}
    upm = kaynak["Regular"].upm
    assert kaynak["Filled"].upm == upm, "Regular ve Filled yazı tiplerinin birimi farklı"

    order = [".notdef"]
    glyphs = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (upm, 0)}
    cmap = {}
    for code, name in sorted(SIMGELER.items()):
        style = "Filled" if name.endswith("_filled") else "Regular"
        rec = DecomposingRecordingPen(kaynak[style].glyphs)
        kaynak[style].glyph(name).draw(rec)
        pen = TTGlyphPen(None)
        rec.replay(pen)
        gname = f"uni{code:04X}"
        order.append(gname)
        glyphs[gname] = pen.glyph()
        metrics[gname] = (upm, 0)  # lsb aşağıda yeniden hesaplanır
        cmap[code] = gname

    fb = FontBuilder(upm, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    fb.setupHorizontalMetrics(
        {n: (w, getattr(glyf[n], "xMin", 0)) for n, (w, _) in metrics.items()}
    )
    # Simge kutusu yazı tipi birimini tam doldurur (0..upm); line-height: 1
    # olan .ic öğesinde simge satırın tam ortasına oturur.
    fb.setupHorizontalHeader(ascent=upm, descent=0)
    fb.setupOS2(
        version=4,
        sTypoAscender=upm,
        sTypoDescender=0,
        sTypoLineGap=0,
        usWinAscent=upm,
        usWinDescent=0,
        fsSelection=0x40 | 0x80,  # REGULAR | USE_TYPO_METRICS
        achVendID="NONE",
    )
    fb.setupNameTable(
        {
            "familyName": FAMILY,
            "styleName": "Regular",
            "uniqueFontIdentifier": f"{FAMILY} Regular",
            "fullName": f"{FAMILY} Regular",
            "psName": "YapilacaklarSimgeler-Regular",
            "version": "Version 1.0",
            "copyright": "Copyright (c) 2020 Microsoft Corporation",
            "description": "Fluent UI System Icons (MIT) alt kümesi; Segoe Fluent Icons karakter kodlarıyla.",
            "licenseDescription": "MIT License - https://github.com/microsoft/fluentui-system-icons/blob/main/LICENSE",
        }
    )
    fb.setupPost()
    fb.font["head"].fontRevision = 1.0
    fb.font["head"].created = fb.font["head"].modified = 0  # tekrarlanabilir çıktı

    OUT.parent.mkdir(parents=True, exist_ok=True)
    fb.save(str(OUT))
    print(f"{OUT.relative_to(ROOT)}: {len(cmap)} simge, {OUT.stat().st_size} bayt")

    # app.js / index.html içindeki her Segoe kodunun karşılığı olmalı.
    used = set()
    for f in ("ui/app.js", "ui/index.html"):
        text = (ROOT / f).read_text("utf-8")
        used |= {int(h, 16) for h in re.findall(r"\\u([EF][0-9A-Fa-f]{3})", text)}
        used |= {int(h, 16) for h in re.findall(r"&#x([EF][0-9A-Fa-f]{3});", text)}
    used = {c for c in used if 0xE000 <= c <= 0xF8FF}  # özel kullanım alanı
    eksik = sorted(used - set(SIMGELER))
    if eksik:
        sys.exit("Karşılığı olmayan simgeler: " + ", ".join(f"U+{c:04X}" for c in eksik))


if __name__ == "__main__":
    main()
