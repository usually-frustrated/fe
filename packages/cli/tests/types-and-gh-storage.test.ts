import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGitHubSourceStorage } from "../src/adapters/github-source-storage";
import { syncContractTypes } from "../src/plugins/types";

describe("syncContractTypes", () => {
  test("writes wrapped module declarations and fe-fallback.d.ts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fe-types-"));
    try {
      const written = await syncContractTypes(dir, {
        "@conqueso/fe-mfe-a": "export function render(el: HTMLElement): () => void;",
        "@conqueso/fe-mfe-b": 'declare module "@conqueso/fe-mfe-b" {\n  export const v: string;\n}\n',
      });

      expect(written).toHaveLength(3);

      const mfeA = await readFile(join(dir, ".fe", "types", "conqueso-fe-mfe-a.d.ts"), "utf8");
      expect(mfeA).toContain('declare module "@conqueso/fe-mfe-a" {');
      expect(mfeA).toContain("  export function render(el: HTMLElement): () => void;");

      const mfeB = await readFile(join(dir, ".fe", "types", "conqueso-fe-mfe-b.d.ts"), "utf8");
      expect(mfeB).toBe('declare module "@conqueso/fe-mfe-b" {\n  export const v: string;\n}\n');

      const fallback = await readFile(join(dir, ".fe", "types", "fe-fallback.d.ts"), "utf8");
      expect(fallback).toContain('declare module "fe:*"');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("createGitHubSourceStorage", () => {
  test("lists and fetches release assets with auth header", async () => {
    const calls: Array<{ url: string; headers?: HeadersInit }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({ url, headers: init?.headers });

      if (url.endsWith("/releases/tags/mfe-a%401.2.3")) {
        return new Response(
          JSON.stringify({
            tag_name: "mfe-a@1.2.3",
            assets: [
              { name: "index.ts", url: "https://api.example.test/assets/1" },
              { name: "contract.d.ts", url: "https://api.example.test/assets/2" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === "https://api.example.test/assets/2") {
        return new Response("export const ok: true;", { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const storage = createGitHubSourceStorage({
      repo: "acme/fe-mfes",
      token: "ghp_test",
      apiBase: "https://api.example.test/",
      fetchImpl,
    });

    expect(await storage.listFiles("mfe-a", "1.2.3")).toEqual(["index.ts", "contract.d.ts"]);
    expect(await storage.fetchFile("mfe-a", "1.2.3", "./contract.d.ts")).toBe("export const ok: true;");
    expect(await storage.fetchFile("mfe-a", "1.2.3", "missing.ts")).toBeNull();
    expect(await storage.listFiles("mfe-a", "9.9.9")).toEqual([]);

    const authHeader = (calls[0]?.headers as Record<string, string>)?.Authorization;
    expect(authHeader).toBe("Bearer ghp_test");

    await expect(storage.upload("mfe-a", "1.2.3", "/tmp")).rejects.toThrow("read-only");
  });
});
