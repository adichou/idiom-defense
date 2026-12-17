from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "assets" / "units" / "raw"
IND = ROOT / "assets" / "units" / "individual"
CONTACT = ROOT / "assets" / "units" / "contact"
FONT = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"

UNITS = [
    {
        "group": "A", "waves": "1-4",
        "small": {"id": "S01", "name": "斥候", "en": "Scout", "hp": 0.75, "speed": 1.33},
        "elite": {"id": "E01", "name": "山贼头目", "en": "Bandit Chief", "hp": 2.40, "speed": 1.06},
        "raw": "Mobile_tower_defense_game_char_2026-12-01T07-53-24.png",
    },
    {
        "group": "B", "waves": "5-8",
        "small": {"id": "S02", "name": "弓手", "en": "Archer", "hp": 0.88, "speed": 1.14},
        "elite": {"id": "E02", "name": "骠骑校尉", "en": "Cavalry Officer", "hp": 2.70, "speed": 0.94},
        "raw": "Mobile_tower_defense_game_char_2026-12-01T07-53-47.png",
    },
    {
        "group": "C", "waves": "9-12",
        "small": {"id": "S03", "name": "枪兵", "en": "Spearman", "hp": 1.00, "speed": 1.00},
        "elite": {"id": "E03", "name": "披甲将军", "en": "Armored General", "hp": 3.00, "speed": 0.85},
        "raw": "Mobile_tower_defense_game_char_2026-12-01T07-54-06.png",
    },
    {
        "group": "D", "waves": "13-16",
        "small": {"id": "S04", "name": "盾兵", "en": "Shield Soldier", "hp": 1.15, "speed": 0.87},
        "elite": {"id": "E04", "name": "玄甲统领", "en": "Dark Commander", "hp": 3.30, "speed": 0.77},
        "raw": "Mobile_tower_defense_game_char_2026-12-01T07-54-20.png",
    },
    {
        "group": "E", "waves": "17-20",
        "small": {"id": "S05", "name": "重甲兵", "en": "Heavy Infantry", "hp": 1.30, "speed": 0.77},
        "elite": {"id": "E05", "name": "铁甲巨兽", "en": "Iron Beast", "hp": 3.60, "speed": 0.71},
        "raw": "Mobile_tower_defense_game_char_2026-12-01T07-54-40.png",
    },
]


