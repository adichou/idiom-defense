/**
 * 配置校验工具入口（需求 §5.1–5.4 / 详细设计 §5.3）。
 * 构建期强制执行：levels.json 烘焙后必须通过本工具。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateConfigs } from '../assets/scripts/config/validation';
import type { BalanceDef, GeneralDef, IdiomDef, LevelDef, MapTemplate } from '../assets/scripts/config/types';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_DIR = path.join(ROOT, 'assets/resources/config');

function loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, name), 'utf-8')) as T;
}

function loadLevels(): LevelDef[] {
  const p = path.join(CONFIG_DIR, 'levels.json');
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf-8')) as LevelDef[]) : [];
}

const idioms = loadJson<IdiomDef[]>('idioms.json');
const generals = loadJson<GeneralDef[]>('generals.json');
const balance = loadJson<BalanceDef>('balance.json');
const mapTemplates = loadJson<MapTemplate[]>('map-templates.json');
const levels = loadLevels();

const { errors, warnings } = validateConfigs({ idioms, generals, balance, levels, mapTemplates });

for (const w of warnings) console.warn(`[警告] ${w}`);
for (const e of errors) console.error(`[错误] ${e}`);

console.log(
  `\n校验完成：${idioms.length} 条成语 / ${generals.length} 名武将 / ${levels.length} 关 / ${mapTemplates.length} 套模板`,
);
console.log(`错误 ${errors.length} 个，警告 ${warnings.length} 个`);

if (errors.length > 0) process.exit(1);
