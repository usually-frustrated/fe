import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AllowedSource, CliContext, PlatformManifest } from "@fe/core";
import { resolveSourceStorage } from "../src/adapters/resolve-source-storage";
import { prepare } from "../src/deployment/store";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "fe-wiring-sources-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function makeCtx(
  root: string,
  allowedSources: AllowedSource[] | undefined,
  uri = "github:org/repo",
  target?: string,
  targetStorage?: string,
): CliContext {
  const manifest: PlatformManifest = {
    routes: {},
    packages: {
      "@conqueso/fe-mfe-a": {
        versions: {
          "1.0.0": { url: "/uploads/mfe-a/1.0.0/index.js", deps: {} },
        },
      },
    },
  };

  return {
    root,
    adapters: {
      manifest: {
        read: async () => manifest,
        write: async () => {},
      },
    },
    platform: {
      uri,
      target,
      config: {
        allowedSources,
        targets: target && targetStorage ? { [target]: { storage: targetStorage } } : undefined,
      },
    },
  } as unknown as CliContext;
}

describe("resolveSourceStorage", () => {
  test("returns local storage when storageUri is omitted or not github:", async () => {
    const root = makeTempDir();
    const localDefault = resolveSourceStorage(root, "sources");
    const localOther = resolveSourceStorage(root, "sources", "local:/tmp/foo");

    expect(await localDefault.listFiles("fe-mfe-a", "1.0.0")).toEqual([]);
    expect(await localOther.listFiles("fe-mfe-a", "1.0.0")).toEqual([]);
  });

  test("returns GitHub storage when storageUri starts with github:", async () => {
    const root = makeTempDir();
    let calledUrl = "";
    const fakeFetch = (async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ tag_name: "fe-mfe-a@1.0.0", assets: [{ name: "index.ts", url: "https://api.github.com/assets/1" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const storage = resolveSourceStorage(root, "sources", "github:owner/repo", "tok", fakeFetch);
    const files = await storage.listFiles("fe-mfe-a", "1.0.0");

    expect(files).toEqual(["index.ts"]);
    expect(calledUrl).toContain("/repos/owner/repo/releases/tags/");
  });
});

describe("prepare allowedSources enforcement", () => {
  test("rejects a disallowed specifier when allowedSources is configured", async () => {
    const root = makeTempDir();
    const ctx = makeCtx(root, [{ uri: "github:org/repo", allow: ["@conqueso/fe-other"] }]);

    await expect(prepare(ctx, "/", "@conqueso/fe-mfe-a@1.0.0")).rejects.toThrow(
      'Specifier "@conqueso/fe-mfe-a" is not allowed from source "github:org/repo"',
    );
  });

  test("allows a specifier when it is listed in allowedSources", async () => {
    const root = makeTempDir();
    const ctx = makeCtx(root, [{ uri: "github:org/repo", allow: ["@conqueso/fe-mfe-a"] }]);

    const res = await prepare(ctx, "/", "@conqueso/fe-mfe-a@1.0.0");
    expect(res.route).toBe("/");
    expect(res.target).toBe("@conqueso/fe-mfe-a@1.0.0");
  });

  test("allows a specifier when dangerouslyAllowAll is true", async () => {
    const root = makeTempDir();
    const ctx = makeCtx(root, [{ uri: "github:org/repo", dangerouslyAllowAll: true }]);

    const res = await prepare(ctx, "/", "@conqueso/fe-mfe-a@1.0.0");
    expect(res.route).toBe("/");
    expect(res.target).toBe("@conqueso/fe-mfe-a@1.0.0");
  });

  test("uses target storage override when ctx.platform.target is set", async () => {
    const root = makeTempDir();
    const ctx = makeCtx(
      root,
      [{ uri: "github:override/repo", allow: ["@conqueso/fe-mfe-a"] }],
      "github:org/repo",
      "prod",
      "github:override/repo",
    );

    const res = await prepare(ctx, "/", "@conqueso/fe-mfe-a@1.0.0");
    expect(res.target).toBe("@conqueso/fe-mfe-a@1.0.0");
  });
});
