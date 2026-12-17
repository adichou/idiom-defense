# -*- coding: utf-8 -*-
"""
V2.0 配置生成：gridAnchors.json（锚点求解）+ bosses.json（30 个 Boss）
路径：横向三折 + 竖向两折 S 形，圆角 90
"""
import json, math, os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = os.path.join(BASE, "config")

# ---------- 路径 ----------
WAYPOINTS = [(130, 200), (620, 200), (620, 470), (130, 470), (130, 710), (620, 710)]
EXIT = (620, 760)
R = 90  # 圆角半径


def build_path():
    """生成带圆角的等距采样点，返回 [(x,y,dirx,diry)]，dir 为切线单位向量"""
    pts = []
    seq = WAYPOINTS + [EXIT]
    # 直线段（不做圆角，圆角仅影响观感，不影响格位求解精度）
    for i in range(len(seq) - 1):
        x0, y0 = seq[i]
        x1, y1 = seq[i + 1]
        L = math.hypot(x1 - x0, y1 - y0)
        dx, dy = (x1 - x0) / L, (y1 - y0) / L
        steps = int(L / 4)
        for k in range(steps):
            t = k / steps
            pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, dx, dy))
    x0, y0 = seq[-2]
    x1, y1 = seq[-1]
    L = math.hypot(x1 - x0, y1 - y0)
    pts.append((x1, y1, (x1 - x0) / L, (y1 - y0) / L))
    return pts


PATH = build_path()
SEGS = [(WAYPOINTS[i], WAYPOINTS[i + 1]) for i in range(len(WAYPOINTS) - 1)] + [(WAYPOINTS[-1], EXIT)]


def dist_to_polyline(px, py):
    best = 1e9
    for (x0, y0), (x1, y1) in SEGS:
        vx, vy = x1 - x0, y1 - y0
        L2 = vx * vx + vy * vy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / L2))
        cx, cy = x0 + vx * t, y0 + vy * t
        best = min(best, math.hypot(px - cx, py - cy))
    return best


def total_len():
    return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in SEGS)


def s_at(px, py):
    """点到路径起点的行程距离（取最近投影点）"""
    best, best_s = 1e9, 0.0
    acc = 0.0
    for (x0, y0), (x1, y1) in SEGS:
        vx, vy = x1 - x0, y1 - y0
        L2 = vx * vx + vy * vy
        L = math.sqrt(L2)
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / L2))
        cx, cy = x0 + vx * t, y0 + vy * t
        d = math.hypot(px - cx, py - cy)
        if d < best:
            best, best_s = d, acc + L * t
        acc += L
    return best_s


TOTAL = total_len()

# ---------- 锚点求解 ----------
anchors = []
STEP = 6          # 采样步长（每 6*4=24px 取一个基准点）
DIST_MIN = 72     # 距路径最小距离
ANCHOR_GAP = 130  # 锚点互斥距离

for i in range(0, len(PATH), STEP):
    x, y, dx, dy = PATH[i]
    if y < 120 or y > 735:      # HUD / 手牌区禁放
        continue
    nx, ny = -dy, dx            # 法向量
    for d in (72, 84, 96, 108, 120):
        for side in (1, -1):
            cx = x + nx * d * side
            cy = y + ny * d * side
            if not (40 <= cx <= 710 and 110 <= cy <= 780):
                continue
            if cy < 120 or cy > 735:
                continue
            if dist_to_polyline(cx, cy) < DIST_MIN:
                continue
            if any(math.hypot(cx - a["x"], cy - a["y"]) < ANCHOR_GAP for a in anchors):
                continue
            anchors.append({"x": round(cx), "y": round(cy)})

# 计算 rangeCover（射程 280）
RANGE = 280
for a in anchors:
    lo, hi = 1.0, 0.0
    for i in range(0, len(PATH), 2):
        px, py, _, _ = PATH[i]
        if math.hypot(px - a["x"], py - a["y"]) <= RANGE:
            s = s_at(px, py) / TOTAL
            lo, hi = min(lo, s), max(hi, s)
    a["rangeCover"] = [round(max(0.0, lo), 3), round(min(1.0, hi), 3)]

