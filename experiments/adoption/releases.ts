import { join } from "node:path";
import { bootstrap } from "../../packages/cli/src/bootstrap";
import { createServeHandler } from "../../packages/cli/src/plugins/serve";

const name = "@dispatch/fe-summary";
const repo = join(import.meta.dir, "../..");

export async function releases(dir: string) {
  await Bun.write(join(dir, "configs/fe.config.json"), "{}");
  await Bun.write(join(dir, "configs/platform.json"), '{"routes":{},"packages":{}}');
  const runtime = await Bun.build({
    entrypoints: [join(repo, "packages/runtime/src/index.ts")],
    minify: true, target: "browser",
  });
  if (!runtime.success) throw new AggregateError(runtime.logs);
  const code = await runtime.outputs[0]!.text();
  const { ctx } = await bootstrap(dir);
  const storage = ctx.adapters.sourceStorage;
  let reads = 0;
  ctx.adapters.sourceStorage = {
    ...storage,
    async fetchFile(slug, version, path) {
      reads++;
      return storage.fetchFile(slug, version, path);
    },
  };
  const handle = await createServeHandler(ctx);
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      const headers = { "Access-Control-Allow-Origin": "*" };
      if (path === "/runtime.js") return new Response(code, {
        headers: { ...headers, "Content-Type": "application/javascript" },
      });
      const response = await handle(req);
      response.headers.set("Access-Control-Allow-Origin", "*");
      return response;
    },
  });
  return {
    origin: server.url.origin,
    reads: () => reads,
    stop: () => server.stop(true),
    async publish(version: string, source: string) {
      const start = performance.now();
      await Bun.write(join(dir, "summary/package.json"), JSON.stringify({ name, version }));
      await Bun.write(join(dir, "summary/src/index.ts"), source);
      command("publish", "summary");
      return Math.round(performance.now() - start);
    },
    preview: (version: string) => command("preview", "/report", name + "@" + version),
    activate: (id: string) => command("activate", id),
    rollback: () => command("rollback", "/report"),
  };

  function command(...args: string[]) {
    const result = Bun.spawnSync([process.execPath, join(repo, "packages/cli/src/index.ts"), ...args], { cwd: dir });
    if (result.exitCode) throw Error(result.stderr.toString());
    if (args[0] !== "publish") return JSON.parse(result.stdout.toString());
  }
}
