import { describe, expect, it } from "bun:test";
import type { SourceStorage } from "@fe/core";
import { createJITBundler } from "./index";

function createMemoryStorage(files: Record<string, string>): SourceStorage {
  return {
    async upload() {
      return "memory";
    },
    async listFiles() {
      return Object.keys(files);
    },
    async fetchFile(_slug, _version, relPath) {
      return files[relPath] ?? null;
    },
  };
}

describe("createJITBundler caching and preload headers", () => {
  it("emits ETag, short browser max-age, audit headers, Link modulepreload, and 304 on match", async () => {
    const bundler = createJITBundler({
      storage: createMemoryStorage({
        "index.ts": `export function render(el: HTMLElement) { el.textContent = "ok"; return () => {}; }`,
      }),
      jitPlugins: [{ name: "test-plugin", transform: (opts) => opts }],
      resolvePreloadUrls: (slug, version) =>
        slug === "invoices" && version === "1.0.0" ? ["/bundle/alacrium-sdk/1.0.0/index.ts"] : [],
    });

    const url = "http://localhost:3000/bundle/invoices/1.0.0/index.ts";
    const first = await bundler.handle(new Request(url));
    expect(first?.status).toBe(200);
    const etag = first?.headers.get("etag");
    expect(etag).toMatch(/^"[a-f0-9]{16}"$/);
    expect(first?.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=86400");
    expect(first?.headers.get("x-fe-bun-version")).toBe(Bun.version);
    expect(first?.headers.get("x-fe-jit-plugins")).toBe("test-plugin");
    expect(first?.headers.get("link")).toBe("</bundle/alacrium-sdk/1.0.0/index.ts>; rel=modulepreload");

    const second = await bundler.handle(
      new Request(url, { headers: { "If-None-Match": etag! } }),
    );
    expect(second?.status).toBe(304);
    expect(second?.headers.get("etag")).toBe(etag);
    expect(second?.headers.get("link")).toBe("</bundle/alacrium-sdk/1.0.0/index.ts>; rel=modulepreload");
    expect(await second?.text()).toBe("");
  });
});
