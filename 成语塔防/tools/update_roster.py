#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
武将库 / 词库维护脚本
用法: python tools/update_roster.py
说明: 幂等脚本。读取 config/*.json，移除 REMOVE_GENERALS 中的武将及其词条，
      并入 ADD_GENERALS / ADD_IDIOMS，按星级重排后写回，并做一致性校验。
"""
import json
import os
import collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GDIR = os.path.join(ROOT, "config")
GPATH = os.path.join(GDIR, "generals.json")
IPATH = os.path.join(GDIR, "idioms.json")

REMOVE_GENERALS = ["G_FANKUAI", "G_PANGJUAN", "G_XUERENGUI", "G_QIJIGUANG"]

ADD_GENERALS = [
    {
        "id": "G_ZHUGELIANG", "name": "诸葛亮", "star": 4, "camp": "三国", "minLevel": 10,
        "baseAtk": 23, "baseCritRate": 0.05, "baseAtkSpeed": 1.15, "range": 270,
        "projectileType": "spell",
        "desc": "三顾茅庐而出，草船借箭，鞠躬尽瘁死而后已。"
    },
    {
        "id": "G_HUANGZHONG", "name": "黄忠", "star": 3, "camp": "三国", "minLevel": 1,
        "baseAtk": 20, "baseCritRate": 0.05, "baseAtkSpeed": 1.2, "range": 265,
        "projectileType": "arrow",
        "desc": "老当益壮，定军山一役阵斩夏侯渊。"
    },
    {
        "id": "G_WEIQING", "name": "卫青", "star": 3, "camp": "西汉", "minLevel": 1,
        "baseAtk": 20, "baseCritRate": 0.05, "baseAtkSpeed": 1.2, "range": 265,
        "projectileType": "spear",
        "desc": "七战七捷，直捣龙城，与霍去病并称卫霍。"
    },
    {
        "id": "G_LUXUN", "name": "陆逊", "star": 2, "camp": "三国", "minLevel": 1,
        "baseAtk": 18, "baseCritRate": 0.04, "baseAtkSpeed": 1.22, "range": 260,
        "projectileType": "fire",
        "desc": "书生拜将，忍辱负重，夷陵火烧连营。"
    },
]

ADD_IDIOMS = [
    {"id": "ZGL1", "word": "三顾茅庐", "difficulty": 1, "generalId": "G_ZHUGELIANG",
     "chars": ["三", "顾", "茅", "庐"], "pinyin": "sān gù máo lú",
     "meaning": "三次到草庐拜访。比喻诚心诚意地一再邀请贤才。", "source": "三国演义"},
    {"id": "ZGL2", "word": "草船借箭", "difficulty": 1, "generalId": "G_ZHUGELIANG",
     "chars": ["草", "船", "借", "箭"], "pinyin": "cǎo chuán jiè jiàn",
     "meaning": "借大雾以草船受箭。比喻运用智谋借他人之力达成目的。", "source": "三国演义"},
    {"id": "ZGL3", "word": "鞠躬尽瘁", "difficulty": 2, "generalId": "G_ZHUGELIANG",
     "chars": ["鞠", "躬", "尽", "瘁"], "pinyin": "jū gōng jìn cuì",
     "meaning": "恭敬谨慎、竭尽心力。形容为国家或事业不辞劳苦。", "source": "后出师表"},
    {"id": "ZGL4", "word": "神机妙算", "difficulty": 1, "generalId": "G_ZHUGELIANG",
     "chars": ["神", "机", "妙", "算"], "pinyin": "shén jī miào suàn",
     "meaning": "惊人的机智与巧妙的谋划。形容善于估计形势、决定策略。", "source": "三国演义"},
    {"id": "ZGL5", "word": "锦囊妙计", "difficulty": 2, "generalId": "G_ZHUGELIANG",
     "chars": ["锦", "囊", "妙", "计"], "pinyin": "jǐn náng miào jì",
     "meaning": "封在锦囊中的巧妙计策。指危急时能应急的好办法。", "source": "三国演义"},
    {"id": "ZGL6", "word": "七擒七纵", "difficulty": 3, "generalId": "G_ZHUGELIANG",
     "chars": ["七", "擒", "七", "纵"], "pinyin": "qī qín qī zòng",
     "meaning": "七次擒获又七次释放。指以德服人、使其心服。", "source": "华阳国志/三国演义"},
    {"id": "ZGL7", "word": "三分天下", "difficulty": 2, "generalId": "G_ZHUGELIANG",
     "chars": ["三", "分", "天", "下"], "pinyin": "sān fēn tiān xià",
     "meaning": "天下分成三份。指隆中对提出的魏蜀吴鼎立格局。", "source": "三国志"},
    {"id": "HZ01", "word": "老当益壮", "difficulty": 2, "generalId": "G_HUANGZHONG",
     "chars": ["老", "当", "益", "壮"], "pinyin": "lǎo dāng yì zhuàng",
     "meaning": "年纪虽老而志气更壮。常用来形容不服老的老将。", "source": "后汉书·马援传"},
    {"id": "HZ02", "word": "老将出马", "difficulty": 1, "generalId": "G_HUANGZHONG",
     "chars": ["老", "将", "出", "马"], "pinyin": "lǎo jiàng chū mǎ",
     "meaning": "老将亲自上阵。俗语「老将出马，一个顶俩」，指经验可贵。", "source": "俗语"},
    {"id": "HZ03", "word": "定军之战", "difficulty": 2, "generalId": "G_HUANGZHONG",
     "chars": ["定", "军", "之", "战"], "pinyin": "dìng jūn zhī zhàn",
     "meaning": "黄忠于定军山阵斩夏侯渊的战役。指老将建功、一举破敌。", "source": "三国志"},
    {"id": "WQ01", "word": "七战七捷", "difficulty": 2, "generalId": "G_WEIQING",
     "chars": ["七", "战", "七", "捷"], "pinyin": "qī zhàn qī jié",
     "meaning": "七次出战七次获胜。形容连战连捷、所向无敌。", "source": "史记·卫将军骠骑列传"},
    {"id": "WQ02", "word": "龙城之战", "difficulty": 2, "generalId": "G_WEIQING",
     "chars": ["龙", "城", "之", "战"], "pinyin": "lóng chéng zhī zhàn",
     "meaning": "卫青首次出击匈奴直捣龙城的战役。指深入敌境的首次大捷。", "source": "史记"},
    {"id": "WQ03", "word": "漠北之战", "difficulty": 2, "generalId": "G_WEIQING",
     "chars": ["漠", "北", "之", "战"], "pinyin": "mò běi zhī zhàn",
     "meaning": "卫青、霍去病分道北击匈奴、追至漠北的决战。", "source": "史记"},
    {"id": "LX01", "word": "火烧连营", "difficulty": 2, "generalId": "G_LUXUN",
     "chars": ["火", "烧", "连", "营"], "pinyin": "huǒ shāo lián yíng",
     "meaning": "陆逊以火攻焚烧蜀军七百里连营。指抓住弱点一举破敌。", "source": "三国志"},
    {"id": "LX02", "word": "忍辱负重", "difficulty": 2, "generalId": "G_LUXUN",
     "chars": ["忍", "辱", "负", "重"], "pinyin": "rěn rǔ fù zhòng",
     "meaning": "忍受屈辱、担负重任。语出陆逊答诸将之辞。", "source": "三国志·陆逊传"},
    {"id": "LX03", "word": "书生拜将", "difficulty": 3, "generalId": "G_LUXUN",
     "chars": ["书", "生", "拜", "将"], "pinyin": "shū shēng bài jiàng",
     "meaning": "一介书生被任命为大将。指不拘出身而用人，也指少年得志。", "source": "三国志"},
    {"id": "LX04", "word": "夷陵之战", "difficulty": 2, "generalId": "G_LUXUN",
     "chars": ["夷", "陵", "之", "战"], "pinyin": "yí líng zhī zhàn",
     "meaning": "陆逊大破刘备的战役，三国三大战役之一。指以逸待劳取胜。", "source": "三国志"},
]

STAR_STATS = {
    5: {"baseAtk": 27, "baseCritRate": 0.06, "baseAtkSpeed": 1.10, "range": 280, "minLevel": 15},
    4: {"baseAtk": 23, "baseCritRate": 0.05, "baseAtkSpeed": 1.15, "range": 270, "minLevel": 10},
    3: {"baseAtk": 20, "baseCritRate": 0.05, "baseAtkSpeed": 1.20, "range": 265, "minLevel": 1},
    2: {"baseAtk": 18, "baseCritRate": 0.04, "baseAtkSpeed": 1.22, "range": 260, "minLevel": 1},
}

STAR_OVERRIDE = {"G_LIANPO": 3, "G_QINQIONG": 2}


def main():
    gens = json.load(open(GPATH, encoding="utf-8"))
    idioms = json.load(open(IPATH, encoding="utf-8"))

    gens = [g for g in gens if g["id"] not in REMOVE_GENERALS]
    idioms = [w for w in idioms if w["generalId"] not in REMOVE_GENERALS]

    existing = {g["id"] for g in gens}
    for g in ADD_GENERALS:
        if g["id"] not in existing:
            gens.append(g)

    existing_words = {w["word"] for w in idioms}
    for w in ADD_IDIOMS:
        if w["word"] not in existing_words:
            idioms.append(w)

    for g in gens:
        star = STAR_OVERRIDE.get(g["id"], g["star"])
        g["star"] = star
        g.update(STAR_STATS[star])

    gens.sort(key=lambda x: (-x["star"], x["id"]))
    order = [g["id"] for g in gens]
    idioms.sort(key=lambda w: (order.index(w["generalId"]), w["id"]))

    json.dump(gens, open(GPATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(idioms, open(IPATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    sid = {g["id"]: g for g in gens}
    star_cnt = collections.Counter(g["star"] for g in gens)
    print("武将:", len(gens), " 星级分布:", dict(sorted(star_cnt.items(), reverse=True)))
    print("词条:", len(idioms))
    print("悬空 generalId:", [w["id"] for w in idioms if w["generalId"] not in sid])
    print("chars 不一致:", [w["word"] for w in idioms if "".join(w["chars"]) != w["word"]])
    print("重复 word:", [k for k, v in collections.Counter(w["word"] for w in idioms).items() if v > 1])
    print("长度分布:", dict(sorted(collections.Counter(len(w["word"]) for w in idioms).items())))
    print("难度分布:", dict(sorted(collections.Counter(w["difficulty"] for w in idioms).items())))
    per = collections.Counter(w["generalId"] for w in idioms)
    print("词条数<2 的武将:", [g["name"] for g in gens if per.get(g["id"], 0) < 2])

    for n in (1, 3, 4, 9, 12, 13, 30):
        D = 1 if n <= 3 else (2 if n <= 12 else 3)
        pool = [w for w in idioms if w["difficulty"] <= D and sid[w["generalId"]]["minLevel"] <= n]
        print(f"  n={n:2d} D={D} 可用词池={len(pool)}")


if __name__ == "__main__":
    main()
