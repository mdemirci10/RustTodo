"""README'deki hareketli ekran görüntülerini (docs/gifs/*.gif) üretir.

Arayüzü tarayıcı önizlemesinde (dev/serve.ps1 + dev/mock.js içindeki örnek veriler) Microsoft Edge
ile otomatik sürer, CDP screencast ile kareleri yakalar ve ffmpeg ile GIF'e çevirir.

Gereksinimler: Python 3.10+, Microsoft Edge ve
    pip install playwright imageio-ffmpeg
(Playwright'ın kendi tarayıcılarını indirmeye gerek yoktur; yüklü Edge kullanılır.)

Kullanım (önce dev/serve.ps1 çalışıyor olmalı):
    python dev/record_gifs.py                      # tüm sahneler
    python dev/record_gifs.py 03-temalar           # yalnızca seçilen sahneler
"""
import asyncio
import base64
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import imageio_ffmpeg
from playwright.async_api import async_playwright

URL = "http://localhost:5178/ui/index.html"
OUT = Path(__file__).resolve().parent.parent / "docs" / "gifs"
WORK = Path(tempfile.gettempdir()) / "yapilacaklar-gif-kareleri"
ONLY = set(sys.argv[1:])
W, H = 1240, 800
GIF_WIDTH = 960
FPS = 15
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Görünür fare imleci, tıklama halkası ve sürükleme sırasında görev "hayaleti".
CURSOR_JS = r"""
(() => {
  const install = () => {
    if (document.getElementById('__cur')) return;
    const st = document.createElement('style');
    st.textContent = `
      #__cur{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)}
      #__cur svg{display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.45))}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;
        background:rgba(37,100,207,.28);border:2px solid rgba(37,100,207,.75);animation:__rip .45s ease-out forwards}
      @keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.15);opacity:0}}
      #__ghost{position:fixed;left:0;top:0;z-index:2147483645;pointer-events:none;padding:8px 14px;border-radius:6px;
        background:rgba(255,255,255,.95);color:#222;font:14px 'Segoe UI Variable Text','Segoe UI',sans-serif;
        box-shadow:0 4px 14px rgba(0,0,0,.25);white-space:nowrap;opacity:.92}`;
    document.head.appendChild(st);
    const c = document.createElement('div');
    c.id = '__cur';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.2 14.2 L10 20.3 L12.8 19.1 L10.1 13.1 L15.8 13.1 Z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    let ghost = null;
    const pos = (e) => {
      if (!e.clientX && !e.clientY) return;
      c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`;
      if (ghost) ghost.style.transform = `translate(${e.clientX + 14}px,${e.clientY + 10}px)`;
    };
    addEventListener('mousemove', pos, true);
    addEventListener('dragover', pos, true);
    addEventListener('drag', pos, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = '__rip';
      r.style.left = e.clientX + 'px';
      r.style.top = e.clientY + 'px';
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 500);
    }, true);
    addEventListener('dragstart', (e) => {
      const t = e.target.closest && e.target.closest('.task');
      if (!t) return;
      ghost = document.createElement('div');
      ghost.id = '__ghost';
      ghost.textContent = t.querySelector('.task-title')?.textContent || '';
      document.body.appendChild(ghost);
      pos(e);
    }, true);
    const end = () => { if (ghost) { ghost.remove(); ghost = null; } };
    addEventListener('dragend', end, true);
    addEventListener('drop', () => setTimeout(end, 0), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
"""