anchors.sort(key=lambda a: (a["y"], a["x"]))
for idx, a in enumerate(anchors, 1):
    a["id"] = f"A{idx:02d}"

anchors_out = [{"id": a["id"], "x": a["x"], "y": a["y"],
                "pathProgress": round(s_at(a["x"], a["y"]) / TOTAL, 3),
                "rangeCover": a["rangeCover"]} for a in anchors]

# ---------- Boss ----------
BOSSES = [
    # (name, dynasty, tier, idiom, meaning, fact)
    ("卫懿公", "春秋·卫", 1, "玩物丧志", "沉迷于所喜爱的事物，因而消磨掉志气。", "爱鹤成癖，封鹤为大夫，狄人来攻时无人愿战。"),
    ("晋灵公", "春秋·晋", 1, "暴虐无道", "残暴狠毒，毫无道义。", "台上弹人取乐，因小事便重罚侍从。"),
    ("陈后主", "南朝·陈", 1, "玉树后庭花", "指亡国之音，也形容沉溺享乐。", "沉溺诗酒，隋军兵临城下时仍在歌舞。"),
    ("汉灵帝", "东汉", 1, "卖官鬻爵", "执政者出卖官职爵位以聚敛财物。", "公开标价卖官，三公九卿皆可出钱买。"),
    ("晋惠帝", "西晋", 1, "何不食肉糜", "身处高位者不了解民间疾苦。", "天下饥荒，却问百姓为何不吃肉粥。"),
    ("宋徽宗", "北宋", 1, "花石纲", "指统治者搜刮民财、劳民伤财的行径。", "搜刮奇石花木运往京城，终致靖康之变。"),
    ("李林甫", "唐", 2, "口蜜腹剑", "嘴上说得好听，心里却想着害人。", "表面和善，暗中构陷，人称口有蜜、腹有剑。"),
    ("杨国忠", "唐", 2, "炙手可热", "比喻气焰很盛，权势很大。", "仗外戚之势专权，成为安史之乱的导火索之一。"),
    ("蔡京", "北宋", 2, "六贼之首", "指祸国殃民的奸臣集团头目。", "被列为六贼之首，贪墨误国。"),
    ("童贯", "北宋", 2, "六贼之一", "同上，指把持朝政的奸佞。", "宦官掌兵二十年，虚报战功。"),
    ("贾似道", "南宋", 2, "粉饰太平", "掩盖社会动荡，伪装成太平景象。", "人称蟋蟀宰相，瞒报军情。"),
    ("和珅", "清", 2, "贪得无厌", "贪心永远没有满足的时候。", "抄家所得抵朝廷十余年岁入。"),
    ("张让", "东汉", 3, "十常侍乱政", "指宦官集团把持朝政、祸乱国家。", "宦官集团垄断朝政，激化矛盾，引发黄巾之乱。"),
    ("黄皓", "蜀汉", 3, "乐不思蜀", "在新环境中得到乐趣，不再想回原处。", "蒙蔽后主，排挤姜维，致蜀汉军政废弛。"),
    ("刘瑾", "明", 3, "立皇帝", "指权宦架空君主、独揽大权。", "人称立皇帝，专权敛财。"),
    ("王振", "明", 3, "土木堡之变", "指因决策失误导致的重大军事惨败。", "怂恿英宗亲征，致全军覆没、皇帝被俘。"),
    ("严嵩", "明", 3, "一手遮天", "倚仗权势，蒙蔽众人耳目。", "父子把持朝政二十年，陷害忠良。"),
    ("魏忠贤", "明", 3, "九千岁", "指权宦权势熏天、近乎君主。", "阉党遍布天下，生祠遍及州县。"),
    ("高俅", "北宋", 4, "逼上梁山", "被迫走投无路，只能铤而走险。", "恃宠营私，逼得林冲等人家破人亡。"),
    ("秦桧", "南宋", 4, "莫须有", "凭空捏造罪名。", "以莫须有三字构陷岳飞。"),
    ("安禄山", "唐", 4, "安史之乱", "指由地方势力叛乱引发的大规模战乱。", "起兵叛乱八年，唐由盛转衰。"),
    ("梁冀", "东汉", 4, "飞扬跋扈", "骄横放肆，目中无人。", "挟持朝政，接连废立，专权近二十年。"),
    ("周厉王", "西周", 4, "道路以目", "百姓不敢说话，只能以眼神示意。", "禁止议论国政，百姓路上以目示意。"),
    ("朱温", "唐末", 4, "篡唐自立", "指臣子夺取君位、改朝换代。", "夺权篡位，残害朝臣。"),
    ("来俊臣", "唐", 5, "请君入瓮", "用某人整治别人的办法来整治他自己。", "罗织罪名，编成《罗织经》，令百官噤声。"),
    ("隋炀帝", "隋", 5, "罄竹难书", "罪行多得写不完。", "滥用民力，三征高句丽，天下皆反。"),
    ("赵高", "秦", 5, "指鹿为马", "故意颠倒黑白，混淆是非。", "沙丘之变篡权，指鹿为马以清除异己。"),
    ("董卓", "东汉", 5, "倒行逆施", "违背常理，胡作非为。", "废立天子，焚毁洛阳，强迁都城。"),
    ("夏桀", "夏", 5, "荒淫无度", "放纵享乐，毫无节制。", "穷奢极欲，民怨沸腾，百姓宁与之同亡。"),
    ("商纣王", "商", 5, "酒池肉林", "形容生活极端奢侈腐化。", "拒谏饰非，滥用刑罚，终至众叛亲离。"),
]

