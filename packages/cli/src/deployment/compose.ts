import type { PackageEntry, PlatformConfig } from "@fe/core";
import { parseSpecVersion } from "@fe/specifier";
import { resolveVersion } from "@fe/runtime/semver";

export function compose(base: PlatformConfig, path: string, target: string | undefined, source: PlatformConfig) {
  const routes = { ...base.routes };
  delete routes[path];
  const packages: Record<string, PackageEntry> = Object.create(null);
  const selected = new Map<string, string>();

  function include(config: PlatformConfig, ref: string) {
    const { specifier, version } = parseSpecVersion(ref);
    const entry = config.packages[specifier]?.versions?.[version];
    if (!version || !entry?.url) throw new Error(`Unknown release: ${ref}`);
    const prior = selected.get(specifier);
    if (prior) {
      if (prior !== version || packages[specifier]!.versions[prior]!.url !== entry.url) {
        throw new Error(`Conflicting releases for ${specifier}: ${prior} and ${version}`);
      }
      return;
    }
    selected.set(specifier, version);
    const deps: Record<string, string> = Object.create(null);
    packages[specifier] = { versions: { [version]: { ...entry, deps } } };
    for (const [name, range] of Object.entries(entry.deps)) {
      const pinned = config.release?.dependencies[name];
      const versions = pinned ? [pinned] : Object.keys(config.packages[name]?.versions ?? {});
      const active = selected.get(name);
      const resolved = active && versions.includes(active) && resolveVersion([active], range)
        ? active : resolveVersion(versions, range);
      if (!resolved) throw new Error(`${ref} requires unavailable ${name}@${range}`);
      deps[name] = resolved;
      include(config, name + "@" + resolved);
    }
  }

  for (const ref of Object.values(routes)) include(base, ref);
  if (base.devtools) include(base, base.devtools);
  for (const ref of base.preload ?? []) include(base, ref);
  if (target) {
    include(source, target);
    routes[path] = target;
  }
  const { release, ...runtime } = base;
  return { ...runtime, routes, packages };
}


export function snapshot(registry: PlatformConfig): PlatformConfig {
  return compose(registry, "", undefined, registry);
}

export function dependencies(config: PlatformConfig) {
  const result: Record<string, string> = Object.create(null);
  for (const pkg of Object.values(config.packages)) {
    for (const entry of Object.values(pkg.versions)) Object.assign(result, entry.deps);
  }
  return result;
}
