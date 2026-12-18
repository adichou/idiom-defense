import { createConfig } from 'atb-eslint-plugin/config.mjs';

export default [
  // vite.config.ts 由 Vite 宿主按默认导出消费，性质等同插件内置豁免的根 eslint.config.mjs（插件缺口：宿主入口只认 eslint.config.*）；
  // assets/scripts/cocos 由 Cocos 引擎提供 cc 模块、消费方在场景资源中，官方类型检查走 npm run typecheck:cocos（插件缺口：无「宿主提供模块」声明方式）。
  { ignores: ['dist/**', 'library/**', 'local/**', 'build/**', 'vite.config.ts', 'assets/scripts/cocos/**'] },
  ...createConfig({
    testDir: 'tests',
    buildToolDir: 'tools',
    browserDir: 'preview',
    // 页面全局合法入口登记（atb/no-unregistered-browser-global-export）：按「文件 + 精确属性名」逐条登记，
    // 新增观察入口须先在此登记再接线源码；测试专用入口以 t_ 前缀命名，双下划线等无级别形态不予登记。
    browserGlobalEntries: [
      {
        file: 'preview/main.ts',
        property: 't_idiomObservation',
        description: '测试构建只读观察快照：回传本局种子 seed、有界 RNG 记录 rngLog、格位武将快照 slot(index) 与敌军快照 monsters()，只读、不预置结果',
      },
    ],
    uiTest: { startup: 'idiom-defense serve', index: '/' },
  }),
];
