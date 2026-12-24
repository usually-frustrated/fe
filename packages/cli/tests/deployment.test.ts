import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliContext, PlatformConfig } from "@fe/core";
import { bootstrap } from "../src/bootstrap";
import { prepare, change, current } from "../src/deployment/store";
import { createServeHandler } from "../src/plugins/serve";

let root: string;
let ctx: CliContext;
let config: PlatformConfig;
const report = "@test/fe-report";
const orders = "@test/fe-orders";
const sdk = "@test/fe-sdk";
const v1 = "1.0.0";
const v2 = "2.0.0";
const ref = (name: string, version: string) => name + "@" + version;

function register(name: string, version: string, deps: Record<string, string> = {}) {
  const pkg = config.packages[name] ??= { versions: {} };
  pkg.versions[version] = { url: "/assets/" + name + "/" + version + ".js", deps };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "fe-deploy-"));
  await Bun.write(join(root, "configs/fe.config.json"), "{}");
  ctx = (await bootstrap(root)).ctx;
  config = { routes: { "/report": ref(report, v1) }, packages: {} };
  register(sdk, v1);
  register(report, v1, { [sdk]: "^1.0.0" });
  register(report, v2);
  register(orders, v1);
  await ctx.adapters.manifest.write(config);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("preview, serve and rollback use one unmodified shell, even after restart", async () => {
  const shell = join(root, "shell/dist/index.html");
  await Bun.write(join(root, "shell/package.json"), "{}");
  await Bun.write(join(root, "shell/src/index.ts"), "export const ready = true;");
  await Bun.write(join(root, "shell/index.html"), "<head><!-- __PLATFORM_CONFIG__ --></head>");
  await ctx.commands.get("build")!.run(["shell"]);
  const html = await Bun.file(shell).text();
  expect(html).toContain(ref(report, v1));
  const serve = await createServeHandler(ctx);
  const get = (path: string) => serve(new Request("http://localhost" + path));
  const preview = await prepare(ctx, "/report", ref(report, v2));
  expect(await (await get("/")).text()).toContain(ref(report, v1));
  expect((await (await get("/_fe/active.json")).json()).routes).toEqual(config.routes);
  const proposed = await get(preview.url);
  expect(proposed.headers.get("cache-control")).toBe("no-store");
  expect((await proposed.json()).routes["/report"]).toBe(preview.target);
  const isolated = await createServeHandler(ctx, preview.id);
  const pinned = await isolated(new Request("http://preview/_fe/active.json"));
  expect((await pinned.json()).packages[report].versions[v2].url).toStartWith("http://preview/assets/");
  const served = await (await isolated(new Request("http://localhost/"))).text();
  expect(served).toContain(preview.target);
  expect(served).not.toContain("http://preview");
  expect(await (await isolated(new Request("http://localhost/report"))).text()).toContain(preview.target);
  await change(ctx, "activate", preview.id);
  expect(await (await get("/report")).text()).toContain(preview.target);
  expect((await get("/missing")).status).toBe(404);
  expect(await (await get("/index.html")).text()).toContain(preview.target);
  const registry = await ctx.adapters.manifest.read();
  expect(registry.routes["/report"]).toBe(preview.target);
  expect(registry.packages).toEqual(config.packages);
  expect(await (await get("/")).text()).not.toContain('"history"');
  await rm(join(root, ".fe"), { recursive: true });
  const restart = (await bootstrap(root)).ctx;
  await change(restart, "rollback", "/report");
  expect((await (await get("/_fe/active.json")).json()).routes["/report"]).toBe(ref(report, v1));
  expect(await Bun.file(shell).text()).toBe(html);
});

test("rejects stale previews and preserves other routes through rollback", async () => {
  const a = await prepare(ctx, "/orders", ref(orders, v1));
  const b = await prepare(ctx, "/report", ref(report, v2));
  await change(ctx, "activate", b.id);
  await expect(change(ctx, "activate", a.id)).rejects.toThrow("Stale");
  await change(ctx, "activate", (await prepare(ctx, "/orders", ref(orders, v1))).id);
  await change(ctx, "rollback", "/report");
  expect((await current(ctx)).routes).toEqual({ "/orders": ref(orders, v1), "/report": ref(report, v1) });
  await change(ctx, "rollback", "/orders");
  expect((await current(ctx)).routes).toEqual(config.routes);
  await expect(change(ctx, "rollback", "/orders")).rejects.toThrow("No previous");
});

test("publication cannot advance a prepared dependency or change an unrelated route", async () => {
  const a = await prepare(ctx, "/orders", ref(orders, v1));
  await change(ctx, "activate", a.id);
  const b = await prepare(ctx, "/report", ref(report, v1));
  await ctx.adapters.manifest.registerPackage(sdk, "1.1.0", { url: "/new.js", deps: {} });
  await change(ctx, "activate", b.id);
  const snapshot = await current(ctx);
  expect(Object.keys(snapshot.packages[sdk].versions)).toEqual([v1]);
  expect(snapshot.packages[report].versions[v1].deps[sdk]).toBe(v1);
  await change(ctx, "activate", (await prepare(ctx, "/orders", ref(orders, v1))).id);
  expect((await current(ctx)).packages[sdk]).toEqual(snapshot.packages[sdk]);
});

test("unavailable and conflicting selections leave the active snapshot intact", async () => {
  await change(ctx, "activate", (await prepare(ctx, "/report", ref(report, v2))).id);
  config = await ctx.adapters.manifest.read();
  register(sdk, v2);
  register(orders, v2, { [sdk]: v2 });
  await ctx.adapters.manifest.write(config);
  await change(ctx, "activate", (await prepare(ctx, "/orders", ref(orders, v2))).id);
  const before = await ctx.adapters.manifest.read();
  await expect(change(ctx, "rollback", "/report")).rejects.toThrow("Conflicting");
  await expect(prepare(ctx, "/report", ref(report, v1))).rejects.toThrow("Conflicting");
  await expect(prepare(ctx, "/report", ref(report, "9.0.0"))).rejects.toThrow("Unknown release");
  await expect(change(ctx, "activate", "../bad")).rejects.toThrow("Unknown preview");
  expect(await ctx.adapters.manifest.read()).toEqual(before);
});

test("local source cannot be overwritten under an existing version", async () => {
  const storage = ctx.adapters.sourceStorage;
  await Bun.write(join(root, "src/index.ts"), "export const a = 1");
  await storage.upload("orders", v1, join(root, "src"));
  await Bun.write(join(root, "src/index.ts"), "export const a = 2");
  await expect(storage.upload("orders", v1, join(root, "src"))).rejects.toThrow("already published");
  expect(await storage.fetchFile("orders", v1, "index.ts")).toBe("export const a = 1");
});


test("publish resolves a nested workspace dependency before preview", async () => {
  const dir = join(root, "apps/orders");
  await Bun.write(join(root, "apps/sdk/package.json"), JSON.stringify({ name: sdk, version: v1 }));
  await Bun.write(join(dir, "package.json"), JSON.stringify({
    name: orders, version: v2, devDependencies: { [sdk]: "workspace:*" },
  }));
  await Bun.write(join(dir, "src/index.ts"), 'export { format } from "@test/fe-sdk";');
  await ctx.commands.get("publish")!.run(["apps/orders"]);
  const preview = await prepare(ctx, "/orders", ref(orders, v2));
  await change(ctx, "activate", preview.id);
  expect((await current(ctx)).packages[orders].versions[v2].deps).toEqual({ [sdk]: v1 });
});