import { describe, expect, test } from "bun:test";
import { resolveDependencyGraph, type PackageRegistryEntry } from "./semver";

const basePackages = (extra: Record<string, PackageRegistryEntry> = {}): Record<string, PackageRegistryEntry> => ({
  "@fe/sdk": {
    versions: {
      "1.2.0": { url: "/sdk/1.2.0.js", deps: {} },
      "2.0.0": { url: "/sdk/2.0.0.js", deps: {} },
    },
  },
  "@fe/a": {
    versions: {
      "1.0.0": { url: "/a/1.0.0.js", deps: { "@fe/sdk": "^1.0.0" } },
    },
  },
  ...extra,
});

describe("resolveDependencyGraph", () => {
  test("resolves compatible diamond dependencies once", () => {
    const packages = basePackages({
      "@fe/b": {
        versions: {
          "1.0.0": { url: "/b/1.0.0.js", deps: { "@fe/a": "^1.0.0", "@fe/sdk": "^1.1.0" } },
        },
      },
    });
    const map = resolveDependencyGraph(packages, "@fe/b", "1.0.0");
    expect(map.get("@fe/b")).toBe("/b/1.0.0.js");
    expect(map.get("@fe/a")).toBe("/a/1.0.0.js");
    expect(map.get("@fe/sdk")).toBe("/sdk/1.2.0.js");
  });

  test("throws on incompatible diamond semver ranges", () => {
    const packages = basePackages({
      "@fe/b": {
        versions: {
          "1.0.0": { url: "/b/1.0.0.js", deps: { "@fe/a": "^1.0.0", "@fe/sdk": "^2.0.0" } },
        },
      },
    });
    expect(() => resolveDependencyGraph(packages, "@fe/b", "1.0.0")).toThrow(
      "Version conflict for @fe/sdk: resolved 1.2.0, but @fe/b@1.0.0 requires ^2.0.0",
    );
  });

  test("throws when a dependency requires an exact conflicting version", () => {
    const packages = basePackages({
      "@fe/b": {
        versions: {
          "1.0.0": { url: "/b/1.0.0.js", deps: { "@fe/a": "^1.0.0", "@fe/sdk": "2.0.0" } },
        },
      },
    });
    expect(() => resolveDependencyGraph(packages, "@fe/b", "1.0.0")).toThrow("Version conflict for @fe/sdk");
  });

  test("throws on unknown package or version", () => {
    expect(() => resolveDependencyGraph(basePackages(), "@fe/missing", "1.0.0")).toThrow("Unknown package: @fe/missing");
    expect(() => resolveDependencyGraph(basePackages(), "@fe/a", "9.9.9")).toThrow("Unknown version 9.9.9 for @fe/a");
  });
});
