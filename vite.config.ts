import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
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
  build: { outDir: "../dist", emptyOutDir: true },
});
