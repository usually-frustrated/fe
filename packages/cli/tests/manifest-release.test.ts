import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliContext, PlatformConfig } from "@fe/core";
import { bootstrap } from "../src/bootstrap";
import { change, current, prepare } from "../src/deployment/store";
import { createServeHandler } from "../src/plugins/serve";

const name = "@dispatch/fe-summary";
const sdk = "@dispatch/fe-sdk";
const v1 = name + "@1.0.0";
const v2 = name + "@2.0.0";
let root: string;
let ctx: CliContext;
let registry: PlatformConfig;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "fe-manifest-"));
  await Bun.write(join(root, "configs/fe.config.json"), '{"manifestPath":"website.json"}');
  ctx = (await bootstrap(root)).ctx;
  registry = {
    routes: { "/report": v1 },
    packages: {
      [name]: { versions: {
        "1.0.0": { url: "/one.js", deps: { [sdk]: "^1.0.0" } },
        "2.0.0": { url: "/two.js", deps: {} },
      } },
      [sdk]: { versions: { "1.0.0": { url: "/sdk.js", deps: {} } } },
    },
  };
  await ctx.adapters.manifest.write(registry);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("inspect and an already running server follow the configured file alone", async () => {
  await Bun.write(join(root, ".fe/deployments/active.json"), "ignored legacy state");
  const serve = await createServeHandler(ctx);
  const check = async (expected: string) => {
    const cli = Bun.spawnSync([process.execPath, join(import.meta.dir, "../src/index.ts"), "inspect", "--json"], { cwd: root });
    expect(cli.exitCode).toBe(0);
    const declared = JSON.parse(cli.stdout.toString()).routes;
    const file = await Bun.file(join(root, "website.json")).json();
    const response = await serve(new Request("http://example.test/_fe/active.json"));
    const runtime = await response.json();
    expect(declared["/report"]).toBe(expected);
    expect(file.routes).toEqual(declared);
    expect(runtime.routes).toEqual(declared);
    expect(runtime.release).toBeUndefined();
  };
  const preview = await prepare(ctx, "/report", v2);
  await check(v1);
  await change(ctx, "activate", preview.id);
  await check(v2);
  await change(ctx, "rollback", "/report");
  await check(v1);
  const stale = await prepare(ctx, "/report", v2);
  registry.routes["/report"] = v2;
  await Bun.write(join(root, "website.json"), JSON.stringify(registry));
  await check(v2);
  await expect(change(ctx, "activate", stale.id)).rejects.toThrow("Stale");
});

test("publishing a compatible SDK cannot change the live or restored report", async () => {
  const preview = await prepare(ctx, "/report", v2);
  await ctx.adapters.manifest.registerPackage(sdk, "1.1.0", { url: "/next.js", deps: {} });
  expect((await current(ctx)).packages[sdk].versions["1.0.0"]).toBeDefined();
  await change(ctx, "activate", preview.id);
  await change(ctx, "rollback", "/report");
  const restored = await ctx.adapters.manifest.read();
  expect(restored.release?.dependencies).toEqual({ [sdk]: "1.0.0" });
  expect(restored.packages[sdk].versions["1.1.0"]).toBeDefined();
  expect(restored.packages[name].versions["1.0.0"].deps[sdk]).toBe("^1.0.0");
});

test("editing a previewed URL prevents activation without modifying the registry", async () => {
  const preview = await prepare(ctx, "/report", v2);
  registry.packages[name].versions["2.0.0"].url = "/changed.js";
  await ctx.adapters.manifest.write(registry);
  await expect(change(ctx, "activate", preview.id)).rejects.toThrow("changed since preview");
  expect(await ctx.adapters.manifest.read()).toEqual(registry);
});
