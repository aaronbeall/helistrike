import { fork } from "node:child_process";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Only the local dev server can start a single named bake. */
function previewBaker(): Plugin {
  return {
    name: "test-map-baker",
    apply: "serve",
    // Keep newly baked public files discoverable without reloading the browser.
    hotUpdate({ file }) {
      if (/\/public\/(test-maps\/|artwork\/[^/]+-chart\.png)/.test(file)) return [];
    },
    configureServer(server) {
      let busy = false;
      server.middlewares.use("/__preview/rebuild", (req, res) => {
        const reply = (status: number, message: string) => {
          if (!res.destroyed) res.writeHead(status, { "Content-Type": "text/plain" }).end(message);
        };
        if (req.method !== "POST" || req.headers["x-preview-bake"] !== "1" ||
            req.headers.origin !== "http://" + req.headers.host ||
            !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? ""))
          return reply(403, "Use the local Vite server");
        const id = new URL(req.url ?? "/", "http://localhost").searchParams.get("id");
        if (!id || !/^[a-z0-9_]{1,64}$/.test(id)) return reply(400, "Invalid map ID");
        if (busy) return reply(409, "Another preview is baking");
        busy = true;
        const root = server.config.root;
        const child = fork(resolve(root, "scripts/bake-terrain.mjs"), [id, "--force"], {
          cwd: root, execArgv: [], windowsHide: true,
        });
        const cancel = () => { if (child.exitCode === null) child.kill(); };
        res.once("close", cancel);
        server.httpServer?.once("close", cancel);
        child.once("error", error => server.config.logger.error(error.message));
        child.once("close", code => {
          busy = false;
          res.off("close", cancel);
          server.httpServer?.off("close", cancel);
          reply(code === 0 ? 200 : 500, code === 0 ? "Built" : "Bake failed · see Vite console");
        });
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [previewBaker()],
  server: { port: 5174 },
});
