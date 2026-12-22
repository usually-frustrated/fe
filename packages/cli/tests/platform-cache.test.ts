import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bootstrap } from "../src/bootstrap";
import {
  extractCliFlags,
  extractPlatformFlag,
  initPlatformCache,
  loadPlatformConfig,
  PLATFORM_CACHE_REL,
  resolveRemoteConfigUrl,
} from "../src/platform-cache";

function withTempDir(fn: (root: string) => Promise<void> | void) {
  const root = mkdtempSync(join(tmpdir(), "fe-plat-"));
  return Promise.resolve(fn(root)).finally(() => rmSync(root, { recursive: true, force: true }));
}

describe("extractPlatformFlag", () => {
  test("parses --platform <uri> and --platform=<uri> anywhere in argv", () => {
    expect(extractPlatformFlag(["--platform", "github:acme/fe", "init"])).toEqual({
      platformUri: "github:acme/fe",
      rest: ["init"],
    });
    expect(extractPlatformFlag(["inspect", "--platform=https://fe.acme.com/platform"])).toEqual({
      platformUri: "https://fe.acme.com/platform",
      rest: ["inspect"],
    });
    expect(extractPlatformFlag(["inspect", "--json"])).toEqual({
      platformUri: undefined,
      rest: ["inspect", "--json"],
    });
  });

  test("rejects missing value", () => {
    expect(() => extractPlatformFlag(["--platform"])).toThrow("Missing value");
    expect(() => extractPlatformFlag(["--platform="])).toThrow("Missing value");
    expect(() => extractCliFlags(["--target"])).toThrow("Missing value");
    expect(() => extractCliFlags(["--profile="])).toThrow("Missing value");
    expect(() => extractCliFlags(["--config"])).toThrow("Missing value");
  });

  test("extractCliFlags parses --platform, --config, --target, and --profile", () => {
    expect(
      extractCliFlags([
        "preview",
        "--config",
        "configs/custom.json",
        "--target=pr-preview",
        "--profile",
        "prod-maps",
        "/invoices",
        "@acme/fe-invoices@2.0.0",
      ]),
    ).toEqual({
      configPath: "configs/custom.json",
      target: "pr-preview",
      profile: "prod-maps",
      rest: ["preview", "/invoices", "@acme/fe-invoices@2.0.0"],
    });
  });
});

describe("resolveRemoteConfigUrl", () => {
  test("maps github, ghe, http, and local file URIs", () => {
    expect(resolveRemoteConfigUrl("github:acme/fe-platform")).toBe(
      "https://raw.githubusercontent.com/acme/fe-platform/main/fe.config.json",
    );
    expect(resolveRemoteConfigUrl("github:ghe.acme.internal/platform/cfg#v2")).toBe(
      "https://ghe.acme.internal/platform/cfg/raw/v2/fe.config.json",
    );
    expect(resolveRemoteConfigUrl("https://fe.acme.com/platform")).toBe("https://fe.acme.com/platform");
    expect(resolveRemoteConfigUrl("configs/fe.config.json")).toBeNull();
  });
});

describe("platform cache & etag revalidation", () => {
  test("init writes .fe/platform.json, updates .gitignore idempotently, and revalidates with 304", async () => {
    await withTempDir(async (root) => {
      writeFileSync(join(root, ".gitignore"), "node_modules\n");

      const seenHeaders: Array<string | null> = [];
      let etag = '"v1"';
      let payload = { plugins: ["@org/p1"], requiredPlugins: ["@org/p1"] };

      const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        const hdrs = new Headers(init?.headers);
        const inm = hdrs.get("If-None-Match");
        seenHeaders.push(inm);
        if (inm === etag) {
          return new Response(null, { status: 304, headers: { ETag: etag } });
        }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: etag },
        });
      }) as typeof fetch;

      const initRes = await initPlatformCache(root, "https://fe.acme.com/platform", mockFetch);
      expect(existsSync(join(root, PLATFORM_CACHE_REL))).toBe(true);
      expect(initRes.etag).toBe('"v1"');

      const gitignore = readFileSync(join(root, ".gitignore"), "utf-8");
      expect(gitignore.split(/\r?\n/).filter((l) => l === ".fe").length).toBe(1);

      const second = await loadPlatformConfig(root, undefined, mockFetch);
      expect(second?.notModified).toBe(true);
      expect(seenHeaders[1]).toBe('"v1"');

      etag = '"v2"';
      payload = { plugins: ["@org/p2"], requiredPlugins: ["@org/p2"] };
      const third = await loadPlatformConfig(root, undefined, mockFetch);
      expect(third?.notModified).toBe(false);
      expect(third?.etag).toBe('"v2"');
      expect(third?.config.plugins).toEqual(["@org/p2"]);

      const persisted = JSON.parse(readFileSync(join(root, PLATFORM_CACHE_REL), "utf-8"));
      expect(persisted.etag).toBe('"v2"');
      expect(persisted.config.plugins).toEqual(["@org/p2"]);
    });
  });

  test("bootstrap enforces requiredPlugins loaded from cached remote platform URI", async () => {
    await withTempDir(async (root) => {
      const mockFetch = (async () =>
        new Response(JSON.stringify({ plugins: [], requiredPlugins: ["@org/fe-policy"] }), {
          status: 200,
          headers: { "Content-Type": "application/json", ETag: '"v1"' },
        })) as typeof fetch;

      await expect(
        bootstrap(root, { platformUri: "https://fe.acme.com/platform", fetchImpl: mockFetch }),
      ).rejects.toThrow("Missing required plugin(s): @org/fe-policy");
    });
  });
});
