import { join } from "path";
import { cpSync, mkdirSync, existsSync, readdirSync, readFileSync } from "fs";
import type { SourceStorage } from "@fe/core";

/** Local filesystem SourceStorage adapter storing files at `<root>/<sourcesDir>/<slug>/<version>/`. */

function walkDir(current: string, prefix: string, results: string[]): void {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walkDir(join(current, entry.name), rel, results);
    else results.push(rel);
  }
}

async function localListFiles(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  walkDir(dir, "", results);
  return results;
}

export function createLocalSourceStorage(root: string, sourcesDir: string): SourceStorage {
  const sourcesRoot = join(root, sourcesDir);

  function pkgPath(slug: string, version: string): string {
    return join(sourcesRoot, slug, version);
  }

  return {
    async upload(slug, version, srcDir) {
      const dest = pkgPath(slug, version);
      mkdirSync(pkgPath(slug, "."), { recursive: true });
      if (existsSync(dest)) throw new Error(`Source already published: ${slug}@${version}. Choose a new version.`);
      mkdirSync(dest);
      cpSync(srcDir, dest, { recursive: true });
      return join(sourcesDir, slug, version);
    },

    async fetchFile(slug, version, relativePath) {
      const filePath = join(pkgPath(slug, version), relativePath);
      if (!existsSync(filePath)) return null;
      return readFileSync(filePath, "utf8");
    },

    listFiles: (slug, version) => localListFiles(pkgPath(slug, version)),
  };
}
