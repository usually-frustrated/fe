import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hooks, type CliContext, type PlatformConfig } from "@fe/core";
import { bootstrap } from "../src/bootstrap";
import { change, prepare } from "../src/deployment/store";

function makeTempWorkspace(feConfig: Record<string, unknown>, manifest: PlatformConfig) {
  const root = mkdtempSync(join(tmpdir(), "fe-gov-"));
  mkdirSync(join(root, "configs"), { recursive: true });
  writeFileSync(join(root, "configs", "fe.config.json"), JSON.stringify(feConfig, null, 2));
  writeFileSync(join(root, "configs", "platform.json"), JSON.stringify(manifest, null, 2));
  return root;
}

describe("governance enforcement", () => {
  test("bootstrap fails loudly when a requiredPlugin is omitted from plugins", async () => {
    const root = makeTempWorkspace(
      { plugins: [], requiredPlugins: ["@org/fe-governance"] },
      { routes: {}, packages: {} },
    );
    try {
      await expect(bootstrap(root)).rejects.toThrow("Missing required plugin(s): @org/fe-governance");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("release:before hook runs before manifest write and aborts atomically on throw", async () => {
    const initial: PlatformConfig = {
      routes: { "/": "@test/fe-app@1.0.0" },
      packages: {
        "@test/fe-app": {
          versions: {
            "1.0.0": { url: "/bundle/app/1.0.0/index.ts", deps: {} },
            "2.0.0": { url: "/bundle/app/2.0.0/index.ts", deps: {} },
          },
        },
      },
    };
    const root = makeTempWorkspace({ plugins: [] }, initial);
    try {
      let current = structuredClone(initial);
      const ctx = {
        root,
        adapters: {
          config: { get: async () => ({}) },
          manifest: {
            read: async () => structuredClone(current),
            write: async (next: PlatformConfig) => { current = structuredClone(next); },
          },
        },
        commands: new Map(),
        jitPlugins: [],
      } as unknown as CliContext;

      const preview = await prepare(ctx, "/", "@test/fe-app@2.0.0");

      const seen: unknown[] = [];
      const hooks = new Hooks();
      hooks.hook("release:before", (event) => {
        seen.push(event);
        throw new Error("Rollout gate blocked activation");
      });

      await expect(change(ctx, "activate", preview.id, hooks)).rejects.toThrow("Rollout gate blocked activation");
      expect(seen.length).toBe(1);
      expect(current.routes["/"]).toBe("@test/fe-app@1.0.0");

      const prov = {
        platform: "github:acme/fe-platform",
        configHash: "abc",
        inputHash: "def",
        target: "pr-preview",
        profile: "prod-maps",
      };
      const stampedPreview = await prepare(ctx, "/", "@test/fe-app@2.0.0", prov);
      expect(stampedPreview.provenance).toEqual(prov);
      const released = await change(ctx, "activate", stampedPreview.id, undefined, prov);
      expect(released.provenance).toEqual(prov);
      expect((current.release as { provenance?: unknown })?.provenance).toEqual(prov);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
