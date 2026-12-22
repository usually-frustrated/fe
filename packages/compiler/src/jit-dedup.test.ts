import { describe, expect, test } from "bun:test";
import type { SourceStorage } from "@fe/core";
import { createJITBundler } from "./index";

describe("createJITBundler deduplication and allowlist", () => {
  test("shares one ongoing compile across concurrent cold requests", async () => {
    let listCalls = 0;
    let fetchCalls = 0;
    const storage: SourceStorage = {
      upload: async () => "",
      listFiles: async () => {
        listCalls += 1;
        await Bun.sleep(20);
        return ["index.ts"];
      },
      fetchFile: async () => {
        fetchCalls += 1;
        return "export const value = 42;\n";
      },
    };

    const jit = createJITBundler({ storage });
    const reqs = Array.from({ length: 10 }, () =>
      jit.handle(new Request("http://localhost/bundle/dedup-demo/1.0.0/index.ts")),
    );
    const responses = await Promise.all(reqs);

    expect(listCalls).toBe(1);
    expect(fetchCalls).toBe(1);
    for (const res of responses) {
      expect(res?.status).toBe(200);
      expect(await res!.text()).toContain("42");
    }
  });

  test("rejects versions not allowed by allowedVersions without touching storage", async () => {
    let listCalls = 0;
    const storage: SourceStorage = {
      upload: async () => "",
      listFiles: async () => {
        listCalls += 1;
        return ["index.ts"];
      },
      fetchFile: async () => "export const nope = true;\n",
    };

    const jit = createJITBundler({
      storage,
      allowedVersions: (slug, version) => slug === "invoices" && version === "1.0.0",
    });

    const denied = await jit.handle(new Request("http://localhost/bundle/invoices/9.9.9/index.ts"));
    const allowed = await jit.handle(new Request("http://localhost/bundle/invoices/1.0.0/index.ts"));

    expect(denied?.status).toBe(404);
    expect(allowed?.status).toBe(200);
    expect(listCalls).toBe(1);
  });

  test("caps concurrent compiles across different cold files", async () => {
    let active = 0;
    let peak = 0;
    const storage: SourceStorage = {
      upload: async () => "",
      listFiles: async () => {
        active += 1;
        peak = Math.max(peak, active);
        await Bun.sleep(15);
        active -= 1;
        return ["index.ts"];
      },
      fetchFile: async (slug) => `export const mod = "${slug}";\n`,
    };

    const jit = createJITBundler({ storage, maxConcurrentCompiles: 2 });
    const reqs = Array.from({ length: 6 }, (_, i) =>
      jit.handle(new Request(`http://localhost/bundle/cap-mod-${i}/1.0.0/index.ts`)),
    );
    const responses = await Promise.all(reqs);
    expect(responses.every((r) => r?.status === 200)).toBe(true);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