def remove_background(img):
    img = img.convert("RGBA")
    px = img.load()
    bg = px[2, 2][:3]
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dst = out.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, _ = px[x, y]
            dist = math.sqrt((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2)
            alpha = max(0.0, min(1.0, (dist - 10.0) / 28.0))
            if alpha > 0:
                dst[x, y] = (r, g, b, round(alpha * 255))
    return out


def trim_and_sprite(img, canvas=(512, 640), max_h=580):
    img = img.convert("RGBA")
    alpha = img.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        img = img.crop(bbox)
    scale = min(canvas[0] / img.width, max_h / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", canvas, (0, 0, 0, 0))
    out.alpha_composite(img, ((canvas[0] - img.width) // 2, canvas[1] - img.height - 8))
    return out


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def build_individuals():
    paths = {}
    for unit in UNITS:
        src = Image.open(RAW / unit["raw"]).convert("RGB")
        w, h = src.size
        for side, key in [(0, "small"), (1, "elite")]:
            half = src.crop((side * (w // 2), 0, (side + 1) * (w // 2), min(h, 930)))
            rgba = remove_background(half)
            sprite = trim_and_sprite(rgba)
            item = unit[key]
            out = IND / f"{item['id']}_{item['en'].lower().replace(' ', '_')}.png"
            sprite.save(out)
            paths[item["id"]] = out
            print(out.relative_to(ROOT))
    return paths


def paste_centered(base, sprite, box):
    x0, y0, x1, y1 = box
    scale = min((x1 - x0) / sprite.width, (y1 - y0) / sprite.height)
    img = sprite.resize((round(sprite.width * scale), round(sprite.height * scale)), Image.Resampling.LANCZOS)
    base.alpha_composite(img, (x0 + (x1 - x0 - img.width) // 2, y0 + (y1 - y0 - img.height) // 2))


def build_contact(paths):
    W, H = 1680, 1760
    bg = (247, 243, 234, 255)
    canvas = Image.new("RGBA", (W, H), bg)
    draw = ImageDraw.Draw(canvas)
    ink = (44, 44, 41, 255)
    muted = (95, 94, 90, 255)
    line = (211, 209, 199, 255)
    draw.text((60, 38), "敌军兵种设定总览", font=font(44, True), fill=ink)
    draw.text((60, 100), "5 种小兵 + 5 种精英 · 每波 9 小兵 + 1 精英 · V2.4.2", font=font(22), fill=muted)
    row_h = 300
    for i, unit in enumerate(UNITS):
        y = 155 + i * row_h
        if i % 2 == 0:
            draw.rounded_rectangle((40, y, W - 40, y + row_h - 16), radius=20, fill=(255, 255, 255, 190))
        small, elite = unit["small"], unit["elite"]
        paste_centered(canvas, Image.open(paths[small["id"]]), (55, y + 8, 245, y + 270))
        paste_centered(canvas, Image.open(paths[elite["id"]]), (260, y + 8, 450, y + 270))
        draw.text((480, y + 38), f"{small['id']}  {small['name']}", font=font(28, True), fill=ink)
        draw.text((480, y + 82), f"生命 ×{small['hp']:.2f}    速度 ×{small['speed']:.2f}", font=font(22), fill=muted)
        draw.text((860, y + 38), f"{elite['id']}  {elite['name']}", font=font(28, True), fill=ink)
        draw.text((860, y + 82), f"生命 ×{elite['hp']:.2f}    速度 ×{elite['speed']:.2f}", font=font(22), fill=muted)
        wave_units = 9 * small["hp"] + elite["hp"]
        draw.text((480, y + 150), f"第 {unit['waves']} 波", font=font(22), fill=ink)
        draw.text((480, y + 192), f"单波总血量 {wave_units:.2f} 单位", font=font(20), fill=muted)
        draw.line((450, y + 24, 450, y + 250), fill=line, width=1)
        draw.line((830, y + 24, 830, y + 250), fill=line, width=1)
    out = CONTACT / "兵种总览.png"
    canvas.convert("RGB").save(out, quality=95)
    print(out.relative_to(ROOT))


def build_wall(paths):
    W, H = 2000, 700
    canvas = Image.new("RGBA", (W, H), (247, 243, 234, 255))
    draw = ImageDraw.Draw(canvas)
    for i, unit in enumerate(UNITS):
        x = i * 400
        draw.text((x + 40, 28), f"{unit['group']} · 第 {unit['waves']} 波", font=font(24, True), fill=(44, 44, 41, 255))
        small, elite = unit["small"], unit["elite"]
        paste_centered(canvas, Image.open(paths[small["id"]]), (x + 20, 90, x + 190, 410))
        paste_centered(canvas, Image.open(paths[elite["id"]]), (x + 210, 90, x + 390, 410))
        draw.text((x + 45, 445), small["name"], font=font(25, True), fill=(44, 44, 41, 255))
        draw.text((x + 230, 445), elite["name"], font=font(25, True), fill=(44, 44, 41, 255))
        draw.text((x + 45, 488), f"×{small['hp']:.2f} / ×{small['speed']:.2f}", font=font(19), fill=(95, 94, 90, 255))
        draw.text((x + 230, 488), f"×{elite['hp']:.2f} / ×{elite['speed']:.2f}", font=font(19), fill=(95, 94, 90, 255))
        draw.line((x + 200, 70, x + 200, 900), fill=(211, 209, 199, 255), width=1)
    draw.line((0, 540, W, 540), fill=(211, 209, 199, 255), width=2)
    draw.text((700, 585), "生命 ×倍率 / 速度 ×倍率", font=font(34, True), fill=(44, 44, 41, 255))
    draw.text((590, 640), "血少跑得快，血多跑得慢；单怪击杀窗口保持一致", font=font(27), fill=(95, 94, 90, 255))
    out = CONTACT / "兵种角色墙.png"
    canvas.convert("RGB").save(out, quality=95)
    print(out.relative_to(ROOT))


def build_html(paths):
    cards = []
    for unit in UNITS:
        s, e = unit["small"], unit["elite"]
        cards.append(f"""
        <section class="unit-row">
          <div class="wave-tag">{unit['group']}<span>第 {unit['waves']} 波</span></div>
          <article class="unit-card">
            <img src="individual/{paths[s['id']].name}" alt="{s['name']}">
            <div class="unit-info"><div class="unit-id">{s['id']} · 小兵</div><h2>{s['name']}</h2>
            <div class="stats"><span>生命 <b>×{s['hp']:.2f}</b></span><span>速度 <b>×{s['speed']:.2f}</b></span></div>
            <div class="actual" data-unit="{s['id']}"></div></div>
          </article>
          <article class="unit-card elite">
            <img src="individual/{paths[e['id']].name}" alt="{e['name']}">
            <div class="unit-info"><div class="unit-id">{e['id']} · 精英</div><h2>{e['name']}</h2>
            <div class="stats"><span>生命 <b>×{e['hp']:.2f}</b></span><span>速度 <b>×{e['speed']:.2f}</b></span></div>
            <div class="actual" data-unit="{e['id']}"></div></div>
          </article>
        </section>""")
    units_js = []
    for unit in UNITS:
        for key in ["small", "elite"]:
            item = unit[key]
            units_js.append(f"'{item['id']}': {{hp:{item['hp']}, speed:{item['speed']}}}")
    html = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>敌军兵种图鉴 · V2.4.2</title>
<style>
:root{{--bg:#F7F3EA;--card:#FFFDF8;--ink:#2C2C2A;--muted:#5F5E5A;--line:#D3D1C7;--accent:#BA7517;--teal:#0F6E56;}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font-family:"Microsoft YaHei",sans-serif}}
main{{max-width:1120px;margin:0 auto;padding:40px 24px 64px}}header{{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:24px}}
h1{{font-size:30px;margin:0 0 8px}}header p{{margin:0;color:var(--muted);font-size:14px}}
.level-picker{{display:flex;gap:8px;align-items:center;font-size:14px;color:var(--muted)}}button{{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:8px 14px;cursor:pointer;font-size:14px}}button.active{{background:var(--ink);color:#fff;border-color:var(--ink)}}
.principle{{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin-bottom:24px;font-size:14px;line-height:1.8;color:var(--muted)}}
.principle b{{color:var(--ink)}}.unit-row{{display:grid;grid-template-columns:92px 1fr 1fr;gap:16px;align-items:stretch;margin-bottom:16px}}
.wave-tag{{display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:30px;font-weight:700;color:var(--accent)}}.wave-tag span{{font-size:12px;font-weight:400;color:var(--muted);margin-top:6px}}
.unit-card{{display:grid;grid-template-columns:150px 1fr;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 18px 12px 6px;min-height:190px}}
.unit-card.elite{{border-left:4px solid var(--accent)}}.unit-card img{{width:150px;height:180px;object-fit:contain}}
.unit-id{{font-size:12px;color:var(--muted);letter-spacing:1px}}h2{{font-size:23px;margin:6px 0 14px}}.stats{{display:flex;gap:14px;font-size:13px;color:var(--muted);flex-wrap:wrap}}.stats b{{color:var(--teal);font-size:16px}}
.actual{{font-size:12px;color:var(--muted);margin-top:14px;padding-top:10px;border-top:1px dashed var(--line)}}
footer{{margin-top:28px;font-size:12px;color:var(--muted);line-height:1.8}}code{{background:var(--card);padding:2px 5px;border-radius:4px}}
@media(max-width:760px){{.unit-row{{grid-template-columns:1fr}}.wave-tag{{flex-direction:row;justify-content:flex-start;gap:10px;font-size:20px}}.unit-card{{grid-template-columns:110px 1fr}}.unit-card img{{width:110px;height:145px}}h1{{font-size:24px}}}}
</style></head><body><main>
<header><div><h1>敌军兵种图鉴</h1><p>5 种小兵 + 5 种精英 · 每波 9 小兵 + 1 精英 · V2.4.2</p></div>
<div class="level-picker"><span>查看关卡</span><button class="active" data-level="1">1</button><button data-level="10">10</button><button data-level="20">20</button><button data-level="30">30</button></div></header>
<div class="principle"><b>数值原则：</b>小兵生命 ×0.75 → ×1.30，速度 ×1.33 → ×0.77；精英生命 ×2.40 → ×3.60，速度 ×1.06 → ×0.71。<b>生命倍率 × 速度倍率 ≈ 常数</b>，保证单个武将的击杀窗口不漂移；5 组单波总血量均值为 <b>12.14 单位</b>，仅比原基准 12 单位高 1.2%。</div>
{''.join(cards)}
<footer>实际生命 = round(baseHp(n) × 生命倍率)；实际速度 = round(monsterSpeed(n) × 速度倍率, 1)。<br>
baseHp(n) = round(125 × 1.066^(n−1))；monsterSpeed(n) = round(43 + 35 × (n−1)/29)。<code>config/units.json</code> 为唯一数据源。</footer>
</main><script>
const units={{{','.join(units_js)}}};
const buttons=document.querySelectorAll('[data-level]');
function update(level){{
  const baseHp=Math.round(125*Math.pow(1.066,level-1));
  const speed=Math.round(43+35*(level-1)/29);
  document.querySelectorAll('[data-unit]').forEach(el=>{{
    const u=units[el.dataset.unit];
    el.textContent=`第 ${{level}} 关：${{Math.round(baseHp*u.hp)}} 生命 · ${{(speed*u.speed).toFixed(1)}} px/s`;
  }});
  buttons.forEach(b=>b.classList.toggle('active',Number(b.dataset.level)===level));
}}
buttons.forEach(b=>b.addEventListener('click',()=>update(Number(b.dataset.level))));
update(1);
</script></body></html>"""
    out = ROOT / "assets" / "units" / "兵种图鉴.html"
    out.write_text(html, encoding="utf-8")
    print(out.relative_to(ROOT))


def main():
    IND.mkdir(parents=True, exist_ok=True)
    CONTACT.mkdir(parents=True, exist_ok=True)
    paths = build_individuals()
    build_contact(paths)
    build_wall(paths)
    build_html(paths)


if __name__ == "__main__":
    main()
