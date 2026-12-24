import type { CliContext, Hooks, PlatformConfig, Provenance } from "@fe/core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compose, dependencies, snapshot } from "./compose";
import { assertSpecifierAllowed } from "../allowed-sources";
import { stableStringify } from "../provenance";
import { withManifestLock } from "./lock";

interface Preview {
  base: string;
  route: string;
  config: PlatformConfig;
  provenance?: Provenance;
}

const folder = (ctx: CliContext) => join(ctx.root, ".fe", "deployments");

function fingerprint(config: PlatformConfig, revision?: string) {
  return new Bun.CryptoHasher("sha256").update(stableStringify([revision, config])).digest("hex");
}

export async function current(ctx: CliContext) {
  return snapshot(await ctx.adapters.manifest.read());
}

export function candidate(ctx: CliContext, id: string): Preview {
  const path = join(folder(ctx), id + ".json");
  if (!/^[a-f0-9-]{36}$/.test(id) || !existsSync(path)) throw new Error("Unknown preview");
  return JSON.parse(readFileSync(path, "utf8"));
}

export async function prepare(ctx: CliContext, route: string, target: string, provenance?: Provenance) {
  if (!/^\/(?!\/)[^?#\s]*$/.test(route) || !target) throw new Error("Expected an exact route and release");
  if (ctx.platform?.config.allowedSources) {
    const at = target.lastIndexOf("@");
    const specifier = at > 0 ? target.slice(0, at) : target;
    const sourceUri =
      (ctx.platform.target ? ctx.platform.config.targets?.[ctx.platform.target]?.storage : undefined) ??
      ctx.platform.uri;
    assertSpecifierAllowed(specifier, sourceUri, ctx.platform.config.allowedSources);
  }
  const registry = await ctx.adapters.manifest.read();
  const active = snapshot(registry);
  const config = compose(active, route, target, { ...registry, release: undefined });
  const base = fingerprint(active, registry.release?.revision);
  const id = crypto.randomUUID();
  mkdirSync(folder(ctx), { recursive: true });
  const preview: Preview = { base, route, config, ...(provenance ? { provenance } : {}) };
  writeFileSync(join(folder(ctx), id + ".json"), JSON.stringify(preview), { flag: "wx" });
  return { id, route, target, url: "/_fe/preview/" + id + ".json", ...(provenance ? { provenance } : {}) };
}

function prior(config: PlatformConfig, route: string) {
  const target = config.routes[route] ?? null;
  const graph = compose({ routes: {}, packages: {} }, route, target ?? undefined, config);
  return { target, dependencies: dependencies(graph) };
}

export async function change(ctx: CliContext, action: "activate" | "rollback", value: string, hooks?: Hooks, provenance?: Provenance) {
  return withManifestLock(ctx.root, async () => {
    const registry = await ctx.adapters.manifest.read();
    const active = snapshot(registry);
    const history = structuredClone(registry.release?.history ?? {});
    let route: string;
    let config: PlatformConfig;
    if (action === "activate") {
      const preview = candidate(ctx, value);
      if (preview.base !== fingerprint(active, registry.release?.revision)) {
        throw new Error("Stale preview. Preview again against the active release.");
      }
      route = preview.route;
      config = preview.config;
      (history[route] ??= []).push(prior(active, route));
    } else {
      route = value;
      const previous = history[route]?.pop();
      if (!previous) throw new Error("No previous release for " + route);
      if (!history[route].length) delete history[route];
      const source = { ...registry, release: { dependencies: previous.dependencies } };
      config = compose(active, route, previous.target ?? undefined, source);
      const restored = prior(config, route);
      if (stableStringify(restored) !== stableStringify(previous)) {
        throw new Error("Conflicting dependencies for " + route);
      }
    }
    const revision = crypto.randomUUID();
    const release = { revision, dependencies: dependencies(config), history, ...(provenance ? { provenance } : {}) };
    const next = { ...registry, routes: config.routes, release };
    if (fingerprint(snapshot(next)) !== fingerprint(config)) {
      throw new Error("Release changed since preview. Preview again.");
    }
    const target = config.routes[route] ?? null;
    await hooks?.callHook("release:before", {
      action,
      route,
      target,
      previewId: action === "activate" ? value : undefined,
      revision,
    });
    await ctx.adapters.manifest.write(next);
    return { revision, route, target, ...(provenance ? { provenance } : {}) };
  });
}
