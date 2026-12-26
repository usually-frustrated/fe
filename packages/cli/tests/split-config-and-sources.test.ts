import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AllowedSource, DepsConfig, LiveConfig } from "@fe/core";
import {
  assertSpecifierAllowed,
  isSpecifierAllowedFromSource,
} from "../src/allowed-sources";
import {
  readDepsConfig,
  readLiveConfig,
  writeLiveConfig,
} from "../src/adapters/split-config-store";

describe("allowedSources", () => {
  const sources: AllowedSource[] = [
    { uri: "https://registry.example.com", allow: ["@conqueso/fe-mfe-a"] },
    { uri: "https://open.example.com", dangerouslyAllowAll: true },
  ];

  test("allows everything when allowedSources is undefined or empty", () => {
    expect(isSpecifierAllowedFromSource("@conqueso/fe-mfe-a", "https://any")).toBe(true);
    expect(isSpecifierAllowedFromSource("@conqueso/fe-mfe-a", "https://any", [])).toBe(true);
    expect(() => assertSpecifierAllowed("@conqueso/fe-mfe-a", "https://any")).not.toThrow();
  });

  test("allows exact allow match", () => {
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-a",
        "https://registry.example.com",
        sources,
      ),
    ).toBe(true);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-a",
        "https://registry.example.com",
        sources,
      ),
    ).not.toThrow();
  });

  test("denies unlisted specifier from listed source", () => {
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-b",
        "https://registry.example.com",
        sources,
      ),
    ).toBe(false);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-b",
        "https://registry.example.com",
        sources,
      ),
    ).toThrow(/not allowed/);
  });

  test("denies unlisted source", () => {
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-a",
        "https://unknown.example.com",
        sources,
      ),
    ).toBe(false);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-a",
        "https://unknown.example.com",
        sources,
      ),
    ).toThrow(/not allowed/);
  });

  test("allows any specifier when dangerouslyAllowAll is true", () => {
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-any",
        "https://open.example.com",
        sources,
      ),
    ).toBe(true);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-any",
        "https://open.example.com",
        sources,
      ),
    ).not.toThrow();
  });

  test("scopes allowedSources entry by target when targets is non-empty", () => {
    const scoped: AllowedSource[] = [
      {
        uri: "https://us.example.com",
        allow: ["@conqueso/fe-mfe-a"],
        targets: ["prod-us"],
      },
    ];
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-a",
        "https://us.example.com",
        scoped,
        "prod-us",
      ),
    ).toBe(true);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-a",
        "https://us.example.com",
        scoped,
        "prod-us",
      ),
    ).not.toThrow();
    expect(
      isSpecifierAllowedFromSource(
        "@conqueso/fe-mfe-a",
        "https://us.example.com",
        scoped,
        "prod-gov",
      ),
    ).toBe(false);
    expect(() =>
      assertSpecifierAllowed(
        "@conqueso/fe-mfe-a",
        "https://us.example.com",
        scoped,
        "prod-gov",
      ),
    ).toThrow(/not allowed/);
  });
});

describe("split-config-store", () => {
  test("returns null when deps.json and live.json are missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fe-split-config-"));
    try {
      expect(await readDepsConfig(dir)).toBeNull();
      expect(await readLiveConfig(dir)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("round-trips deps.json and live.json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fe-split-config-"));
    try {
      const deps: DepsConfig = {
        deps: { react: "19.0.0" },
        subpaths: { "react/jsx-runtime": "19.0.0" },
      };
      await Bun.write(join(dir, "deps.json"), JSON.stringify(deps, null, 2));
      expect(await readDepsConfig(dir)).toEqual(deps);

      const live: LiveConfig = {
        target: "prod",
        routes: { "/": "@conqueso/fe-mfe-b@1.0.0" },
      };
      await writeLiveConfig(dir, live);
      expect(await readLiveConfig(dir)).toEqual({ ...live, revision: 1 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("supports custom target-scoped paths", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fe-split-config-"));
    try {
      const live: LiveConfig = {
        target: "staging",
        routes: { "/": "@conqueso/fe-mfe-a@2.0.0" },
      };
      await writeLiveConfig(dir, live, "targets/staging/live.json");
      expect(await readLiveConfig(dir, "targets/staging/live.json")).toEqual({
        ...live,
        revision: 1,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("increments revision and rejects stale expectedRevision", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fe-split-config-"));
    try {
      const first: LiveConfig = {
        target: "prod",
        routes: { "/": "@conqueso/fe-mfe-a@1.0.0" },
      };
      await writeLiveConfig(dir, first, "live.json", { expectedRevision: 0 });
      expect((await readLiveConfig(dir))?.revision).toBe(1);

      const second: LiveConfig = {
        target: "prod",
        routes: { "/": "@conqueso/fe-mfe-a@2.0.0" },
      };
      await writeLiveConfig(dir, second, "live.json", { expectedRevision: 1 });
      expect((await readLiveConfig(dir))?.revision).toBe(2);

      await expect(
        writeLiveConfig(dir, first, "live.json", { expectedRevision: 1 }),
      ).rejects.toThrow(/revision conflict.*expected 1.*found 2/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
