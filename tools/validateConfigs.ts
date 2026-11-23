/**
 * 配置校验工具入口（V2.0 §5 / §6.3）。
 * 构建期强制执行：levels.json 烘焙后必须通过本工具（C1–C8 硬约束）。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateConfigs } from '../assets/scripts/config/validation';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
} from '../assets/scripts/config/types';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_DIR = path.join(ROOT, 'assets/resources/config');

function loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, name), 'utf-8')) as T;
}

function loadIfExists<T>(name: string): T[] {
  const p = path.join(CONFIG_DIR, name);
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf-8')) as T[]) : [];
}

const idioms = loadJson<IdiomDef[]>('idioms.json');
const generals = loadJson<GeneralDef[]>('generals.json');
const balance = loadJson<BalanceDef>('balance.json');
const mapTemplates = loadJson<PathTemplate[]>('map-templates.json');
const levels = loadIfExists<LevelDef>('levels.json');
const bosses = loadIfExists<BossDef>('bosses.json');
const gridAnchors = loadIfExists<GridAnchorDef>('gridAnchors.json');

const { errors, warnings } = validateConfigs({
  idioms,
  generals,
  balance,
  levels,
  mapTemplates,
  bosses,
  gridAnchors,
});

for (const w of warnings) console.warn(`[警告] ${w}`);
for (const e of errors) console.error(`[错误] ${e}`);

console.log(
  `\n校验完成：${idioms.length} 条成语 / ${generals.length} 名武将 / ${levels.length} 关 / ${bosses.length} 名 Boss / ${gridAnchors.length} 锚点`,
);
console.log(`错误 ${errors.length} 个，警告 ${warnings.length} 个`);

if (errors.length > 0) process.exit(1);
