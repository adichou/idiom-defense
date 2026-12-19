import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { register } from 'node:module';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';

// REQ-20261218-001 合并实现：以原 preview.mjs 为准绳吸收原 preview.ts 单实例入口的全部职责
//（i_startPreview 已删除，battle/puzzle/merge 统一改走 i_startPreviewDev / i_stopPreviewDev）。

// 纯 node:test 进程没有 --experimental-strip-types 与 tsx 管线，虚拟 Node 以 import 加载
// scripts/serve-preview.ts（bin 声明入口）时需要类型剥离。这里以 data: 模块内联注册 loader
// hook：hook 源码随本文件可读，通过 import.meta.resolve 注入 vite 与 litenvi 门面的绝对地址
// （data: 模块没有层级基准，裸说明符不可用）。语义与 bin shebang 的
// --experimental-strip-types 一致：只剥类型标注，不改业务代码。
const f_hookSource = `
import { transformWithEsbuild } from '${import.meta.resolve('vite')}';
import fs from '${import.meta.resolve('litenvi-node/lite-fs.mjs')}';
import { fileURLToPath } from '${import.meta.resolve('node:url')}';
export async function load(fileUrl, context, nextLoad) {
  const url = new URL(fileUrl);
  if (!/\\.(ts|mts)$/.test(url.pathname)) return nextLoad(fileUrl, context);
  const code = fs.readFileSync(fileURLToPath(url), 'utf8');
  const transformed = await transformWithEsbuild(code, url.pathname, { loader: 'ts', format: 'esm' });
  return { format: 'module', source: transformed.code, shortCircuit: true };
}
`;
register(`data:text/javascript,${encodeURIComponent(f_hookSource)}`, import.meta.url);

// 预览实例：临时构建目录、虚拟 serve 子进程与其 close 终态。
type f_PreviewInstance = {
  outDir: string;
  server: ReturnType<typeof childProcess.spawn> | null;
  closed: ReturnType<typeof childProcess.waitForClose> | null;
};

// 构建目录放在系统临时目录的专属基地（build- 前缀），不放项目根：用例被超时或信号中断时
// node:test 不会执行 after 钩子，任何写在项目根里的构建目录都会以未跟踪目录的形式留在
// 工作区，触发合回前「工作区持续变化」拒绝；放到项目之外后，即使清理完全没跑，工作区也
// 保持干净，临时目录里的残留由下次启动的清扫与进程退出兜底处理。
const f_tmpBase = path.join(liteOs.tmpdir(), 'idiom-defense-ui-preview');

// 本进程内所有未回收的预览实例，每次 i_startPreviewDev 各登记一个。不再用单个槽位保存
// 「当前实例」：同文件多个用例各起一次预览时（如 stamina-revive 三例共享一个文件级
// after 钩子），单槽位会被后一次启动覆盖，先启动实例的构建目录就此脱离收尾范围——
// 这正是此前每次完整跑用例都在工作区泄漏 2 个 .ui-preview-dev-* 目录的根因。
const f_previews = new Set<f_PreviewInstance>();

// 收尾与清扫都属于「尽力而为」步骤：失败要如实记录（进测试输出），但不许中断其余清理、
// 也不反过来把用例判失败。此处打印即留痕，供排查时在测试日志里检索。
function f_noteIgnoredFailure(step: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`预览辅助「${step}」失败（已忽略，不阻塞用例）：${message}`);
}

// 进程退出兜底：after 钩子没执行（用例失败后 runner 直接退出等路径）也尽力删掉构建目录。
// exit 回调只能同步执行；临时基地在 lite-fs 排除清单内，删除落在真实磁盘。
process.on('exit', () => {
  for (const instance of f_previews) {
    try {
      fs.rmSync(instance.outDir, { recursive: true, force: true });
    } catch (error) {
      f_noteIgnoredFailure('进程退出清理构建目录', error);
    }
  }
});

