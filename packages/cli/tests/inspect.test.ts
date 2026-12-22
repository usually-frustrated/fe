import { expect, test } from "bun:test";
import { resolve } from "node:path";

const sandbox = resolve(import.meta.dir, "fixtures/inspect-manifest");
function run(...args: string[]) {
  const result = Bun.spawnSync([process.execPath, resolve(import.meta.dir, "../src/index.ts"), "inspect", ...args], {
    cwd: sandbox,
  });
  return { code: result.exitCode, output: result.stdout.toString(), error: result.stderr.toString() };
}

test("reads both directions of the sandbox manifest without modifying it", async () => {
  const manifest = Bun.file(resolve(sandbox, "configs/platform.json"));
  const before = await manifest.text();
  const result = run("--json");
  expect(result.code).toBe(0);
  const report = JSON.parse(result.output);
  expect(report.evidence).toBe("manifest");
  expect(report.routes["/"]).toBe("@conqueso/fe-mfe-b@1.0.0");
  expect(report.packages).toContainEqual({
    specifier: "@conqueso/fe-mfe-b",
    versions: [{ version: "1.0.0", dependencies: { "@conqueso/fe-mfe-a": "^1.0.0" } }],
    consumers: [],
  });
  const single = JSON.parse(run("@conqueso/fe-mfe-a", "--json").output);
  expect(single.routes).toEqual({});
  expect(single.packages).toHaveLength(1);
  expect(single.packages[0].consumers).toEqual([
    { specifier: "@conqueso/fe-mfe-b", version: "1.0.0", range: "^1.0.0" },
  ]);
  expect(await manifest.text()).toBe(before);
});

test("distinguishes manifest evidence from runtime activity", () => {
  expect(run().output).toContain("runtime activity unknown");
  expect(run("@conqueso/fe-mfe-b").output).toContain("requires @conqueso/fe-mfe-a ^1.0.0");
});

test("reports unknown packages and invalid arguments on stderr", () => {
  for (const name of ["@missing/fe-missing", "constructor", "--unknown"]) {
    const result = run("--json", name);
    expect(result.code).toBe(1);
    expect(result.output).toBe("");
    expect(JSON.parse(result.error).error).toBeTruthy();
  }
});
