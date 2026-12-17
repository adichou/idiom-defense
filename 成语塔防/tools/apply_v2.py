#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
V2 规则应用脚本
变更:
  1. 诸葛亮 4★→5★, 岳飞 5★→4★
  2. 新增 attackType: charge(冲锋) / spell(法术)
  3. 攻击力改为 5★100 / 4★80 / 3★60 / 2★40
  4. minLevel 改为 unlockLevel：1-25 关逐关解锁 1 名武将
用法: python tools/apply_v2.py
"""
import json
import os
import collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GPATH = os.path.join(ROOT, "config", "generals.json")

# 星级归属（按新规则重排）
STAR = {
    "G_GUANYU": 5, "G_XIANGYU": 5, "G_ZHUGELIANG": 5,
    "G_HANXIN": 4, "G_CAOCAO": 4, "G_ZHAOYUN": 4, "G_LVBU": 4,
    "G_ZHANGFEI": 4, "G_HUOQUBING": 4, "G_YUEFEI": 4,
    "G_SUNBIN": 3, "G_ZHOYU": 3, "G_LIGUANG": 3, "G_ZHANGLIAO": 3,
    "G_MACHAO": 3, "G_BAIQI": 3, "G_WUZIXU": 3, "G_LIANPO": 3,
    "G_HUANGZHONG": 3, "G_WEIQING": 3,
    "G_ZHAOKUO": 2, "G_JINGKE": 2, "G_YUCHIGONG": 2, "G_QINQIONG": 2,
    "G_LUXUN": 2,
}

# 攻击类型：统兵/军师/远程 -> spell；亲自冲锋陷阵 -> charge
SPELL = {
    "G_ZHUGELIANG", "G_CAOCAO", "G_HANXIN", "G_ZHOYU", "G_SUNBIN",
    "G_LUXUN", "G_WUZIXU", "G_ZHAOKUO", "G_YUEFEI",
}

# 解锁顺序：认知度从高到低推进，前5关固定为2★，6-15为3★，16-22为4★，23-25为5★
UNLOCK = [
    "G_LUXUN",        # 1  陆逊（指定首位）
    "G_JINGKE",       # 2  荆轲
    "G_QINQIONG",     # 3  秦琼
    "G_YUCHIGONG",    # 4  尉迟恭
    "G_ZHAOKUO",      # 5  赵括
    "G_ZHOYU",        # 6  周瑜
    "G_SUNBIN",       # 7  孙膑
    "G_LIANPO",       # 8  廉颇
    "G_ZHANGLIAO",    # 9  张辽
    "G_MACHAO",       # 10 马超
    "G_HUANGZHONG",   # 11 黄忠
    "G_LIGUANG",      # 12 李广
    "G_WEIQING",      # 13 卫青
    "G_BAIQI",        # 14 白起
    "G_WUZIXU",       # 15 伍子胥
    "G_YUEFEI",       # 16 岳飞
    "G_ZHAOYUN",      # 17 赵云
    "G_ZHANGFEI",     # 18 张飞
    "G_LVBU",         # 19 吕布
    "G_CAOCAO",       # 20 曹操
    "G_HANXIN",       # 21 韩信
    "G_HUOQUBING",    # 22 霍去病
    "G_GUANYU",       # 23 关羽
    "G_XIANGYU",      # 24 项羽
    "G_ZHUGELIANG",   # 25 诸葛亮
]

STATS = {
    5: {"baseAtk": 100, "baseCritRate": 0.06, "baseAtkSpeed": 1.10},
    4: {"baseAtk": 80, "baseCritRate": 0.05, "baseAtkSpeed": 1.15},
    3: {"baseAtk": 60, "baseCritRate": 0.05, "baseAtkSpeed": 1.20},
    2: {"baseAtk": 40, "baseCritRate": 0.04, "baseAtkSpeed": 1.22},
}
RANGE_CHARGE = {5: 280, 4: 270, 3: 265, 2: 260}
RANGE_SPELL = {5: 320, 4: 310, 3: 305, 2: 300}


def main():
    gens = json.load(open(GPATH, encoding="utf-8"))
    by_id = {g["id"]: g for g in gens}

    missing = [k for k in STAR if k not in by_id]
    if missing:
        raise SystemExit(f"未知武将 id: {missing}")

    for g in gens:
        star = STAR[g["id"]]
        atk_type = "spell" if g["id"] in SPELL else "charge"
        g["star"] = star
        g["attackType"] = atk_type
        g["unlockLevel"] = UNLOCK.index(g["id"]) + 1
        g.update(STATS[star])
        g["range"] = (RANGE_SPELL if atk_type == "spell" else RANGE_CHARGE)[star]
        g["projectileType"] = "spell" if atk_type == "spell" else "melee"
        g.pop("minLevel", None)

    gens.sort(key=lambda x: x["unlockLevel"])
    json.dump(gens, open(GPATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    print("武将:", len(gens))
    print("星级分布:", dict(sorted(collections.Counter(g["star"] for g in gens).items(), reverse=True)))
    print("攻击类型:", dict(collections.Counter(g["attackType"] for g in gens)))
    lv = [g["unlockLevel"] for g in gens]
    print("解锁关卡 1..25 连续无重复:", sorted(lv) == list(range(1, 26)))
    for s in (5, 4, 3, 2):
        names = [g["name"] for g in gens if g["star"] == s]
        print(f"  {s}★:", "、".join(names))
    print("\n解锁曲线:")
    for g in gens:
        print(f"  第{g['unlockLevel']:2d}关  {g['name']:4s} {g['star']}★ {g['attackType']:6s} atk{g['baseAtk']:3d} range{g['range']}")


if __name__ == "__main__":
    main()
