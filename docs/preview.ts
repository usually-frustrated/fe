import { join } from "node:path";

const site = join(import.meta.dir, "site");
const files = new Set(new Bun.Glob("**/*").scanSync({ cwd: site, onlyFiles: true }));
const inputs = ["concepts.ts", "build-concepts.ts", "../sandbox/alacrium-host/configs/platform.json", "../sandbox/alacrium-host/configs/runtime.json",
  ...new Bun.Glob("standards/*.md").scanSync({ cwd: import.meta.dir })];
let built = "";

function refreshConcepts() {
  const revision = inputs.map(path => Bun.file(join(import.meta.dir, path)).lastModified).join("-");
  if (built === revision) return true;
  const result = Bun.spawnSync([process.execPath, "build-concepts.ts"], { cwd: import.meta.dir });
  if (result.exitCode !== 0) {
    console.error(result.stderr.toString());
    return false;
  }
  built = revision;
  return true;
}

export function preview(port = 4180) {
  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    fetch(req) {
      const path = new URL(req.url).pathname.slice(1);
      const relative = !path || path.endsWith("/") ? path + "index.html" : path;
      if (import.meta.main && relative.startsWith("concepts/") && relative.endsWith(".html") && !refreshConcepts()) {
        return new Response("Concept build failed. Check the preview terminal.", { status: 500 });
      }
      const name = files.has(relative) ? relative : relative + ".html";
      if (!files.has(name)) return new Response("Not found", { status: 404 });
      return new Response(Bun.file(join(site, name)), { headers: { "Cache-Control": "no-store" } });
    },
  });
}

if (import.meta.main) console.log(preview().url.href);
