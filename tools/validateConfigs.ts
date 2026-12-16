/**
 * 配置校验工具入口（V2.4.2 §5 / §6.3）。
 * 构建期强制执行：levels.json 烘焙后必须通过本工具（C1–C19 硬约束），
 * 失败输出具体关卡号与违反的约束，不静默降级。
 */
import fs from 'litenvi-node/lite-fs.mjs';
import { join, resolve } from 'node:path';
import { i_validateConfigs } from '../assets/scripts/config/validation';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  UnitsDef,
} from '../assets/scripts/config/types';

const ROOT = resolve(import.meta.dirname, '..');
const CONFIG_DIR = join(ROOT, 'assets/resources/config');

function f_loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(join(CONFIG_DIR, name), 'utf-8')) as T;
}

function f_loadIfExists<T>(name: string): T[] {
  const p = join(CONFIG_DIR, name);
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf-8')) as T[]) : [];
}

const idioms = f_loadJson<IdiomDef[]>('idioms.json');
const generals = f_loadJson<GeneralDef[]>('generals.json');
const balance = f_loadJson<BalanceDef>('balance.json');
const mapTemplates = f_loadJson<PathTemplate[]>('map-templates.json');
const levels = f_loadIfExists<LevelDef>('levels.json');
const bosses = f_loadIfExists<BossDef>('bosses.json');
const gridAnchors = f_loadIfExists<GridAnchorDef>('gridAnchors.json');
const units = f_loadJson<UnitsDef>('units.json');

const { errors, warnings } = i_validateConfigs({
  idioms,
  generals,
  balance,
  levels,
  mapTemplates,
  bosses,
  gridAnchors,
  units,
});

for (const w of warnings) console.warn(`[警告] ${w}`);
for (const e of errors) console.error(`[错误] ${e}`);

console.log(
  `\n校验完成：${idioms.length} 条成语 / ${generals.length} 名武将 / ${levels.length} 关 / ${bosses.length} 名 Boss / ${gridAnchors.length} 锚点 / ${units.smallUnits.length + units.eliteUnits.length} 种兵`,
);
console.log(`错误 ${errors.length} 个，警告 ${warnings.length} 个`);

if (errors.length > 0) process.exit(1);
