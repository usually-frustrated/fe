import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBomRetry, completeBom, createPublishBom, writeBomFile } from "../src/bom";
import { loadModuleConfig } from "../src/module-config";
import { loadPlatformConfig, PLATFORM_CACHE_REL } from "../src/platform-cache";

function withTempDir(fn: (root: string) => Promise<void> | void) {
  const root = mkdtempSync(join(tmpdir(), "fe-modbom-"));
  return Promise.resolve(fn(root)).finally(() => rmSync(root, { recursive: true, force: true }));
}

describe("loadModuleConfig", () => {
  test("finds fe.json, falls back to .config/fe.json, and supports explicit path", async () => {
    await withTempDir((root) => {
      expect(loadModuleConfig(root)).toBeNull();
      mkdirSync(join(root, ".config"), { recursive: true });
      writeFileSync(join(root, ".config", "fe.json"), JSON.stringify({ platform: "github:acme/cfg-dir" }));
      expect(loadModuleConfig(root)?.config.platform).toBe("github:acme/cfg-dir");

      writeFileSync(join(root, "fe.json"), JSON.stringify({ platform: "github:acme/root" }));
      expect(loadModuleConfig(root)?.config.platform).toBe("github:acme/root");

      writeFileSync(join(root, "custom.json"), JSON.stringify({ platform: "github:acme/custom" }));
      expect(loadModuleConfig(root, "custom.json")?.config.platform).toBe("github:acme/custom");
      expect(() => loadModuleConfig(root, "missing.json")).toThrow("Module config not found");
    });
  });

  test("loadPlatformConfig auto-caches from fe.json without prior init", async () => {
    await withTempDir(async (root) => {
      writeFileSync(join(root, "fe.json"), JSON.stringify({ platform: "https://fe.acme.com/platform" }));
      const mockFetch = (async () =>
        new Response(JSON.stringify({ plugins: ["@acme/p"] }), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"e1"' },
        })) as typeof fetch;

      const loaded = await loadPlatformConfig(root, undefined, mockFetch);
      expect(loaded?.config.plugins).toEqual(["@acme/p"]);
      expect(existsSync(join(root, PLATFORM_CACHE_REL))).toBe(true);
    });
  });
});

describe("publish BOM", () => {
  test("skips .env and handles pending -> complete retry states", async () => {
    await withTempDir(async (root) => {
      const src = join(root, "src");
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, "index.ts"), "export const ok = true;\n");
      writeFileSync(join(src, ".env"), "SECRET=nope\n");
      writeFileSync(join(src, ".env.local"), "SECRET=nope\n");

      const bom = await createPublishBom("@acme/fe-invoices", "1.0.0", src, { "@acme/fe-sdk": "1.0.0" });
      expect(bom.status).toBe("pending");
      expect(bom.files.map((f) => f.path)).toEqual(["index.ts"]);

      const bomPath = writeBomFile(join(root, "out"), bom);
      const saved = JSON.parse(readFileSync(bomPath, "utf-8"));
      expect(saved.status).toBe("pending");

      expect(checkBomRetry(null, bom)).toBe("upload");
      expect(checkBomRetry(bom, bom)).toBe("complete-only");

      const done = completeBom(bom);
      expect(checkBomRetry(done, bom)).toBe("noop");

      const changed = { ...bom, inputHash: "different" };
      expect(checkBomRetry(done, changed)).toBe("conflict");
    });
  });
});
