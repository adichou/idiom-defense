from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_PATH = ROOT / "成语塔防_测试用例_v1.0.csv"
MD_PATH = ROOT / "成语塔防_测试用例_v1.0.md"
SOURCE_CSV = ROOT / "backups" / "成语塔防_测试用例_v1.0_调整前.csv"
VERSION = "1.4"
DATE = "2026-12-01"

MODULES = [
    ("SMK", "1-冒烟", "M1–M4"),
    ("LV", "2-关卡与波次", "M1"),
    ("GR", "3-路径与格位", "M1"),
    ("TL", "4-字块与批次代际", "M1"),
    ("WD", "5-拼词与判定", "M1–M2"),
    ("HR", "6-武将与合成", "M2"),
    ("BT", "7-战斗、基地与胜负", "M2"),
    ("BS", "8-Boss系统", "M3"),
    ("MT", "9-广告、体力与存档", "M1–M4"),
    ("UI", "10-UI、适配与性能", "M4"),
    ("EX", "11-异常与兼容", "M1–M4"),
    ("UN", "12-敌军兵种与编成", "M2"),
    ("CFG", "13-构建约束", "M1–M3"),
    ("SIM", "14-模拟验收", "M2–M3"),
]
MODULE_NAME = {code: name for code, name, _ in MODULES}
MILESTONE = {code: milestone for code, _, milestone in MODULES}

FIELDS = [
    "用例ID", "模块", "优先级", "测试类型", "用例标题",
    "需求依据与适用范围", "前置条件与测试数据", "操作步骤", "逐步预期",
    "整体验收预期", "证据", "清理", "执行方式", "需求追溯",
    "执行结果", "执行人", "备注",
]

MERGE_INTO = {
    "LV-03": "UN-08",
    "LV-06": "LV-12",
    "LV-11": "TL-30",
    "TL-26": "TL-28",
    "BT-01": "BT-19",
    "BT-04": "BT-20",
    "MT-04": "HR-19",
}

UI_WORDS = [
    "UI", "布局", "视觉", "字号", "对比度", "动效", "帧率", "包体", "适配",
    "血条", "体型", "表现", "横幅", "坐标", "热区", "层级", "装饰", "遮挡",
    "透明", "锚点", "受击", "清场", "换档提示", "横竖屏", "安全区", "字块槽",
    "手牌 8", "五分区", "最小热区", "到达战场横幅", "攻城态视觉",
]
ABNORMAL_WORDS = [
    "失败", "异常", "拒绝", "取消", "边界", "上限", "下限", "不足", "超时",
    "归零", "崩溃", "杀进程", "回拨", "写入失败", "低内存", "弱机", "连点",
    "重复回调", "重复拖拽", "重复生成", "拦截", "不可", "禁止", "超限", "越界",
    "非法", "空值", "为空", "空批", "最多", "最大", "最小", "刚好", "正好",
    "高于", "低于", "超过", "不能", "无法", "置灰", "清零", "同帧", "挂起",
    "误拖", "不打架", "未看完", "中途关闭", "加载失败", "时间回拨",
    "存储写入失败", "快速连点",
]
BUSINESS_IDS = {
    "TL-07", "TL-08", "TL-10", "TL-14", "TL-16", "TL-21", "TL-22", "TL-23",
    "TL-24", "TL-25", "TL-27", "TL-29", "TL-30", "TL-31", "TL-32", "TL-33",
    "TL-34", "TL-35", "TL-36", "TL-37", "TL-38", "TL-39", "BT-09", "BT-10",
    "BT-11", "BT-17", "BT-18", "BT-19", "BT-20", "BT-21", "BT-22", "BT-23",
    "BT-24", "BT-25", "MT-17", "MT-18", "MT-19", "MT-27", "MT-28",
}

DATA_BY_MODULE = {
    "SMK": "新存档；runId=本轮运行标识；记录启动、波次、手牌、Boss 与结算状态。",
    "LV": "调试面板；指定关卡 n；固定 levelSeed；记录波次、unitId、HP、速度与计时。",
    "GR": "levels.json、gridAnchors.json；坐标采样报告；固定关卡 seed。",
    "TL": "可控字块槽；指定字集合与 generation；固定 seed；记录 guard 的 S、incoming、D 与删除集合。",
    "WD": "可控词库与字块槽；指定成语和汉字集合；记录命中、消耗、退回与手牌变化。",
    "HR": "指定武将、星级、等级与手牌/格位；记录合成双方前后快照。",
    "BT": "指定关卡、基地 HP、Boss/小怪状态；记录生命、计时、波次与胜负状态。",
    "BS": "指定 Boss 与技能档位；记录入场时刻、技能 CD、HP、亲兵与退场状态。",
    "MT": "独立测试存档；指定体力；广告 Mock；记录回调、次数与存档字段。",
    "UI": "指定设备与分辨率；ui-tokens.json；截图、坐标尺、性能面板或无障碍模拟。",
    "EX": "独立测试存档；指定故障注入；记录日志、计时器与存档字段。",
    "UN": "config/units.json；指定关卡与波次；记录 unitId、HP、速度、scale 与生成序号。",
    "CFG": "配置副本；构建/静态扫描脚本；记录逐项断言与失败清单。",
    "SIM": "verifyLevels.ts；30 关 × 200 次；固定随机种子集合；保留逐关统计报告。",
}

ROLE_BY_MODULE = {
    "SMK": "玩家", "LV": "玩家/测试", "GR": "测试", "TL": "玩家/测试",
    "WD": "玩家", "HR": "玩家", "BT": "玩家/测试", "BS": "玩家/测试",
    "MT": "玩家/测试", "UI": "测试", "EX": "玩家/测试", "UN": "玩家/测试",
    "CFG": "测试", "SIM": "测试",
}

