import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

/**
 * 页面入口按构建模式门控（BUG-20261217-002 SPEC-4/SPEC-5）：
 * - 正式构建（npm run build，mode production）只打包游戏主页 index.html，
 *   诊断页 /diagnostics.html 不进产物，serve 正式目录访问返回 404（SPEC-5）。
 * - 测试/开发构建（mode development，与 tests/ui/support/preview.mjs 的
 *   i_startPreviewDev 同口径）额外打包 diagnostics.html（SPEC-4），页面模块
 *   import 生产内核（validateConfigs / Rng / GameSession / PathTrack）真实执行。
 */
export default defineConfig(({ mode }) => ({
  root: "preview",
  publicDir: false,
  server: { host: "0.0.0.0", port: 5173, fs: { allow: [".."] } },
  plugins: [
    {
      name: "local-game-assets",
      configureServer(server) {
        server.middlewares.use("/assets/resources", async (req, res, next) => {
          const { readFile } = await import("node:fs/promises");
          const path = (req.url ?? "").split("?")[0];
          if (!/^\/(config|ui)\/[a-zA-Z-]+\.json$/.test(path)) return next();
          try {
            const data = await readFile(
              fileURLToPath(
                new URL(`./assets/resources${path}`, import.meta.url),
              ),
            );
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(data);
          } catch {
            next();
          }
        });
      },
      async generateBundle() {
        const { readFile, readdir } = await import("node:fs/promises");
        for (const folder of ["config", "ui"]) {
          const dir = new URL(`./assets/resources/${folder}/`, import.meta.url);
          for (const file of await readdir(dir)) {
            if (!file.endsWith(".json")) continue;
            this.emitFile({
              type: "asset",
              fileName: `assets/resources/${folder}/${file}`,
              source: await readFile(new URL(file, dir)),
            });
          }
        }
      },
    },
  ],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./preview/index.html", import.meta.url)),
        // 仅测试/开发构建暴露诊断页入口；正式构建不打包该页（SPEC-5）
        ...(mode !== "production"
          ? { diagnostics: fileURLToPath(new URL("./preview/diagnostics.html", import.meta.url)) }
          : {}),
      },
    },
  },
}));