class Rec:
    def __init__(self, page, client, name):
        self.page, self.client, self.name = page, client, name
        self.dir = WORK / name
        shutil.rmtree(self.dir, ignore_errors=True)
        self.dir.mkdir(parents=True)
        self.frames = []  # (zaman damgası, alındığı an, dosya)
        self.mouse = (W * 0.62, H * 0.55)

    def _on_frame(self, p):
        ts = p.get("metadata", {}).get("timestamp") or time.time()
        path = self.dir / f"{len(self.frames):05d}.png"
        path.write_bytes(base64.b64decode(p["data"]))
        self.frames.append((ts, time.time(), path))
        asyncio.ensure_future(self.client.send("Page.screencastFrameAck", {"sessionId": p["sessionId"]}))

    async def start(self):
        await self.page.mouse.move(*self.mouse)
        await asyncio.sleep(0.4)
        self.client.on("Page.screencastFrame", self._on_frame)
        await self.client.send("Page.startScreencast", {"format": "png", "everyNthFrame": 1})
        # İlk kareyi zorla (ekran durağansa screencast kare göndermeyebilir).
        await self.page.evaluate("document.body.style.outline='0px solid transparent'")
        await asyncio.sleep(0.3)

    async def stop(self):
        self.stop_wall = time.time()
        await self.client.send("Page.stopScreencast")

    async def hold(self, s):
        await asyncio.sleep(s)

    async def move(self, x, y, dur=0.5):
        x0, y0 = self.mouse
        n = max(8, int(dur * 60))
        for i in range(1, n + 1):
            t = i / n
            e = t * t * (3 - 2 * t)
            await self.page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e)
            await asyncio.sleep(dur / n)
        self.mouse = (x, y)

    async def point(self, loc, fx=0.5, fy=0.5):
        await loc.wait_for(state="visible", timeout=5000)
        b = await loc.bounding_box()
        return b["x"] + b["width"] * fx, b["y"] + b["height"] * fy

    async def click(self, loc, dur=0.5, fx=0.5, fy=0.5, pause=0.12):
        x, y = await self.point(loc, fx, fy)
        await self.move(x, y, dur)
        await asyncio.sleep(pause)
        await self.page.mouse.click(x, y)

    async def drag(self, src, dst, dur=1.1, fy=0.5):
        x, y = await self.point(src, 0.3)
        await self.move(x, y, 0.5)
        await asyncio.sleep(0.15)
        await self.page.mouse.down()
        await self.move(x + 6, y + 4, 0.15)
        tx, ty = await self.point(dst, 0.35, fy)
        await self.move(tx, ty, dur)
        await asyncio.sleep(0.35)
        await self.page.mouse.up()

    def build_gif(self, out):
        frames = self.frames
        if not frames:
            raise RuntimeError(f"{self.name}: hiç kare yakalanmadı")
        lines = []
        for i, (ts, _, path) in enumerate(frames):
            if i + 1 < len(frames):
                dur = frames[i + 1][0] - ts
            else:
                dur = max(0.5, self.stop_wall - frames[-1][1])
            lines.append(f"file '{path.as_posix()}'\nduration {max(dur, 0.001):.4f}")
        lines.append(f"file '{frames[-1][2].as_posix()}'")
        lst = self.dir / "list.txt"
        lst.write_text("\n".join(lines), encoding="utf-8")
        vf = (
            f"fps={FPS},scale={GIF_WIDTH}:-1:flags=lanczos,split[a][b];"
            "[a]palettegen=max_colors=256:stats_mode=full[p];"
            "[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"
        )
        subprocess.run(
            [FFMPEG, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-vf", vf, "-loop", "0", str(out)],
            check=True,
        )
        total = sum(
            (frames[i + 1][0] - frames[i][0]) for i in range(len(frames) - 1)
        )
        print(f"{out.name}: {len(frames)} kare, ~{total:.1f} sn, {out.stat().st_size / 1024:.0f} KB")


# ---------------------------------------------------------------- sahneler

def nav(p, name):
    return p.locator("#nav").get_by_text(name, exact=True)


async def scene_listeler(r):
    p = r.page
    await r.hold(1.0)
    for name, hold in [("Önemli", 1.3), ("Planlanan", 1.7), ("Market", 1.3), ("Ev", 1.2), ("Proje Atlas", 1.3)]:
        await r.click(nav(p, name), dur=0.45)
        await r.hold(hold)
    grp = p.locator(".nav-group-head", has_text="İş")
    await r.click(grp, dur=0.4)
    await r.hold(0.8)
    await r.click(grp, dur=0.2)
    await r.hold(0.8)
    await r.click(nav(p, "Günüm"), dur=0.6)
    await r.hold(1.4)


async def scene_gorev(r):
    p = r.page
    await r.hold(0.8)
    await r.click(p.locator("#addInput"), dur=0.6, fx=0.2)
    await r.hold(0.3)
    await p.keyboard.type("Kitap kulübü için kitap seç", delay=55)
    await r.hold(0.5)
    await p.keyboard.press("Enter")
    await r.hold(0.9)
    task = p.locator("#taskList .task", has_text="Kitap kulübü için kitap seç").first
    await r.click(task.locator(".star"), dur=0.6)
    await r.hold(1.0)
    task = p.locator("#taskList .task", has_text="Kitap kulübü için kitap seç").first
    await r.click(task.locator(".task-title"), dur=0.6, fx=0.3)
    await r.hold(1.0)
    panel = p.locator("#panel")
    await r.click(panel.locator(".add-step-input"), dur=0.5, fx=0.2)
    await p.keyboard.type("Üç aday kitap belirle", delay=45)
    await p.keyboard.press("Enter")
    await r.hold(0.4)
    await p.keyboard.type("Grupla oylamaya aç", delay=45)
    await p.keyboard.press("Enter")
    await r.hold(0.7)
    await r.click(panel.locator('.d-row[data-act="due"]'), dur=0.5, fx=0.3)
    await r.hold(0.6)
    await r.click(p.locator("#menuLayer").get_by_text("Yarın", exact=True), dur=0.4)
    await r.hold(0.8)
    await r.click(panel.locator(".note-input"), dur=0.5, fx=0.3, fy=0.3)
    await p.keyboard.type("Toplantı ayın son cuması.", delay=40)
    await r.hold(1.0)
    await r.click(panel.locator('.p-footer [data-act="close"]'), dur=0.6)
    await r.hold(0.8)
    t2 = p.locator("#taskList .task", has_text="Sabah koşusu").first
    await r.click(t2.locator(".check"), dur=0.6)
    await r.hold(1.0)
    await r.move(W * 0.66, H * 0.66, 0.6)
    await r.hold(1.2)


async def scene_tema(r):
    p = r.page
    await r.hold(0.6)
    await r.click(nav(p, "Market"), dur=0.5)
    await r.hold(0.9)
    await r.click(p.locator("#btnListMenu"), dur=0.6)
    await r.hold(0.7)
    # İmleç menünün solundan dolaşsın; "Sıralama ölçütü" alt menüsü açılmasın.
    mb = await p.locator("#menuLayer .menu").first.bounding_box()
    sx, sy = await r.point(p.locator('.tp-sw[data-theme-key="photo-lake"]'))
    await r.move(mb["x"] - 28, r.mouse[1], 0.25)
    await r.move(mb["x"] - 28, sy, 0.35)
    for k in ["photo-lake", "photo-forest", "photo-night", "pink"]:
        await r.click(p.locator(f'.tp-sw[data-theme-key="{k}"]'), dur=0.35)
        await r.hold(0.9)
    await p.keyboard.press("Escape")
    await r.hold(0.6)
    await r.click(p.locator("#btnSettings"), dur=0.6)
    await r.hold(0.9)
    await r.click(p.locator("#panel").get_by_text("Koyu tema", exact=True), dur=0.6)
    await r.hold(1.3)
    await r.click(p.locator('#panel .p-head-row [data-act="close"]'), dur=0.5)
    await r.hold(0.6)
    await r.click(nav(p, "Günüm"), dur=0.6)
    await r.hold(1.1)
    await r.click(nav(p, "Planlanan"), dur=0.4)
    await r.hold(1.5)


async def scene_arama(r):
    p = r.page
    await r.hold(0.6)
    await r.click(p.locator("#searchInput"), dur=0.6, fx=0.3)
    await p.keyboard.type("süt", delay=140)
    await r.hold(1.5)
    await p.keyboard.press("Control+A")
    await p.keyboard.type("DİŞ", delay=160)
    await r.hold(1.5)
    await p.keyboard.press("Escape")
    await r.hold(0.8)
    await r.click(nav(p, "Günüm"), dur=0.5)
    await r.hold(0.6)
    # Önce yıldızsız iki görevin sırasını değiştir, sonra birini "Önemli"ye bırak.
    src = p.locator("#taskList .task", has_text="Süt, ekmek, yumurta").first.locator(".task-title")
    dst = p.locator("#taskList .task", has_text="Sabah koşusu").first
    await r.drag(src, dst, dur=0.7, fy=0.2)
    await r.hold(1.1)
    src = p.locator("#taskList .task", has_text="Sabah koşusu").first.locator(".task-title")
    await r.drag(src, nav(p, "Önemli"))
    await r.hold(1.0)
    await r.move(W * 0.66, H * 0.62, 0.6)
    await r.hold(1.2)


SCENES = [
    ("01-listeler", scene_listeler),
    ("02-gorev-ayrintilari", scene_gorev),
    ("03-temalar", scene_tema),
    ("04-arama-surukle-birak", scene_arama),
]


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="msedge", headless=True)
        for name, fn in SCENES:
            if ONLY and name not in ONLY:
                continue
            ctx = await browser.new_context(
                viewport={"width": W, "height": H},
                device_scale_factor=1,
                locale="tr-TR",
                timezone_id="Europe/Istanbul",
                color_scheme="light",
            )
            await ctx.add_init_script(CURSOR_JS)
            page = await ctx.new_page()
            await page.goto(URL)
            await page.wait_for_selector("#taskList .task")
            await page.wait_for_timeout(800)
            client = await ctx.new_cdp_session(page)
            r = Rec(page, client, name)
            await r.start()
            try:
                await fn(r)
            finally:
                await r.stop()
            await asyncio.sleep(0.3)
            r.build_gif(OUT / f"{name}.gif")
            await ctx.close()
        await browser.close()


asyncio.run(main())