// 工作区运行时依赖目录在项目根之外（多工作区共享 node_modules 符号链接），不加入
// lite-fs 排除清单会被内存卷遮蔽，npm 本地链接安装的依赖自检将找不到 litenvi-node。
// 目录查找沿固定三层展开，不写无界循环。
function f_sharedNodeModules(root: string): string {
  const ancestors = [root, path.dirname(root), path.dirname(path.dirname(root))];
  const hit = ancestors.find((directory) => fs.existsSync(path.join(directory, 'node_modules', 'litenvi-node')));
  assert.ok(hit, '未找到装好 litenvi-node 的 node_modules');
  return path.join(hit, 'node_modules');
}

// 启动前清扫基地里中断遗留的历史构建目录（修改时间早于 1 小时前的必非本进程产物；
// 本单最长的 campaign 用例约 7 分钟，远短于该阈值，不会误删并行运行中的目录）。
// 只扫基地一层且最多处理 200 项；基地读不到说明没有可清扫的残留，记一句后跳过。
function f_sweepStaleBuilds(): void {
  let entries: string[];
  try {
    entries = fs.readdirSync(f_tmpBase);
  } catch (error) {
    return f_noteIgnoredFailure('清扫历史构建目录（读基地）', error);
  }
  const staleBefore = Date.now() - 3_600_000;
  for (const name of entries.slice(0, 200)) {
    if (!name.startsWith('build-')) continue;
    const dir = path.join(f_tmpBase, name);
    try {
      if (fs.statSync(dir).mtimeMs < staleBefore) fs.rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      f_noteIgnoredFailure(`清扫历史构建目录 ${dir}`, error);
    }
  }
}