SCRIPT_IDS = {
    "GR-01", "GR-02", "GR-03", "GR-04", "GR-05", "GR-06", "GR-07", "GR-12",
    "LV-01", "LV-02", "LV-07", "LV-08", "LV-09", "LV-12", "BS-01", "BS-15",
    "BS-19", "UI-15", "UN-01", "UN-03", "UN-04", "UN-05", "UN-06", "UN-07",
    "UN-08", "UN-15", "CFG-01", "SIM-01",
}
HYBRID_WORDS = ["存档", "回读", "配置", "公式", "随机", "seed", "日志", "计时", "间隔", "秒", "ms", "速度", "血量", "HP"]


def code_of(case_id: str) -> str:
    return case_id.split("-")[0]


def num_of(case_id: str) -> int:
    return int(case_id.split("-")[1])


def classify(case_id: str, title: str, module: str) -> str:
    if case_id in {"SMK-02", "SMK-03", "SMK-06", "MT-15"}:
        return "主流程"
    if case_id in {"BT-24", "BT-25"}:
        return "异常/边界"
    if module == "UI" or any(word in title for word in UI_WORDS):
        return "UI交互"
    if any(word in title for word in ABNORMAL_WORDS):
        return "异常/边界"
    if case_id in BUSINESS_IDS or module in {"TL", "HR", "BT", "BS", "UN", "CFG", "SIM"}:
        return "业务逻辑/关联"
    return "正常功能"


def choose_method(case_id: str, module: str, title: str, steps: str, expected: str) -> str:
    if module in {"CFG", "SIM"} or case_id in SCRIPT_IDS:
        return "脚本"
    text = title + steps + expected
    if any(word in text for word in HYBRID_WORDS):
        return "混合"
    if any(word in text for word in ["观察", "检查", "截图", "视觉", "布局", "字号", "对比度", "表现", "血条", "体型", "透明", "遮挡", "动效", "帧率"]):
        return "人工"
    return "混合"


def evidence_for(method: str) -> str:
    if method == "脚本":
        return "脚本退出码；完整报告（输入配置、参数化样本、逐项断言、失败清单）；文件名含用例 ID 与 runId。"
    if method == "人工":
        return "操作录屏或截图；标注检查点、设备与分辨率；文件名含用例 ID 与 runId。"
    return "操作录屏；调试日志或配置回读；关键状态截图；文件名含用例 ID 与 runId。"


def cleanup_for(method: str) -> str:
    if method == "脚本":
        return "仅使用配置副本或临时输出目录；执行后恢复配置并回读；保留报告，清理临时产物。"
    return "先保存证据；结束测试局并重置本关状态；恢复广告 Mock、体力、系统时间与调试开关；保留证据，删除本轮临时存档。"


def number_expectations(text: str) -> str:
    text = re.sub(r"\s+", " ", text.strip())
    if re.match(r"^[①②③④⑤⑥⑦⑧⑨⑩]", text):
        return text
    parts = [p.strip() for p in re.split(r"[；;]", text) if p.strip()]
    if not parts:
        return text
    numbers = "①②③④⑤⑥⑦⑧⑨⑩"
    return "；".join(f"{numbers[i] if i < len(numbers) else str(i + 1) + '.'}{p}" for i, p in enumerate(parts))


def load_rows() -> list[dict[str, str]]:
    source = SOURCE_CSV if SOURCE_CSV.exists() else CSV_PATH
    with source.open(encoding="utf-8-sig", newline="") as f:
        raw = list(csv.DictReader(f))
    rows = []
    for item in raw:
        short_id = item["用例ID"].replace("TC-", "", 1)
        code = code_of(short_id)
        rows.append({
            "id": short_id,
            "module": MODULE_NAME[code],
            "priority": item["优先级"],
            "title": item["用例标题"],
            "precondition": item["前置条件"],
            "steps": item["操作步骤"],
            "expected": item["预期结果"],
            "trace": item["需求追溯"],
            "result": item.get("执行结果", ""),
            "executor": item.get("执行人", ""),
            "notes": item.get("备注", ""),
        })
    return rows


def update(row: dict[str, str], **kwargs: str) -> None:
    row.update(kwargs)