SKILLS = {1: ["none"], 2: ["steal"], 3: ["hex"], 4: ["summon"]}
bosses_out = []
for i, (name, dyn, tier, idiom, meaning, fact) in enumerate(BOSSES, 1):
    if tier == 5:
        extra = ["steal", "summon", "hex"][(i - 25) % 3]
        skills = ["shield", extra]
    else:
        skills = SKILLS[tier]
    bosses_out.append({
        "id": f"B{i:02d}",
        "level": i,
        "name": name,
        "dynasty": dyn,
        "tier": tier,
        "idiom": idiom,
        "idiomMeaning": meaning,
        "fact": fact,
        "skills": skills,
        "hpMul": round(18.0 + (tier - 1), 1),
        "speedMul": 0.6,
        "baseHpPerSec": 0.5,
        "art": f"boss_{i:02d}",
    })

# ---------- 写出 ----------
json.dump(anchors_out, open(os.path.join(CFG, "gridAnchors.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=2)
json.dump(bosses_out, open(os.path.join(CFG, "bosses.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=2)

# ---------- 校验输出 ----------
print(f"路径总长 = {TOTAL:.0f} px（不含圆角增量）")
print(f"锚点数量 = {len(anchors_out)}")
print(f"{'ID':4s} {'x':>4s} {'y':>4s}  progress  rangeCover")
for a in anchors_out:
    print(f"{a['id']:4s} {a['x']:4d} {a['y']:4d}  {a.get('pathProgress',0):.3f}    {a['rangeCover']}")

def prog(a):
    return s_at(a['x'], a['y']) / TOTAL
front = [a for a in anchors_out if prog(a) < 0.33]
mid = [a for a in anchors_out if 0.33 <= prog(a) < 0.66]
back = [a for a in anchors_out if prog(a) >= 0.66]
print(f"\n三段分布：前 {len(front)} / 中 {len(mid)} / 后 {len(back)}")

mind = min(math.hypot(a['x'] - b['x'], a['y'] - b['y'])
           for i, a in enumerate(anchors_out) for b in anchors_out[i + 1:])
print(f"锚点最小间距 = {mind:.1f} px")

print(f"\nBoss 数量 = {len(bosses_out)}")
from collections import Counter
print("档位分布 =", dict(sorted(Counter(b['tier'] for b in bosses_out).items())))
print("技能组合 =", dict(Counter(str(b['skills']) for b in bosses_out)))
print("成语去重后 =", len(set(b['idiom'] for b in bosses_out)))
