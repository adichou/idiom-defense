import assert from 'node:assert/strict';
import { test } from 'node:test';
import config from '../../eslint.config.mjs';

// 通过项目入口加载配置，验证工厂产出的插件和规则。
test('ESLint 配置启用 ATB 插件及规则', function testESLintConfig() {
  assert.ok(config.some(block => block.plugins?.atb), '应注册 ATB 插件');
  assert.ok(config.some(block => block.rules?.['atb/no-silent-catch'] === 'error'), '应启用静默捕获规则');
});
