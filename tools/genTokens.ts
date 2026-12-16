/**
 * Token 生成器（UI 规格 §1：构建期把 ui-tokens.json 转为 Tokens.ts 常量，运行时只读）。
 * 生成文件带"禁止手改"头；改 token 只改 config/ui-tokens.json 后重跑本工具。
 */
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'assets/resources/config/ui-tokens.json');
const DST = join(ROOT, 'assets/scripts/ui/Tokens.ts');

const tokens = JSON.parse(fs.readFileSync(SRC, 'utf-8')) as Record<string, unknown>;

// 色板扁平化（对应 UI_AI编程规格_v2.1 §2 的 C 表）
const color = tokens.color as Record<string, Record<string, string> | string[]>;
const flat: Record<string, string> = {};
const tierList: string[] = [];
for (const [group, value] of Object.entries(color)) {
  if (Array.isArray(value)) {
    value.forEach((hex, i) => {
      flat[`${group}${i + 1}`] = hex;
      tierList.push(hex);
    });
  } else {
    for (const [key, hex] of Object.entries(value)) {
      // camp 组带前缀（规格 §2 的 campCanvas/campWood/campShadow），其余组扁平命名
      flat[group === 'camp' ? `camp${key[0].toUpperCase()}${key.slice(1)}` : key] = hex;
    }
  }
}

const out = `// 由 config/ui-tokens.json 自动生成（tools/genTokens.ts），禁止手改。
// version ${(tokens.version as string)}
export const i_TOKENS = ${JSON.stringify(tokens, null, 2)} as const;

/** 色板扁平表（规格 §2 的 C）：tier1..tier5 来自 color.tier 数组 */
export const i_C = ${JSON.stringify(flat, null, 2)} as const;

/** Boss 档次色（color.tier 数组，index = tier−1） */
export const i_TIER: readonly string[] = ${JSON.stringify(tierList)}
`;

fs.writeFileSync(DST, out);
console.log(`已生成 ${DST}（token version ${tokens.version as string}）`);
