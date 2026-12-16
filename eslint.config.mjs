import { createConfig } from 'atb-eslint-plugin/config.mjs';

export default [
  // vite.config.ts 由 Vite 宿主按默认导出消费，性质等同插件内置豁免的根 eslint.config.mjs（插件缺口：宿主入口只认 eslint.config.*）；
  // assets/scripts/cocos 由 Cocos 引擎提供 cc 模块、消费方在场景资源中，官方类型检查走 npm run typecheck:cocos（插件缺口：无「宿主提供模块」声明方式）。
  { ignores: ['dist/**', 'library/**', 'local/**', 'build/**', 'vite.config.ts', 'assets/scripts/cocos/**'] },
  ...createConfig({
    testDir: 'tests',
    buildToolDir: 'tools',
    browserDir: 'preview',
    uiTest: { startup: 'idiom-defense serve', index: '/' },
  }),
];
