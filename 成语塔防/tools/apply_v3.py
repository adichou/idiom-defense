#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
V3 改造：20 人名册 + 关羽动态星级 + 词库按中小学课标清理
幂等：重复运行结果一致
"""
import json, os, shutil, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = os.path.join(BASE, "config")

# ---------------- 1. 名册 ----------------
KEEP = [
    "G_GUANYU", "G_XIANGYU", "G_ZHUGELIANG",                    # 5★
    "G_YUEFEI", "G_ZHAOYUN", "G_ZHANGFEI", "G_LVBU",
    "G_CAOCAO", "G_HANXIN", "G_ZHANGLIANG",                     # 4★
    "G_ZHOYU", "G_SUNBIN", "G_LIANPO", "G_HUANGZHONG",
    "G_LVMENG", "G_HUOQUBING", "G_WUZIXU",                      # 3★
    "G_LUXUN", "G_JINGKE", "G_HUAMULAN",                        # 2★
]

STAR_OVERRIDE = {
    # id: (star, unlockLevel)
    "G_GUANYU":     (5,  1),   # 动态：实际星级由 starCurve 决定
    "G_XIANGYU":    (5, 23),
    "G_ZHUGELIANG": (5, 25),
    "G_YUEFEI":     (4, 16),
    "G_ZHAOYUN":    (4, 17),
    "G_ZHANGFEI":   (4, 18),
    "G_LVBU":       (4, 19),
    "G_CAOCAO":     (4, 20),
    "G_HANXIN":     (4, 21),
    "G_ZHANGLIANG": (4, 22),
    "G_ZHOYU":      (3,  6),
    "G_SUNBIN":     (3,  8),
    "G_LIANPO":     (3,  9),
    "G_HUANGZHONG": (3, 10),
    "G_LVMENG":     (3, 11),
    "G_HUOQUBING":  (3, 12),
    "G_WUZIXU":     (3, 13),
    "G_LUXUN":      (2,  2),
    "G_JINGKE":     (2,  4),
    "G_HUAMULAN":   (2,  5),
}

# 星级属性表（与文档 4.4 一致）
STAR_TABLE = {
    5: dict(baseAtk=100, baseCritRate=0.06, baseAtkSpeed=1.10, rangeCharge=280, rangeSpell=320),
    4: dict(baseAtk=80,  baseCritRate=0.05, baseAtkSpeed=1.15, rangeCharge=270, rangeSpell=310),
    3: dict(baseAtk=60,  baseCritRate=0.05, baseAtkSpeed=1.20, rangeCharge=265, rangeSpell=305),
    2: dict(baseAtk=40,  baseCritRate=0.04, baseAtkSpeed=1.22, rangeCharge=260, rangeSpell=300),
}

# ---------------- 2. 新增武将 ----------------
ADD_GENERALS = [
    dict(id="G_ZHANGLIANG", name="张良", star=4, camp="楚汉",
         attackType="spell", projectileType="spell",
         desc="运筹帷幄之中，决胜千里之外。功成之后从赤松子游。"),
    dict(id="G_LVMENG", name="吕蒙", star=3, camp="三国",
         attackType="spell", projectileType="spell",
         desc="吴下阿蒙，士别三日当刮目相看。白衣渡江取荆州。"),
    dict(id="G_HUAMULAN", name="花木兰", star=2, camp="北朝",
         attackType="charge", projectileType="melee",
         desc="替父从军，万里赴戎机。策勋十二转，赏赐百千强。"),
]

# ---------------- 3. 要剔除的词条 ----------------
REMOVE_WORDS = {
    # 长达 7 字以上，拼词槽负担过重且非严格成语
    "挟天子以令诸侯", "赔了夫人又折兵", "风萧萧兮易水寒",
    "万事俱备只欠东风", "成也萧何败也萧何", "桃李不言下自成蹊",
    "匈奴未灭何以家为",
    # 战役名 / 地名 + 之战，不是成语
    "长平之战", "夷陵之战", "潼关之战", "马陵之战",
    "定军之战", "龙城之战", "漠北之战", "七战七捷",
    # 评书语 / 纯专名短语
    "日抢三关", "夜夺八寨", "三鞭换两锏", "秦琼敬德",
    "燕人张飞", "书生拜将", "西凉铁骑", "张辽止啼",
    "威震逍遥津", "八百破十万", "射石饮羽", "割须弃袍",
    # 无专属典故的泛化词，教育呈现上会误导
    "义薄云天", "有勇无谋", "常胜将军", "战无不胜",
    "百战百胜", "全军覆没", "两肋插刀", "名震江东",
}

# ---------------- 4. 新增词条 ----------------
ADD_IDIOMS = [
    # 张良
    dict(id="ZL01", word="运筹帷幄", difficulty=1, generalId="G_ZHANGLIANG",
         pinyin="yùn chóu wéi wò",
         meaning="在后方帐幕中谋划策略，决定千里之外的胜负。",
         source="《史记·高祖本纪》"),
    dict(id="ZL02", word="孺子可教", difficulty=1, generalId="G_ZHANGLIANG",
         pinyin="rú zǐ kě jiào",
         meaning="年轻人有出息，可以造就。",
         source="《史记·留侯世家》"),
    dict(id="ZL03", word="借箸代筹", difficulty=3, generalId="G_ZHANGLIANG",
         pinyin="jiè zhù dài chóu",
         meaning="借筷子比划形势来谋划。指代人出谋划策。",
         source="《史记·留侯世家》"),
    dict(id="ZL04", word="功成身退", difficulty=1, generalId="G_ZHANGLIANG",
         pinyin="gōng chéng shēn tuì",
         meaning="功业建成后主动退隐，不贪恋权位。",
         source="《老子》第九章，张良为典型"),
    # 吕蒙
    dict(id="LM01", word="吴下阿蒙", difficulty=1, generalId="G_LVMENG",
         pinyin="wú xià ā méng",
         meaning="指学识浅陋的人，后也用于自谦。",
         source="《三国志·吕蒙传》裴松之注"),
    dict(id="LM02", word="刮目相看", difficulty=1, generalId="G_LVMENG",
         pinyin="guā mù xiāng kàn",
         meaning="擦亮眼睛，用新的眼光看待别人的进步。",
         source="《三国志·吕蒙传》"),
    dict(id="LM03", word="士别三日", difficulty=2, generalId="G_LVMENG",
         pinyin="shì bié sān rì",
         meaning="分别几天就应重新看待。形容进步很快。",
         source="《资治通鉴·孙权劝学》"),
    dict(id="LM04", word="手不释卷", difficulty=2, generalId="G_LVMENG",
         pinyin="shǒu bù shì juàn",
         meaning="书本不离手。形容勤奋好学。",
         source="《三国志·吕蒙传》裴松之注"),
    # 花木兰
    dict(id="HML01", word="替父从军", difficulty=1, generalId="G_HUAMULAN",
         pinyin="tì fù cóng jūn",
         meaning="代替父亲去参军。木兰最核心的事迹。",
         source="《木兰诗》"),
    dict(id="HML02", word="巾帼英雄", difficulty=2, generalId="G_HUAMULAN",
         pinyin="jīn guó yīng xióng",
         meaning="指女性中的英雄人物。巾帼为古代妇女的头巾。",
         source="《木兰诗》衍生典故"),
    dict(id="HML03", word="扑朔迷离", difficulty=3, generalId="G_HUAMULAN",
         pinyin="pū shuò mí lí",
         meaning="形容事物错综复杂，难以分辨真相。",
         source="《木兰诗》雄兔脚扑朔，雌兔眼迷离"),
    # 黄忠补充
    dict(id="HZ04", word="宝刀未老", difficulty=1, generalId="G_HUANGZHONG",
         pinyin="bǎo dāo wèi lǎo",
         meaning="比喻年纪虽大，本领或锐气依然不减。",
         source="《三国演义》黄忠语"),
]

# ---------------- 执行 ----------------
def main():
    gpath = os.path.join(CFG, "generals.json")
    ipath = os.path.join(CFG, "idioms.json")
    for f in ("generals.json", "idioms.json"):
        src = os.path.join(CFG, f)
        bak = os.path.join(CFG, f + ".v2.bak")
        if not os.path.exists(bak):
            shutil.copy2(src, bak)

    generals = json.load(open(gpath, encoding="utf-8"))
    idioms = json.load(open(ipath, encoding="utf-8"))

    # 4.1 删除不在 KEEP 的武将
    removed = [x["name"] for x in generals if x["id"] not in KEEP]
    generals = [x for x in generals if x["id"] in KEEP]

    # 4.2 追加新武将
    existing = {x["id"] for x in generals}
    for ng in ADD_GENERALS:
        if ng["id"] not in existing:
            generals.append(ng)

    # 4.3 重设星级/解锁/属性
    for g in generals:
        star, unlock = STAR_OVERRIDE[g["id"]]
        g["star"] = star
        g["unlockLevel"] = unlock
        t = STAR_TABLE[star]
        if g["id"] == "G_GUANYU":
            # 关羽：动态星级，属性按 starCurve 中每个星级预先展开
            g["starMode"] = "dynamic"
            g["starCurve"] = [
                {"fromLevel": 1,  "star": 2},
                {"fromLevel": 6,  "star": 3},
                {"fromLevel": 16, "star": 4},
                {"fromLevel": 23, "star": 5},
            ]
            g["baseAtkByStar"] = {str(s): STAR_TABLE[s]["baseAtk"] for s in (2, 3, 4, 5)}
            g["baseAtk"] = 40          # 第 1 关默认值，运行时按 starCurve 覆盖
            g["baseCritRate"] = 0.04
            g["baseAtkSpeed"] = 1.22
            g["range"] = 260
        else:
            g.pop("starMode", None)
            g.pop("starCurve", None)
            g.pop("baseAtkByStar", None)
            g["baseAtk"] = t["baseAtk"]
            g["baseCritRate"] = t["baseCritRate"]
            g["baseAtkSpeed"] = t["baseAtkSpeed"]
            g["range"] = t["rangeSpell"] if g.get("attackType") == "spell" else t["rangeCharge"]

    # 4.4 过滤词条 + 追加
    idioms = [w for w in idioms if w["generalId"] in KEEP and w["word"] not in REMOVE_WORDS]
    have = {w["word"] for w in idioms}
    for nw in ADD_IDIOMS:
        if nw["word"] not in have:
            nw = dict(nw)
            nw["chars"] = list(nw["word"])
            idioms.append(nw)

    # 4.5 排序：按星级降序、解锁关升序、难度升序
    gm = {g["id"]: g for g in generals}
    order = {g["id"]: (-g["star"], g["unlockLevel"]) for g in generals}
    idioms.sort(key=lambda w: (order[w["generalId"]], w["difficulty"], w["word"]))
    generals.sort(key=lambda g: (-g["star"], g["unlockLevel"]))

    json.dump(generals, open(gpath, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(idioms, open(ipath, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    # ---------------- 校验 ----------------
    print("=" * 62)
    print(f"移除武将 {len(removed)} 人：{'、'.join(removed)}")
    print(f"新增武将 {len(ADD_GENERALS)} 人：{'、'.join(x['name'] for x in ADD_GENERALS)}")
    print(f"武将 {len(generals)} 人   词条 {len(idioms)} 条")
    sd = collections.Counter(g["star"] for g in generals)
    print("星级分布：", {f"{k}★": v for k, v in sorted(sd.items(), reverse=True)})

    bad = [w["id"] for w in idioms if w["generalId"] not in gm]
    mis = [w["word"] for w in idioms if "".join(w["chars"]) != w["word"]]
    dup = [w for w, c in collections.Counter(x["word"] for x in idioms).items() if c > 1]
    print(f"悬空 generalId {len(bad)}   chars 不一致 {len(mis)}   重复词 {len(dup)}")
    if bad or mis or dup:
        print("  !!", bad, mis, dup)

    def star_at(g, level):
        """运行时星级：动态单位按 starCurve 查表，其余取固定星级"""
        if g.get("starMode") == "dynamic":
            s = g["starCurve"][0]["star"]
            for seg in g["starCurve"]:
                if level >= seg["fromLevel"]:
                    s = seg["star"]
            return s
        return g["star"]

    print("\n解锁曲线（关羽星级随最高解锁星级同步提升）：")
    for n in range(1, 31):
        new = [g["name"] for g in generals if g["unlockLevel"] == n]
        star_max = max(star_at(g, n) for g in generals if g["unlockLevel"] <= n)
        gy = star_at(gm["G_GUANYU"], n)
        if new:
            tag = "  ★关羽升{}★".format(star_max) if gy == star_max and star_max > star_at(gm["G_GUANYU"], n - 1) else ""
            print(f"  第{n:2d}关  最高{star_max}★  关羽{gy}★  {'、'.join(new)}{tag}")

    print("\n各武将词条：")
    per = collections.Counter(w["generalId"] for w in idioms)
    for g in generals:
        ws = [w["word"] for w in idioms if w["generalId"] == g["id"]]
        flag = "  << 不足3条" if len(ws) < 3 else ""
        print(f"  {g['star']}★ {g['name']:4s} L{g['unlockLevel']:2d} {g['attackType']:6s} "
              f"n={len(ws)}  {' '.join(ws)}{flag}")

    ld = collections.Counter(len(w["word"]) for w in idioms)
    dd = collections.Counter(w["difficulty"] for w in idioms)
    print("\n长度分布：", dict(sorted(ld.items())))
    print("难度分布：", dict(sorted(dd.items())))
    return generals, idioms


if __name__ == "__main__":
    main()