// 从临时构建启动开发口径预览（开发句柄与「模拟激励视频」在页面上可用），返回服务端口；
// 用例收尾统一调用 i_stopPreviewDev（停服务、复位门面、删构建目录）。
export async function i_startPreviewDev({
  openings = [],
}: {
  openings?: {
    level: number;
    chars: string[];
    idioms: string[];
    firstRefill?: { chars: string[]; idioms: string[] };
    rerollPool?: string[];
  }[];
} = {}): Promise<number> {
  const projectRoot = new URL('../../../', import.meta.url);
  fs.mkdirSync(f_tmpBase, { recursive: true });
  // macOS 的 tmpdir 是符号链接（/var/folders → /private/var/folders）：serve 入口会先
  // realpath 再读文件，排除清单必须同时收录两种写法，缺 realpath 形态会让资源读取
  // 被误判为内存卷路径而 404。其余平台两值相同，重复收录无副作用。
  const tmpBaseReal = fs.realpathSync(f_tmpBase);
  f_sweepStaleBuilds();
  const outDir = fs.mkdtempSync(path.join(f_tmpBase, 'build-'));
  // 登记先于构建：后续任一步（构建、虚拟安装、起服务、等就绪）抛错，
  // 都能被本函数的失败回收或用例文件的 after 钩子兜底清理，不留孤儿目录。
  const instance: f_PreviewInstance = { outDir, server: null, closed: null };
  f_previews.add(instance);
  try {
    await build({
      mode: 'development',
      // vite build 不随 mode 翻转 import.meta.env.DEV，显式声明以启用开发句柄——
      // 「模拟激励视频」与只读观察接口仅存在于开发构建
      // （preview/main.ts 的 import.meta.env.DEV 分支），复活等依赖模拟广告入口的结算
      // 行为只能经开发构建驱动，交互仍走真实页面点击。
      define: { 'import.meta.env.DEV': 'true' },
      build: { outDir },
      logLevel: 'silent',
    });

    // 只改临时构建的开局牌面，让页面用真实拼词逻辑处理指定场景。
    if (openings.length) {
      const file = path.join(outDir, 'assets/resources/config/levels.json');
      const levels = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const opening of openings) {
        const level = levels.find((item: { level: number }) => item.level === opening.level);
        assert.ok(level, `找不到开局夹具对应的第 ${opening.level} 关`);
        level.openingChars = opening.chars;
        level.openingIdioms = opening.idioms;
        if (opening.firstRefill) {
          level.refillChars[0] = opening.firstRefill.chars;
          level.refillIdioms[0] = opening.firstRefill.idioms;
        }
        if (opening.rerollPool) level.rerollPool = opening.rerollPool;
      }
      fs.writeFileSync(file, JSON.stringify(levels));
    }

    const root = fileURLToPath(projectRoot);
    // 临时基地一并加入排除清单：门面拦截的是本模块的调用面，vite 构建与 serve 读文件
    // 都落真实磁盘，排除后 mkdtempSync 与收尾 rmSync 也走真实侧，读写删除看到同一份目录。
    fs.t_mock({ exclude: [root, f_sharedNodeModules(root), f_tmpBase, tmpBaseReal] });
    liteHttp.t_mock();
    liteServer.t_mock();
    childProcess.t_mock();

    t_installNode();
    const prefix = '/mock/idiom-defense-install';
    const install = childProcess.spawnSync('npm', ['install', '-g', root, '--prefix', prefix], { cwd: root, encoding: 'utf8' });
    assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
    const server = childProcess.spawn('idiom-defense', ['serve', outDir], {
      cwd: root,
      env: { PATH: `${prefix}/bin`, PORT: '0' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    instance.server = server;
    let stderr = '';
    server.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    instance.closed = childProcess.waitForClose(server);

    // 就绪输出只用于同步，端口由服务门面提供。
    await Promise.race([
      once(server.stdout, 'data', { signal: AbortSignal.timeout(30_000) }),
      instance.closed.then(({ code }) => { throw new Error(stderr || `预览命令提前退出：${code}`); }),
    ]);
    const port = liteServer.t_port();
    assert.ok(port, '预览服务应绑定本地端口');
    return port;
  } catch (error) {
    // 启动中途失败立即回收全部登记实例：此时尚未返回端口，调用方的 t.after 多半
    // 还没注册（home/campaign 在拿到端口后才挂 after），不在这里收尾就必然泄漏。
    await i_stopPreviewDev();
    throw error;
  }
}

// 停一个实例：kill 后等 close，等待设 5 秒上限（正常 kill 后 close 立即到达），
// 防止异常情况下 after 钩子整体卡死；close 事件带 error 时如实记录后视为已收尾。
// 上限用 AbortSignal.timeout 计时：收尾兜底必须走真实时间（时钟被 mock 冻结时也到点），
// 且不保留事件循环存活（与原 setTimeout(...).unref() 等效），也与上方就绪等待的用法一致。
async function f_stopInstance(instance: f_PreviewInstance): Promise<void> {
  instance.server?.kill();
  if (!instance.closed) return;
  await Promise.race([
    instance.closed.then(
      () => undefined,
      (error) => f_noteIgnoredFailure(`停预览服务 ${instance.outDir}`, error),
    ),
    new Promise((resolve) => { AbortSignal.timeout(5_000).addEventListener('abort', resolve, { once: true }); }),
  ]);
}

// 用例文件的 after 钩子统一收尾：停掉全部登记实例、复位门面并删除全部构建目录。
// 门面 t_unmock 对未 mock 状态均安全，直接调用；停服与删目录逐实例处理，
// 任何一步失败都记录后继续，保证剩余清理不被跳过。
export async function i_stopPreviewDev(): Promise<void> {
  const instances = [...f_previews];
  f_previews.clear();
  for (const instance of instances) {
    try {
      await f_stopInstance(instance);
    } catch (error) {
      f_noteIgnoredFailure(`停预览服务 ${instance.outDir}`, error);
    }
  }
  childProcess.t_unmock();
  liteServer.t_unmock();
  liteHttp.t_unmock();
  fs.t_unmock();
  for (const instance of instances) {
    try {
      fs.rmSync(instance.outDir, { recursive: true, force: true });
    } catch (error) {
      f_noteIgnoredFailure(`删除构建目录 ${instance.outDir}`, error);
    }
  }
}
