import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bootstrap } from "../packages/cli/src/bootstrap";
import { createJITBundler } from "../packages/compiler/src/index";

const root = await mkdtemp(join(tmpdir(), "fe-docs-"));
const repo = join(import.meta.dir, "..");
const name = "@alacrium/fe-invoices";
const client = "@alacrium/fe-sdk";

try {
  await Bun.write(join(root, "configs/platform.json"), JSON.stringify({ routes: {}, packages: {} }));
  await Bun.write(join(root, "configs/fe.config.json"), "{}");
  for (const target of ["sdk", "invoices"]) {
    const source = join(repo, "sandbox/alacrium-" + target);
    for (const part of ["package.json", "src"]) {
      await cp(join(source, part), join(root, target, part), { recursive: true });
    }
  }
  for (const target of ["sdk", "invoices"]) {
    const result = Bun.spawnSync([process.execPath, join(repo, "packages/cli/src/index.ts"), "publish", target], {
      cwd: root, env: { ...process.env, TEMP: root },
    });
    assert.equal(result.exitCode, 0, result.stderr.toString());
    const transcript = result.stdout.toString();
    console.log(transcript);
    if (target === "invoices") {
      const home = await Bun.file(join(import.meta.dir, "site/index.html")).text();
      const excerpt = home.replaceAll("<wbr>", "").split("$ fe publish invoices</b>\n")[1]?.split("</code>")[0];
      assert.ok(excerpt);
      for (const line of excerpt.split("\n")) assert.ok(transcript.split("\n").includes(line), line);
      const page = await Bun.file(join(import.meta.dir, "site/concepts/source.html")).text();
      assert.ok(page.replaceAll("<wbr>", "").includes(transcript.slice(transcript.indexOf("Published "), transcript.indexOf("\n\n"))));
    }
  }
  const { ctx } = await bootstrap(root);
  const manifest = await ctx.adapters.manifest.read();
  const { version } = await Bun.file(join(root, "invoices/package.json")).json();
  const entry = manifest.packages[name]!.versions[version]!;
  assert.deepEqual(manifest.routes, {});
  assert.ok(entry.deps[client]);
  const storage = ctx.adapters.sourceStorage;
  const source = await storage.fetchFile("invoices", version, "index.ts");
  assert.equal(source, await Bun.file(join(root, "invoices/src/index.ts")).text());
  let reads = 0;
  const jit = createJITBundler({
    external: [client],
    storage: {
      ...storage,
      async fetchFile(slug, release, path) {
        reads++;
        return storage.fetchFile(slug, release, path);
      },
    },
  });
  const request = async () => {
    const response = await jit.handle(new Request("http://localhost" + entry.url));
    assert.ok(response?.ok);
    assert.match(response.headers.get("content-type") ?? "", /javascript/);
    return response.text();
  };
  const first = await request();
  const cold = reads;
  assert.equal(cold, 2);
  assert.notEqual(first, source);
  assert.ok(first.includes(client));
  assert.equal(await request(), first);
  assert.equal(reads, cold);
  console.log({ cold, repeat: reads - cold, route: entry.url });
} finally {
  await rm(root, { recursive: true, force: true });
}
