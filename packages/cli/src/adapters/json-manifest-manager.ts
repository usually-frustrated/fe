import { join } from "path";
import { readFileSync, renameSync, writeFileSync } from "fs";
import type { ManifestManager, PlatformConfig } from "@fe/core";
import { dependencies, snapshot } from "../deployment/compose";
import { withManifestLock } from "../deployment/lock";

export function createJsonManifestManager(root: string, manifestPath: string): ManifestManager {
  const path = join(root, manifestPath);
  const read = (): PlatformConfig => JSON.parse(readFileSync(path, "utf8"));

  function write(config: PlatformConfig) {
    const temp = path + "." + crypto.randomUUID();
    writeFileSync(temp, JSON.stringify(config, null, 2) + "\n");
    renameSync(temp, path);
  }

  return {
    async read() {
      return read();
    },
    async write(config) {
      write(config);
    },
    registerPackage(specifier, version, entry) {
      return withManifestLock(root, async () => {
        const registry = read();
        const pkg = registry.packages[specifier] ??= { versions: {} };
        if (Object.keys(pkg.versions).length) {
          const live = snapshot(registry);
          const selected = live.packages[specifier]?.versions[version];
          if (selected && (selected.url !== entry.url ||
            JSON.stringify(pkg.versions[version].deps) !== JSON.stringify(entry.deps))) {
            throw new Error(`Cannot replace active release ${specifier}@${version}`);
          }
          const pins = dependencies(live);
          if (pins[specifier]) registry.release = { ...registry.release, dependencies: pins };
        }
        pkg.versions[version] = entry;
        write(registry);
      });
    },
  };
}
