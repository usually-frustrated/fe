import { describe, expect, it } from "bun:test";
import type { CliContext, Command, Hooks, Provenance } from "@fe/core";
import { verifyBearerAuth, verifyProvenance } from "../src/server-auth";
import { createGradualRolloutPlugin } from "../src/plugins/rollout-example";

function makeReq(authHeader?: string): Request {
  const headers = new Headers();
  if (authHeader !== undefined) {
    headers.set("authorization", authHeader);
  }
  return new Request("http://localhost:3000/test", { headers });
}

function makeFakeContext(): { ctx: CliContext; commands: Map<string, Command> } {
  const commands = new Map<string, Command>();
  const ctx = { commands } as unknown as CliContext;
  return { ctx, commands };
}

describe("verifyBearerAuth", () => {
  it("allows requests when expectedToken is null", () => {
    expect(verifyBearerAuth(makeReq(), null)).toEqual({ ok: true });
    expect(verifyBearerAuth(makeReq("Bearer anything"), null)).toEqual({ ok: true });
  });

  it("allows requests with matching bearer token", () => {
    expect(verifyBearerAuth(makeReq("Bearer secret-123"), "secret-123")).toEqual({ ok: true });
  });

  it("rejects requests with missing Authorization header", () => {
    const res = verifyBearerAuth(makeReq(), "secret-123");
    expect(res.ok).toBe(false);
    expect(res.reason).toBeDefined();
  });

  it("rejects requests with wrong token or format", () => {
    expect(verifyBearerAuth(makeReq("Bearer wrong"), "secret-123").ok).toBe(false);
    expect(verifyBearerAuth(makeReq("Basic secret-123"), "secret-123").ok).toBe(false);
  });
});

describe("verifyProvenance", () => {
  const sample: Provenance = {
    platform: "local",
    configHash: "abc123",
    inputHash: "def456",
  };

  it("accepts matching configHash", () => {
    expect(verifyProvenance(sample, "abc123")).toEqual({ ok: true });
  });

  it("rejects mismatched configHash", () => {
    const res = verifyProvenance(sample, "other-hash");
    expect(res.ok).toBe(false);
    expect(res.reason).toBeDefined();
  });

  it("rejects missing provenance", () => {
    const res = verifyProvenance(undefined, "abc123");
    expect(res.ok).toBe(false);
    expect(res.reason).toBeDefined();
  });
});

describe("createGradualRolloutPlugin", () => {
  it("registers rollout command and records valid weights", async () => {
    const plugin = createGradualRolloutPlugin({ initialPercent: 10 });
    const { ctx, commands } = makeFakeContext();
    await plugin.setup(ctx, {} as Hooks);

    const cmd = commands.get("rollout");
    expect(cmd).toBeDefined();

    const logs: string[] = [];
    const origLog = console.log;
    console.log = (msg: string) => {
      logs.push(msg);
    };
    try {
      await cmd!.run(["/", "@conqueso/fe-mfe-a@1.0.0", "25"]);
      await cmd!.run(["/about", "@conqueso/fe-mfe-b@2.0.0"]);
    } finally {
      console.log = origLog;
    }

    expect(JSON.parse(logs[0])).toEqual({
      path: "/",
      target: "@conqueso/fe-mfe-a@1.0.0",
      percent: 25,
    });
    expect(JSON.parse(logs[1])).toEqual({
      path: "/about",
      target: "@conqueso/fe-mfe-b@2.0.0",
      percent: 10,
    });
  });

  it("rejects out-of-range and non-numeric percentages", async () => {
    expect(() => createGradualRolloutPlugin({ initialPercent: 101 })).toThrow();
    expect(() => createGradualRolloutPlugin({ initialPercent: -1 })).toThrow();

    const plugin = createGradualRolloutPlugin();
    const { ctx, commands } = makeFakeContext();
    await plugin.setup(ctx, {} as Hooks);
    const cmd = commands.get("rollout")!;

    await expect(cmd.run(["/", "@conqueso/fe-mfe-a@1.0.0", "-5"])).rejects.toThrow();
    await expect(cmd.run(["/", "@conqueso/fe-mfe-a@1.0.0", "150"])).rejects.toThrow();
    await expect(cmd.run(["/", "@conqueso/fe-mfe-a@1.0.0", "nope"])).rejects.toThrow();
  });
});