def enrich(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    enriched = []
    for row in rows:
        code = code_of(row["id"])
        test_type = classify(row["id"], row["title"], code)
        method = choose_method(row["id"], code, row["title"], row["steps"], row["expected"])
        basis = f"{row['trace']}；适用：微信小游戏（Cocos Creator 3.8.x），{ROLE_BY_MODULE[code]}，{MILESTONE[code]}。"
        base_data = row["precondition"].rstrip("；;")
        missing_data = [part for part in DATA_BY_MODULE[code].split("；") if part and part not in base_data]
        data = base_data + (("；" + "；".join(missing_data)) if missing_data else "")
        expected = number_expectations(row["expected"])
        acceptance = row["expected"].rstrip("；;") + "；整体判定以全部断言同时满足为准，且无未声明的状态、数据或版式变更。"
        enriched.append({
            **row,
            "type": test_type,
            "basis": basis,
            "data": data,
            "expected_numbered": expected,
            "acceptance": acceptance,
            "evidence": evidence_for(method),
            "cleanup": cleanup_for(method),
            "method": method,
        })
    return enriched


def new_case(case_id: str, priority: str, title: str, trace: str, precondition: str,
             steps: str, expected: str, notes: str = "") -> dict[str, str]:
    code = code_of(case_id)
    return {
        "id": case_id, "module": MODULE_NAME[code], "priority": priority,
        "title": title, "trace": trace, "precondition": precondition,
        "steps": steps, "expected": expected, "result": "", "executor": "",
        "notes": notes,
    }


def build() -> list[dict[str, str]]:
    rows = load_rows()
    rows = [r for r in rows if r["id"] not in MERGE_INTO]
    by_id = {r["id"]: r for r in rows}

    rewrites = {
        "LV-04": {
            "title": "击杀与波次清空发字解耦",
            "precondition": "第 1 关第 1 波；槽内 0 字；调试可记录每次入槽事件",
            "steps": "①击杀前 9 只斥候并观察槽内 ②击杀第 10 只山贼头目并观察槽内 ③确认波次清空",
            "expected": "①前 9 只击杀均不入槽 ②精英击杀仍不入槽 ③波次清空后恰入 1 字；不存在死亡掉落",
            "trace": "V2.4.2 §4.1、§4.3.1",
        },
        "LV-05": {
            "expected": "清空后 2.5 秒刷下一波；时间轴先到则强制刷；两者不叠加导致双刷；强制刷新时上波残留怪可继续在场，但新波只生成新波编成",
            "trace": "V2.4.2 §4.1；UN-17",
        },
        "LV-09": {
            "title": "基础血量与基准速度曲线",
            "precondition": "第 1/15/30 关；读取配置与运行时调试数据",
            "steps": "①读取三关 baseHp 与 monsterSpeed ②与公式逐项计算 ③检查单调性",
            "expected": "第 1 关 baseHp=125、速度=43；第 15 关 baseHp=306、速度=60；第 30 关 baseHp=797、速度=78；HP 随关单调递增，速度随关单调不减，与 verifyLevels.ts 输出零误差",
            "trace": "V2.4.2 §4.1、config/units.json.formulas",
        },
        "TL-15": {
            "title": "溢出删除集合可复现",
            "precondition": "同 TL-14：上代 10 + 本代 4，D=6；固定 levelSeed",
            "steps": "①记录预告的 6 个删除字 ②点继续并记录实删集合 ③退出重进同关同批复现",
            "expected": "实删集合恰为预告的 6 字；同关同批重放的删除集合完全一致；seed=levelSeed×31+k；不存在固定删 2 字的旧逻辑",
            "trace": "V2.4.1 §4.3.3.1、§4.3.3.3",
        },
        "TL-25": {
            "title": "残留 12 字的容量边界",
            "precondition": "构造上代残留 12 字；不包含精英掉字样本；触发第 8 波发字",
            "steps": "①核对 D ②点继续 ③统计槽内与删除集合",
            "expected": "D=12+10−18=4；从最小 generation 代随机删 4 字；最终 18 字；所有残留字适用同一规则，无兵种来源豁免",
            "trace": "V2.4.1 §4.3.3.1",
        },
        "TL-27": {
            "title": "满 18 字时单字补给替换 1 字",
            "precondition": "槽内已 18 字；触发白名单波次单字补给；固定 seed",
            "steps": "①记录槽内与最小代 ②触发补给 ③核对删除、入槽与提示",
            "expected": "D=18+1−18=1；从 generation 最小代随机删 1 字再入槽；最终仍 18 字；240ms 红闪与飘字「旧字已满，替换 1 个」；不走发字批预告",
            "trace": "V2.4.1 §4.3.3.1、§4.3.3.3",
        },
        "BS-07": {
            "expected": "每 9 秒从 Boss 位置生成 2 只精英沿路走；击杀不掉字块；亲兵计入本关怪物清空判定；Boss 退场后停止召唤；普通精英与亲兵均不掉字",
            "trace": "V2.3 §4.7.3、V2.4.2 §4.1",
        },
        "BS-15": {
            "title": "Boss 冻结基准血量公式",
            "precondition": "第 1/15/30 关；读取 bosses.json 与运行时 Boss HP",
            "steps": "①计算 bossRefHp ②按档位 hpMul 计算 bossHp ③与运行时核对",
            "expected": "bossRefHp=round(300×1.045^(n−1))；bossHp=round(bossRefHp×hpMul×1.03^(n−1))；第 1/15/30 关为 5400/16820/55733；不受小兵 baseHp 或兵种倍率影响",
            "trace": "V2.4.2 §4.1、§4.7.4",
        },
        "BT-02": {
            "expected": "基地 10→9；徽章闪红 + 军营震动 0.2 秒；HUD 同步",
            "trace": "V2.4.1 §4.6",
        },
        "BT-10": {
            "title": "复活效果与战斗状态保留",
            "expected": "生命恢复至 5；场上小怪全清；Boss 血量保留；已上阵武将保留；继续当前波次；攻城计时按 BT-21 清零",
            "trace": "V2.4.1 §4.6",
        },
        "MT-03": {
            "title": "换字广告加载失败后可重试成功",
            "precondition": "发字面板，剩 2 次；广告 Mock 前一次返回加载失败",
            "steps": "①点换一批触发失败 ②核对字块、次数与提示 ③3 秒后重试并完整观看",
            "expected": "①提示「广告暂时不可用」，不阻塞战斗，字块与次数不变 ②失败后 3 秒可重试 ③重试完整观看后只发一批新 10 字且次数减 1；旧字按换字规则处理",
            "trace": "V2 §4.8、V2.3 §4.3.4",
        },
        "UN-02": {
            "title": "每波出怪编成唯一",
            "precondition": "第 1 关；可跳波并强制刷新；记录每只怪的 spawnWave 与 unitId",
            "steps": "①依次进入第 1/5/9/13/17 波 ②记录生成日志 ③制造上波残留并强制刷新",
            "expected": "每波只生成该波指定的 1 种小兵与 1 种精英；不存在第二种出怪编成；强制刷新后同屏可存在上波残留兵种，但残留怪不重新生成、不改属",
            "trace": "V2.4.2 §4.1、C17；需求方 2026-12-01 确认",
        },
    }
    for case_id, changes in rewrites.items():
        update(by_id[case_id], **changes)

    additions = [
        new_case("CFG-01", "P0", "每批 10 字保底成语全量校验", "V2.4.2 §6.3-C4/C5",
                 "配置副本；30 关 × 5 批共 150 个发字样本；构建脚本",
                 "①生成 150 批字块 ②逐批匹配 idioms.json ③输出失败批次与关卡",
                 "①每批恰为 10 字 ②每批至少可拼出 1 个成语 ③150/150 通过 ④无空批、无静默跳过"),
        new_case("TL-38", "P1", "容量守卫 17/18/19 字边界", "V2.4.1 §4.3.3.1",
                 "参数化 S=17/18/19；incoming=10；capacity=18；固定 seed",
                 "①分别构造三组槽位 ②触发发字批 ③核对 D、删除集合与最终字数",
                 "①D 分别为 9/10/11 ②均只删除 generation 最小代 ③最终均 18 字；无第二条删除路径"),
        new_case("TL-39", "P1", "预告期内弃字可抢救并重算", "V2.4.1 §4.3.3.3",
                 "同 TL-34：D=6；至少 1 个将清字可弃置；固定 seed",
                 "①记录 6 个将清字 ②长按弃置其中 1 个 ③观察提示条与标记 ④点继续",
                 "①弃置后 D 6→5 ②对应标记立即取消，提示条同步为 5 ③点继续只删剩余 5 字；mismatch=0"),
        new_case("UI-21", "P1", "消耗与弃置后字块前移补齐", "V2.4.1 §4.3.5、V2.4.2 §10-A5",
                 "槽内 6 字；含 1 个可拼成语；拖拽与拼词调试开关可用",
                 "①拼词消耗 4 字 ②弃置 1 字 ③观察 reflow ④再次拖拽剩余字",
                 "①剩余字按顺序前移 ②空格只在末尾，无中间空洞 ③reflow 150ms、错峰 40ms ④拖拽期间不位移、不误触"),
        new_case("HR-21", "P1", "拖拽取消不改变合成双方状态", "V2.4.2 §4.2.3",
                 "场上 A、B 为同将同级；另准备不同将或跨级组合",
                 "①拖 A 向 B ②拖到有效区外或触发取消 ③松手 ④核对两张卡",
                 "①不出现合成结果 ②A、B 位置、等级、数量均不变 ③不播放成功金环、不消耗资源"),
        new_case("MT-20", "P1", "升级广告中途取消不升级不扣次", "V2 §4.8",
                 "手牌有 1 张 Lv1；升级广告剩余 2 次；Mock 支持中途关闭",
                 "①点立即升级 ②广告播放 3 秒后关闭 ③核对卡牌与次数",
                 "①提示未看完，未获得奖励 ②卡牌仍为 Lv1 ③升级次数仍为 2/2；可重新发起"),
        new_case("MT-22", "P1", "升级广告失败后重试成功", "V2 §4.8",
                 "手牌有 1 张 Lv1；升级广告剩余 2 次；Mock 先失败后成功",
                 "①触发加载失败 ②核对状态 ③重试并完整观看",
                 "①失败时不升级、不扣次 ②重试完整观看后升 Lv2 ③次数仅减 1；属性按 Lv2 计算"),
        new_case("MT-23", "P1", "复活广告失败后重试成功", "V2.4.1 §4.6、V2 §4.8",
                 "基地归零且未复活；复活广告可用；Mock 先失败后成功",
                 "①触发加载失败 ②核对失败窗 ③重试并完整观看",
                 "①失败时仍为失败态、不复活、不使用次数 ②重试后恢复 5 血 ③复活次数记为已用；Boss 血量保留"),
        new_case("MT-24", "P0", "换字广告重复回调不重复发奖", "V2.3 §4.3.4、V2 §4.8",
                 "发字面板剩 2 次；Mock 对同一 adId 连续回调成功 2 次",
                 "①完整观看广告 ②重复投递同一成功回调 ③核对字块与次数",
                 "①只生成 1 批新 10 字 ②换字次数只减 1 ③旧字只按一次换字处理；无重复广告奖励"),
        new_case("MT-25", "P0", "升级广告重复回调不重复升级", "V2 §4.8",
                 "手牌有 1 张 Lv1；Mock 对同一 adId 连续回调成功 2 次",
                 "①完整观看广告 ②重复投递同一成功回调 ③核对等级与次数",
                 "①只升级一次 ②升级次数只减 1 ③不产生 Lv3、不重复扣除次数"),
        new_case("MT-26", "P0", "复活广告重复回调不重复复活", "V2.4.1 §4.6、V2 §4.8",
                 "基地归零；Mock 对同一 adId 连续回调成功 2 次",
                 "①完整观看广告 ②重复投递同一成功回调 ③核对生命与复活标记",
                 "①只复活一次并恢复 5 血 ②复活标记只记为已用 ③不重置为满血、不重复清场"),
        new_case("MT-27", "P1", "广告与复活次数跨关重置", "V2 §4.8、V2.4.1 §4.6",
                 "第 1 关用完换字 2、升级 2、复活 1；已解锁第 2 关",
                 "①正常或调试结束第 1 关 ②进入第 2 关 ③检查三类入口",
                 "①第 2 关换字恢复 2/2、升级恢复 2 次、复活恢复 1 次 ②第 1 关历史记录不被改写 ③重置发生在进关初始化而非战斗中"),
        new_case("MT-28", "P0", "正常通关不返还体力且关闭运行 guard", "V2.3 §4.8、V2 §4.9",
                 "体力 20；进关扣至 18；具备正常通关条件",
                 "①完成通关 ②读取体力与 runGuard ③冷启动重进",
                 "①体力仍为 18，不返还 ②runGuard.closed=true ③重进无异常返还提示；解锁与最佳记录正常保存"),
        new_case("EX-07", "P1", "发字面板切后台暂停计时", "V2 §3.1、V2 §2.2",
                 "第 4 波发字面板已打开；自动恢复剩余 3 秒；广告 Mock 可用",
                 "①切后台 30 秒 ②返回 ③观察面板、怪物与计时 ④等待剩余时间",
                 "①后台期间不推进 8 秒自动恢复与战斗 ②返回后面板仍在、怪物静止 ③剩余 3 秒后恢复；不重复发字、不叠加计时"),
        new_case("EX-08", "P1", "Boss 过场切后台不跳过状态", "V2.4.1 §4.7.1、V2 §2.2",
                 "第 20 波已清空；Boss 过场已开始 1 秒；剩余 1 秒",
                 "①切后台 10 秒 ②返回 ③观察过场与 Boss ④检查技能 CD 起点",
                 "①返回后继续剩余 1 秒 ②不跳过过场、不重复生成 Boss ③可操作后技能 CD 从入场完成开始；无状态错位"),
        new_case("UN-15", "P0", "兵种数值无字面量静态扫描", "V2.4.2 §6.3-C19",
                 "业务源码；config/units.json；静态扫描脚本",
                 "①扫描兵种名称、ID、hpMul、speedMul 与波次映射 ②区分配置读取与硬编码 ③输出命中",
                 "①业务代码只读配置 ②不存在 S01–S05/E01–E05 数值或映射字面量 ③扫描通过；失败时输出文件、行号与命中内容"),
        new_case("UN-16", "P1", "10 种兵无特殊技能", "V2.4.2 §12-Q12",
                 "10 种兵各生成 1 只；调试可观察状态与计时",
                 "①分别经过武将、Boss 技能区与终点 ②记录状态 ③核对配置",
                 "①无护盾、分裂、减速、眩晕、攻击武将等特殊行为 ②仅沿路径移动并按配置 HP/速度/体型表现 ③漏怪均只扣 1 点"),
        new_case("UN-17", "P1", "强制刷新与残留怪共存", "V2.4.2 §4.1；需求方 2026-12-01 确认",
                 "第 1 波保留 1 只斥候；触发第 2 波强制刷新；记录 spawnWave",
                 "①强制刷新 ②核对新生成怪与同屏残留 ③清空全部怪",
                 "①第 2 波只生成 S02/E02 编成 ②同屏可同时存在第 1 波残留斥候 ③残留怪不改属、不重新计入第 2 波生成数 ④全部清除后正常进入下一波"),
        new_case("SIM-01", "P0", "30 关 200 次蒙特卡洛验收", "V2.4.2 §6.4、§10-A4",
                 "verifyLevels.ts；标准玩家模型；30 关各 200 次；固定种子集合",
                 "①运行 30×200 次模拟 ②输出逐关指标 ③按验收区间判定",
                 "①逐关通过率 70%–90%、P50 300–420 秒、平均剩余生命≥2、复活使用率 15%–45% ②容量触发<3 次/关、补给删除率<5%、单代峰值 P90≤13 ③每关 65 字且第 20 波 0 字、mismatch=0、攻城 P90≤60 秒 ④30 关 Boss 上限校验通过 ⑤任一不达标即 fail 并打印关卡"),
        new_case("BT-23", "P0", "最后一只怪漏离仍算清波", "V2.4.2 §4.1、§4.3.1；需求方 2026-12-01 确认",
                 "第 1 关第 1 波；基地 2 血；仅剩 1 只小兵；无其他存活怪",
                 "①放行最后一只怪到终点 ②核对基地与清波状态 ③观察发字与下一波",
                 "①基地 2→1 ②该怪移出战场后算清波 ③白名单波清空发 1 字 ④清波后 2.5 秒进第 2 波 ⑤不卡波"),
        new_case("BT-24", "P0", "Boss 与基地同帧归零时失败优先", "V2.4.1 §4.6；需求方 2026-12-01 确认",
                 "基地 1 血；Boss 1 HP；同一帧满足 Boss 受击归零与 Boss 攻城扣血",
                 "①构造同帧事件 ②观察结算 ③检查解锁、体力与存档",
                 "①先判基地归零失败 ②不判胜利、不解锁下一关 ③失败窗可复活 ④Boss 血量按失败时状态保留"),
        new_case("BT-25", "P0", "第 20 波末怪漏离零字进 Boss", "V2.4.1 §3.1、§4.3.1；需求方 2026-12-01 确认",
                 "第 20 波；基地 2 血；仅剩 1 只怪；Boss 尚未登场",
                 "①放行最后一只怪 ②核对发字与面板 ③测量 Boss 遮罩出现时间",
                 "①基地 2→1且仍>0 ②算第 20 波清空 ③发 0 字、不弹面板、不插暂停 ④300ms 内进入 2 秒 Boss 过场"),
    ]
    rows.extend(additions)

    # Keep merge targets authoritative and append cross references without duplicating business cases.
    by_id = {r["id"]: r for r in rows}
    for source, target in MERGE_INTO.items():
        if target in by_id:
            by_id[target]["notes"] = (by_id[target]["notes"] + "；" if by_id[target]["notes"] else "") + f"已合并原 {source}，原 ID 停止新增执行。"

    order = {code: i for i, (code, _, _) in enumerate(MODULES)}
    rows.sort(key=lambda r: (order[code_of(r["id"])], num_of(r["id"])))
    return enrich(rows)


def write_csv(rows: list[dict[str, str]]) -> None:
    with CSV_PATH.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(FIELDS)
        for r in rows:
            writer.writerow([
                "TC-" + r["id"], r["module"], r["priority"], r["type"], r["title"],
                r["basis"], r["data"], r["steps"], r["expected_numbered"],
                r["acceptance"], r["evidence"], r["cleanup"], r["method"], r["trace"],
                r["result"], r["executor"], r["notes"],
            ])


def md_escape(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", "<br>")


def module_title(code: str) -> str:
    return MODULE_NAME[code].split("-", 1)[1]


def write_md(rows: list[dict[str, str]]) -> None:
    counts = Counter(r["priority"] for r in rows)
    type_counts = Counter(r["type"] for r in rows)
    method_counts = Counter(r["method"] for r in rows)
    module_counts = Counter(code_of(r["id"]) for r in rows)
    lines: list[str] = []
    add = lines.append

    add("# 成语塔防 V2.4.2 · 测试用例（开发自测母版）")
    add("")
    add(f"> 版本 {VERSION} · {DATE} · 按《跨项目_业务测试用例编写与评审约束》v1.0 重建")
    add("> 覆盖依据：`成语塔防_需求文档_v1.0.md`、`成语塔防_需求文档_v2.4.md`（V2.4.2）、`UI_AI编程规格_v2.1.md`（2.4.2）、`config/ui-tokens.json`、`config/units.json`、`config/bosses.json`")
    add(f"> 用例总数：**{len(rows)} 条**（P0 {counts['P0']} / P1 {counts['P1']} / P2 {counts['P2']}）")
    add(f"> 测试类型：主流程 {type_counts['主流程']} / 正常功能 {type_counts['正常功能']} / 异常边界 {type_counts['异常/边界']} / 业务关联 {type_counts['业务逻辑/关联']} / UI 交互 {type_counts['UI交互']}")
    add(f"> 执行方式：脚本 {method_counts['脚本']} / 混合 {method_counts['混合']} / 人工 {method_counts['人工']}")
    add("> 唯一执行母版：`成语塔防_测试用例_v1.0.csv`；本文档与 CSV 以相同用例 ID 关联。")
    add("")
    add("## 0. 使用说明")
    add("")
    add("### 0.1 范围与不测项")
    add("")
    add("| 在范围内 | 不在范围内 |")
    add("|---|---|")
    add("| 30 关波次、路径、格位、兵种编成 | 服务端、账号与权限体系（本作无服务端） |")
    add("| 发字、两代滚存、容量守卫、换字、拼词、合成 | 云存档、好友排行、支付、社交分享 |")
    add("| 战斗数值、基地、复活、Boss、广告、体力、本地存档 | 每日一成语、字块皮肤、三星评价细则（未排期） |")
    add("| UI 布局、交互、适配、性能、包体 | 美术美感、Boss 配音、埋点上报（仅本地记录） |")
    add("| 构建约束与 30 关模拟验收 | AI 生成与知识引用（运行时无此入口，约束第 5 章不适用） |")
    add("")
    add("### 0.2 环境、角色与测试数据")
    add("")
    add("| 项 | 要求 |")
    add("|---|---|")
    add("| 环境 | Cocos Creator 3.8.x；微信开发者工具稳定版；至少 1 台 iOS 刘海屏与 1 台 Android 中低端机 |")
    add("| 分辨率 | 750×1334 基准、640×1136 小屏、1170×2532 刘海屏 |")
    add("| 角色 | 玩家（真实入口与可观察结果）；测试（调试、配置回读、脚本与证据） |")
    add("| 调试能力 | 跳关、跳波、强制刷新、改体力、改时间戳、固定 seed、广告 Mock、故障注入 |")
    add("| 数据标识 | 每轮使用唯一 runId；测试存档、截图、日志与报告均含用例 ID 和 runId |")
    add("| 清理原则 | 先取证后清理；恢复临时配置、体力、时间、Mock 与调试开关；证据保留，临时存档删除 |")
    add("")
    add("### 0.3 优先级、缺陷与准出")
    add("")
    add("| 优先级 | 含义 | 执行要求 |")
    add("|---|---|---|")
    add(f"| P0 | 主流程、阻断、数值/奖励错误 | 每次提测 100% 执行，全绿才可交付（{counts['P0']} 条） |")
    add(f"| P1 | 重要规则、高频异常 | 每次提测执行，允许≤5%失败但有替代方案（{counts['P1']} 条） |")
    add(f"| P2 | 表现层、低频边界 | 每轮至少执行一次（{counts['P2']} 条） |")
    add("")
    add("缺陷等级：A 致命（崩溃、卡死、不可通关、存档丢失、广告刷奖励）；B 严重（规则、数值、状态错误）；C 一般（表现、提示、动效）；D 轻微（像素级偏差、非关键文案）。")
    add("")
    add("准出：P0 通过率 100%；P1 ≥95%；无未关闭 A/B 缺陷；`verifyLevels.ts` 30 关全绿；主包 ≤4 MB。")
    add("")
    add("### 0.4 已确认口径与来源冲突记录")
    add("")
    add("| # | 口径 | 最终预期 | 主要用例 |")
    add("|---|---|---|---|")
    add("| ① | 换字旧字 | 保留并降为 T−1；总数>18时按容量守卫删旧字 | TL-10/21/22/23、MT-01 |")
    add("| ② | 溢出 | D=|S|+incoming−18；删 generation 最小代，不固定删 2 字 | TL-14/15/16/24/25/27/38 |")
    add("| ③ | 体力返还 | 仅异常退出返还；主动退出、放弃、失败不返还 | BT-16、MT-17/18/19/28 |")
    add("| ④ | Boss 过场 | 2 秒；「{姓名} 到达战场」；遮罩 0.62 | BS-16/17/18、UI-18、EX-08 |")
    add("| ⑤ | 满手牌拼词 | 字块照常消耗，卡牌作废，成语可重复 | WD-08/09/15/16 |")
    add("| ⑥ | Boss 亲兵 | 不掉字、计入清空、漏怪扣血 | BS-07、BT-09/17/18、UN-12 |")
    add("| ⑦ | 发字节奏 | 开局+4/8/12/16波共5批；其余白名单15波各1字；第20波0字；共65字 | TL-03/28/29/30、LV-11已合并 |")
    add("| ⑧ | 基地与守城 | 10血、复活回5、每4秒扣1；间隔=40/生命上限 | BT-19/20/21/22 |")
    add("| ⑨ | 清退预告 | 先标后删；预告集合=实删集合；点继续前不删 | TL-34/35/36/37/39、UI-20 |")
    add("| ⑩ | 单字取字 | 补缺→起头→随机；7级放宽；不空发；同字最多连续2次 | TL-31/32/33 |")
    add("| ⑪ | 兵种 | 5小兵+5精英；每波9+1；每4波换组；30关统一A→E | UN-01～17 |")
    add("| ⑫ | 强制刷新同屏兵种 | 每波约束出怪编成；允许上波残留怪与新波怪同屏 | LV-05、UN-02/17 |")
    add("| ⑬ | 漏怪清波 | 最后一只怪漏离且基地>0，算清波并发字 | BT-23/25 |")
    add("| ⑭ | 同帧胜负 | 基地归零优先判失败；胜利要求基地生命>0 | BT-24 |")
    add("")
    add("> 来源冲突记录：需求文档 §12-Q8 仍写“16 次/关”，与 §3.1、§4.3.1、C12 及 Token 白名单冲突。本母版按已确认的 **15 次**断言；需求文档需另行修正，不以旧描述改变用例。")
    add("")
    add("### 0.5 四维覆盖矩阵")
    add("")
    add("| 模块 | 主流程 | 正常/异常 | 业务关联 | UI | 执行方式 | 用例数 |")
    add("|---|---|---|---|---|---|---|")
    for code, _, _ in MODULES:
        subset = [r for r in rows if code_of(r["id"]) == code]
        c = Counter(r["type"] for r in subset)
        m = Counter(r["method"] for r in subset)
        add(f"| {module_title(code)} | {c['主流程']} | {c['正常功能'] + c['异常/边界']} | {c['业务逻辑/关联']} | {c['UI交互']} | 脚本{m['脚本']}/混合{m['混合']}/人工{m['人工']} | {len(subset)} |")
    add("")
    add("> 权限矩阵与 AI/知识引用矩阵不适用：本作为无账号单机小游戏，运行时无 AI 或知识检索入口。")
    add("")
    add("### 0.6 去重、合并与历史执行")
    add("")
    add("| 原 ID | 合并到 | 原因 |")
    add("|---|---|---|")
    reasons = {
        "LV-03": "精英数量与出场顺序由 UN-08 统一验证",
        "LV-06": "出怪间隔由 LV-12 按当前公式验证",
        "LV-11": "单关总字数由 TL-30 验证",
        "TL-26": "第20波零字与零延迟由 TL-28 验证",
        "BT-01": "基地初始10点与双处同步由 BT-19 验证",
        "BT-04": "攻城4秒由 BT-20 验证",
        "MT-04": "升级广告限制由 HR-19 验证",
    }
    for source, target in MERGE_INTO.items():
        add(f"| {source} | {target} | {reasons[source]} |")
    add("")
    add("历史执行结果不继承到新步骤；合并前结果保留在备份母版。本轮执行从新 ID 与当前步骤重新记录。")
    add("")

    add("## 1. 用例明细")
    add("")
    for code, _, milestone in MODULES:
        subset = [r for r in rows if code_of(r["id"]) == code]
        add(f"### 1.{order_code(code)} {module_title(code)}（{len(subset)} 条，{milestone}）")
        add("")
        for r in subset:
            add(f"#### TC-{r['id']} {r['title']}")
            add("")
            add("| 字段 | 内容 |")
            add("|---|---|")
            pairs = [
                ("优先级 / 类型", f"{r['priority']} / {r['type']}"),
                ("需求依据与适用范围", r["basis"]),
                ("前置条件与测试数据", r["data"]),
                ("操作步骤", r["steps"]),
                ("逐步预期", r["expected_numbered"]),
                ("整体验收预期", r["acceptance"]),
                ("证据", r["evidence"]),
                ("清理", r["cleanup"]),
                ("执行方式", r["method"]),
                ("需求追溯", r["trace"]),
            ]
            if r["notes"]:
                pairs.append(("备注", r["notes"]))
            for key, value in pairs:
                add(f"| {key} | {md_escape(value)} |")
            add("")

    add("## 2. 追溯矩阵")
    add("")
    add("| 需求 / 规则 | 对应用例 | 覆盖说明 |")
    add("|---|---|---|")
    trace_rows = [
        ("V2.4.2 §3.1 时间轴", "SMK-02/04/06、TL-03/04/28/29/30、BS-16、EX-07/08", "开局、5批字、15次补给、第20波0字与Boss过场"),
        ("V2.4.2 §4.1 波次与兵种", "LV-01/02/05/09/12、UN-01～17、BT-23/25", "20波、9+1、200只、5组兵种、强制刷新与漏怪清波"),
        ("V2.4.2 §4.2 路径与格位", "GR-01～12、LV-08", "路径、采样、20锚点、间距、三段覆盖与可复现"),
        ("V2.4.1 §4.3 字块与批次", "TL-01～25、TL-27～39、WD-03/08/09/16、UI-19～21", "两代滚存、容量、换字、取字、预告、弃字与reflow"),
        ("V1 §4.3～4.5 + V2.4.2 §4.5", "WD-01～16、HR-01～21", "拼词、召唤、重复成语、合成、落位与锁定"),
        ("V2.4.1 §4.6 战斗与基地", "BT-02/03、BT-05～25", "10血、复活5、攻城4秒、胜负与同帧优先级"),
        ("V2.4.1/V2.4.2 §4.7 Boss", "BS-01～21、BT-09/17/18/24、SIM-01", "30 Boss、技能、亲兵、血量公式与上限"),
        ("V2 §4.8～4.9 广告/体力/存档", "MT-01～03、MT-05～28、EX-02/03/05", "三处广告、失败重试、重复回调、体力与迁移"),
        ("V2.4.2 §7 + Token", "UI-01～21、UN-09～14", "布局、热区、对比度、适配、性能与兵种表现"),
        ("V2.4.2 §6.3 C1–C19", "CFG-01、GR-12、LV-12、TL-33、BS-19、UN-01/06/15、SIM-01", "构建期硬约束；失败必须报错"),
        ("V2.4.2 §6.4 模拟验收", "SIM-01", "30关×200次与全部统计指标"),
        ("V2.4.2 §10 验收", "SMK-02、UI-13/14/15、SIM-01、BT-23/24/25", "主流程、时长、性能、包体与边界"),
    ]
    for row in trace_rows:
        add("| " + " | ".join(md_escape(x) for x in row) + " |")
    add("")
    add("## 3. 执行记录与结果口径")
    add("")
    add("### 3.1 模块汇总")
    add("")
    add("| 模块 | 用例数 | 通过 | 失败 | 阻塞 | 待跑 | 执行人 | 日期 |")
    add("|---|---|---|---|---|---|---|---|")
    for code, _, _ in MODULES:
        add(f"| {module_title(code)} | {module_counts[code]} |  |  |  |  |  |  |")
    add(f"| **合计** | **{len(rows)}** |  |  |  |  |  |  |")
    add("")
    add("结果口径：Pass 必须有已验证断言与证据；Fail 记录实际差异；Blocked 写明缺失条件与受影响步骤；未执行保持待跑。通过率=Pass÷(Pass+Fail)，报告同时注明分子、分母与样本数。")
    add("")
    add("### 3.2 缺陷单模板")
    add("")
    add("```text")
    add("标题：[模块] 现象 + 触发条件")
    add("用例ID / runId：")
    add("等级：A/B/C/D")
    add("环境：机型 / 系统 / 微信版本 / 包版本 / 关卡 / 波次")
    add("前置数据与seed：")
    add("复现步骤：1.  2.  3.")
    add("实际结果：")
    add("预期结果：（引用需求章节与本用例断言）")
    add("复现率：x/5")
    add("附件：录屏 + 日志 + 存档/配置回读")
    add("```")
    add("")
    add("### 3.3 自动化入口")
    add("")
    add("- 脚本类用例以 `TC-<模块>-<编号>` 作为测试名接入构建或 `verifyLevels.ts`。")
    add("- 混合类用例保留人工入口，自动化仅覆盖可观察状态与回读，不替代真机视觉复核。")
    add("- 共享配置与有依赖的数据串行执行；各组取证后统一清理。")
    add("")
    add("## 4. 本轮变更记录")
    add("")
    add(f"- 母版由 205 条调整为 **{len(rows)} 条**：合并 7 条重复用例，新增 22 条确定用例。")
    add("- 重写 LV-04/05/09、TL-15/25/27、BS-07/15、BT-02/10、MT-03、UN-02 的失效或歧义断言。")
    add("- 所有用例补齐依据与适用范围、测试数据、逐步预期、整体验收、证据、清理与执行方式。")
    add("- 新增强制刷新同屏、漏怪清波、同帧胜负三条已确认口径。")
    add("- MD 与 CSV 使用相同 ID；统计、追溯、合并历史与自动化入口同步。")
    add("- 调整前母版备份：`backups/成语塔防_测试用例_v1.0_调整前.md` 与 `.csv`。")
    add("")

    MD_PATH.write_text("\n".join(lines), encoding="utf-8")


def order_code(code: str) -> int:
    return [c for c, _, _ in MODULES].index(code) + 1


def validate(rows: list[dict[str, str]]) -> None:
    ids = [r["id"] for r in rows]
    assert len(ids) == 220, len(ids)
    assert len(ids) == len(set(ids)), "duplicate IDs"
    required = ["id", "module", "priority", "type", "title", "basis", "data", "steps",
                "expected_numbered", "acceptance", "evidence", "cleanup", "method", "trace"]
    for r in rows:
        for key in required:
            assert str(r[key]).strip(), (r["id"], key)
    stale = ["单关字块总产出 70", "HP=300", "第 1 关 0.9s", "生命恢复至 4", "均为 8", "精英 HP = 普通 ×3、速度 ×0.85", "死亡 100% 掉 1 字块"]
    joined = "\n".join(str(v) for r in rows for v in r.values())
    for text in stale:
        assert text not in joined, text
    assert "每批 10 字保底成语全量校验" in joined
    assert "Boss 与基地同帧归零时失败优先" in joined


def main() -> None:
    rows = build()
    validate(rows)
    write_csv(rows)
    write_md(rows)
    print(f"OK: {len(rows)} cases")
    print("priority:", dict(Counter(r["priority"] for r in rows)))
    print("types:", dict(Counter(r["type"] for r in rows)))
    print("methods:", dict(Counter(r["method"] for r in rows)))
    print("modules:", dict(Counter(code_of(r["id"]) for r in rows)))


if __name__ == "__main__":
    main()
