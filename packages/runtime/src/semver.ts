function parseSemver(v: string): [number, number, number] {
  const parts = v.split(".").map(Number);
  return [parts[0], parts[1], parts[2]];
}

export function satisfies(version: string, range: string): boolean {
  if (!range.startsWith("^")) return version === range;
  const [vMaj, vMin, vPatch] = parseSemver(version);
  const [rMaj, rMin, rPatch] = parseSemver(range.slice(1));
  if (rMaj > 0) {
    if (vMaj !== rMaj) return false;
    if (vMin < rMin) return false;
    if (vMin === rMin && vPatch < rPatch) return false;
    return true;
  }
  if (rMin > 0) {
    if (vMaj !== 0 || vMin !== rMin) return false;
    return vPatch >= rPatch;
  }
  return vMaj === 0 && vMin === 0 && vPatch === rPatch;
}

export function resolveVersion(versions: string[], range: string): string | null {
  const matching = versions.filter((v) => satisfies(v, range));
  if (matching.length === 0) return null;
  matching.sort((a, b) => {
    const [aMaj, aMin, aPatch] = parseSemver(a);
    const [bMaj, bMin, bPatch] = parseSemver(b);
    return bMaj - aMaj || bMin - aMin || bPatch - aPatch;
  });
  return matching[0];
}

export interface PackageRegistryEntry {
  versions: Record<string, { url: string; deps: Record<string, string> }>;
}

export function resolveDependencyGraph(
  packages: Record<string, PackageRegistryEntry>,
  specifier: string,
  version: string,
  resolved: Map<string, string> = new Map(),
  resolvedVersions: Map<string, string> = new Map(),
): Map<string, string> {
  if (resolved.has(specifier)) {
    const existing = resolvedVersions.get(specifier);
    if (existing !== version) {
      throw new Error(`Version conflict for ${specifier}: resolved ${existing}, requested ${version}`);
    }
    return resolved;
  }

  const pkg = packages[specifier];
  if (!pkg) throw new Error(`Unknown package: ${specifier}`);
  const ver = pkg.versions[version];
  if (!ver) throw new Error(`Unknown version ${version} for ${specifier}`);

  resolved.set(specifier, ver.url);
  resolvedVersions.set(specifier, version);

  for (const [depSpec, depRange] of Object.entries(ver.deps)) {
    if (resolved.has(depSpec)) {
      const existing = resolvedVersions.get(depSpec)!;
      if (!satisfies(existing, depRange)) {
        throw new Error(
          `Version conflict for ${depSpec}: resolved ${existing}, but ${specifier}@${version} requires ${depRange}`,
        );
      }
      continue;
    }
    const depPkg = packages[depSpec];
    if (!depPkg) throw new Error(`Unknown dep: ${depSpec}`);
    const depVersion = resolveVersion(Object.keys(depPkg.versions), depRange);
    if (!depVersion) throw new Error(`No version of ${depSpec} satisfies ${depRange}`);
    resolveDependencyGraph(packages, depSpec, depVersion, resolved, resolvedVersions);
  }

  return resolved;
}
