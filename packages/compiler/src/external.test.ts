import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileMfe } from "./index";

test("default browser build preserves scoped and unscoped module imports", async () => {
  const rootDir = await mkdtemp(join(tmpdir(), "fe-external-"));
  try {
    const entry = join(rootDir, "index.ts");
    await Bun.write(entry, 'export { a } from "@dispatch/fe-orders"; export { b } from "fe-money";');
    const build = await compileMfe({ entrypoints: [entry], rootDir });
    expect(build.success).toBe(true);
    const js = await build.outputs[0]!.text();
    expect(js).toContain("@dispatch/fe-orders");
    expect(js).toContain("fe-money");
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
