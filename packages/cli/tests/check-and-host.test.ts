import { describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateContractSource, validateModuleContract } from "../src/contract-check";
import { renderSourceFirstHostHtml } from "../src/serve-host";

async function withTempDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "fe-contract-test-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe("renderSourceFirstHostHtml", () => {
  test("renders minimal HTML without cspNonce or liveConfig", () => {
    const html = renderSourceFirstHostHtml({
      importMap: { "@conqueso/fe-mfe-a": "/mfe-a.js" },
      entryUrl: "/main.js",
    });

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<title>App</title>");
    expect(html).toContain(
      '<script type="importmap">{"imports":{"@conqueso/fe-mfe-a":"/mfe-a.js"}}</script>',
    );
    expect(html).not.toContain("nonce=");
    expect(html).not.toContain("fe-platform-config");
    expect(html).toContain('<script type="module" src="/main.js"></script>');
  });

  test("renders HTML with title, cspNonce, and liveConfig", () => {
    const html = renderSourceFirstHostHtml({
      title: "Ledgerline",
      importMap: { "@conqueso/fe-mfe-a": "/mfe-a.js" },
      entryUrl: "/app.js",
      cspNonce: "abc123",
      liveConfig: { routes: { "/": "@conqueso/fe-mfe-a@1.0.0" } },
    });

    expect(html).toContain("<title>Ledgerline</title>");
    expect(html).toContain(
      '<script type="importmap" nonce="abc123">{"imports":{"@conqueso/fe-mfe-a":"/mfe-a.js"}}</script>',
    );
    expect(html).toContain(
      '<script id="fe-platform-config" type="application/json" nonce="abc123">{"routes":{"/":"@conqueso/fe-mfe-a@1.0.0"}}</script>',
    );
    expect(html).toContain(
      '<script type="module" src="/app.js" nonce="abc123"></script>',
    );
  });
});

describe("validateModuleContract", () => {
  test("passes for valid module without src/contract.ts", async () => {
    await withTempDir(async (dir) => {
      await mkdir(join(dir, "src"), { recursive: true });
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ name: "@conqueso/fe-sample" }),
      );
      await writeFile(
        join(dir, "src", "index.ts"),
        "export function render() { return () => {}; }\n",
      );

      const result = await validateModuleContract(dir);
      expect(result).toEqual({ ok: true, errors: [], hasContract: false });
    });
  });

  test("passes for valid module with exported src/contract.ts", async () => {
    await withTempDir(async (dir) => {
      await mkdir(join(dir, "src"), { recursive: true });
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ name: "@conqueso/fe-sample" }),
      );
      await writeFile(
        join(dir, "src", "index.ts"),
        "export function render() { return () => {}; }\n",
      );
      await writeFile(
        join(dir, "src", "contract.ts"),
        "export interface SampleProps { id: string }\n",
      );

      const result = await validateModuleContract(dir);
      expect(result).toEqual({ ok: true, errors: [], hasContract: true });
    });
  });

  test("fails when src/index.ts is missing", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ name: "@conqueso/fe-sample" }),
      );

      const result = await validateModuleContract(dir);
      expect(result.ok).toBe(false);
      expect(result.hasContract).toBe(false);
      expect(result.errors).toContain("Missing src/index.ts");
    });
  });

  test("rejects runtime exports in contract.ts", () => {
    const errors = validateContractSource(
      "export const foo = 1;\nexport function bar() {}\nexport class Baz {}\nexport default {};\n",
    );
    expect(errors.length).toBeGreaterThanOrEqual(4);
    expect(errors.some((e) => e.includes("export const"))).toBe(true);
    expect(errors.some((e) => e.includes("export function"))).toBe(true);
    expect(errors.some((e) => e.includes("export class"))).toBe(true);
    expect(errors.some((e) => e.includes("export default"))).toBe(true);
  });

  test("rejects value imports, relative imports, and fe:* imports", () => {
    const errors = validateContractSource(
      [
        'import { x } from "some-pkg";',
        'import type { A } from "./local";',
        'import type { B } from "../parent";',
        'import type { C } from "fe:runtime";',
        "export interface Ok { a: string }",
      ].join("\n"),
    );
    expect(errors.some((e) => e.includes("value imports"))).toBe(true);
    expect(errors.some((e) => e.includes("./local"))).toBe(true);
    expect(errors.some((e) => e.includes("../parent"))).toBe(true);
    expect(errors.some((e) => e.includes("fe:runtime"))).toBe(true);
  });

  test("enforces allowedDeps for import type", () => {
    const source = [
      'import type { A } from "@conqueso/fe-a";',
      'import type { B } from "@conqueso/fe-b";',
      "export type Combined = A & B;",
    ].join("\n");

    expect(validateContractSource(source, ["@conqueso/fe-a", "@conqueso/fe-b"])).toEqual([]);
    const errors = validateContractSource(source, ["@conqueso/fe-a"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("@conqueso/fe-b");
  });
});
