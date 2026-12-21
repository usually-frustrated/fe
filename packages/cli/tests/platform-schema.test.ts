import { describe, expect, test } from "bun:test";
import type { FePlatformConfig, SourceStorage } from "@fe/core";
import { createJITBundler } from "@fe/compiler";
import { parsePlatformUri } from "../src/platform-uri";
import { createProvenance, resolveTargetProfile } from "../src/provenance";

describe("parsePlatformUri", () => {
  test("parses local file, github, ghe, and http URIs", () => {
    expect(parsePlatformUri("configs/fe.config.json")).toEqual({
      scheme: "file",
      raw: "configs/fe.config.json",
      path: "configs/fe.config.json",
    });
    expect(parsePlatformUri("github:acme/fe-platform")).toEqual({
      scheme: "github",
      raw: "github:acme/fe-platform",
      host: "github.com",
      owner: "acme",
      repo: "fe-platform",
      ref: undefined,
    });
    expect(parsePlatformUri("github:ghe.acme.internal/platform/config#v2")).toEqual({
      scheme: "github",
      raw: "github:ghe.acme.internal/platform/config#v2",
      host: "ghe.acme.internal",
      owner: "platform",
      repo: "config",
      ref: "v2",
    });
    expect(parsePlatformUri("https://fe.acme.com/platform")).toEqual({
      scheme: "http",
      raw: "https://fe.acme.com/platform",
      url: "https://fe.acme.com/platform",
    });
  });

  test("rejects empty or malformed github URIs", () => {
    expect(() => parsePlatformUri("   ")).toThrow("cannot be empty");
    expect(() => parsePlatformUri("github:only-one")).toThrow("Invalid github platform URI");
  });
});

describe("resolveTargetProfile", () => {
  const cfg: FePlatformConfig = {
    buildProfiles: {
      dev: { minify: false, sourcemap: "inline" },
      "prod-maps": { minify: true, sourcemap: "external" },
    },
    targets: {
      "pr-preview": { registry: "configs/pr.json", defaultProfile: "prod-maps" },
    },
  };

  test("uses target defaultProfile or explicit override", () => {
    expect(resolveTargetProfile(cfg, "pr-preview").profileName).toBe("prod-maps");
    expect(resolveTargetProfile(cfg, "pr-preview", "dev").profileName).toBe("dev");
  });

  test("throws on unknown target or profile", () => {
    expect(() => resolveTargetProfile(cfg, "missing")).toThrow("Unknown deploy target");
    expect(() => resolveTargetProfile(cfg, "pr-preview", "missing")).toThrow("Unknown build profile");
  });
});

describe("createProvenance", () => {
  test("produces stable hashes and changes when inputs or profile change", async () => {
    const base = await createProvenance({
      platform: "github:acme/fe-platform",
      platformConfig: { a: 1, b: 2 },
      sourceInput: { gitSha: "abc123" },
      jitPlugins: ["@fe/jit-plugin-solid"],
      target: "pr-preview",
      profile: "prod-maps",
      actor: "ci-bot",
    });
    const sameReordered = await createProvenance({
      platform: "github:acme/fe-platform",
      platformConfig: { b: 2, a: 1 },
      sourceInput: { gitSha: "abc123" },
      jitPlugins: ["@fe/jit-plugin-solid"],
      target: "pr-preview",
      profile: "prod-maps",
      actor: "ci-bot",
    });
    const diffProfile = await createProvenance({
      platform: "github:acme/fe-platform",
      platformConfig: { a: 1, b: 2 },
      sourceInput: { gitSha: "abc123" },
      jitPlugins: ["@fe/jit-plugin-solid"],
      target: "pr-preview",
      profile: "dev",
    });

    expect(base.configHash).toBe(sameReordered.configHash);
    expect(base.inputHash).toBe(sameReordered.inputHash);
    expect(base.configHash).toBe(diffProfile.configHash);
    expect(base.inputHash).not.toBe(diffProfile.inputHash);
    expect(base.actor).toBe("ci-bot");
  });
});

describe("createJITBundler buildProfiles", () => {
  test("isolates cache entries per build profile and applies minify", async () => {
    const source = "export function greet(longNameParameter: string) { return 'hello ' + longNameParameter; }\n";
    let reads = 0;
    const storage: SourceStorage = {
      upload: async () => {},
      fetchFile: async () => { reads += 1; return source; },
      listFiles: async () => ["index.ts"],
      exists: async () => true,
    };
    const jit = createJITBundler({
      storage,
      buildProfiles: {
        dev: { minify: false },
        prod: { minify: true },
      },
    });

    const devRes = await jit.handle(new Request("http://localhost/bundle/dev/demo/1.0.0/index.ts"));
    const prodRes = await jit.handle(new Request("http://localhost/bundle/prod/demo/1.0.0/index.ts"));
    const devRepeat = await jit.handle(new Request("http://localhost/bundle/dev/demo/1.0.0/index.ts"));

    expect(devRes?.status).toBe(200);
    expect(prodRes?.status).toBe(200);
    expect(devRepeat?.status).toBe(200);
    const devJs = await devRes!.text();
    const prodJs = await prodRes!.text();
    expect(prodJs.length).toBeLessThan(devJs.length);
    expect(reads).toBe(2);
  });
});
