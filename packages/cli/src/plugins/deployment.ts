import type { CliContext, Plugin, Provenance } from "@fe/core";
import { change, prepare } from "../deployment/store";
import { createProvenance, resolveTargetProfile } from "../provenance";

async function buildProvenance(ctx: CliContext, action: string, value: string, extra?: string): Promise<Provenance | undefined> {
  if (!ctx.platform) return undefined;
  let profile = ctx.platform.profile;
  if (ctx.platform.target) {
    const resolved = resolveTargetProfile(ctx.platform.config, ctx.platform.target, profile);
    profile = resolved.profileName;
  }
  return createProvenance({
    platform: ctx.platform.uri,
    platformConfig: ctx.platform.config,
    sourceInput: { action, value, ...(extra ? { extra } : {}) },
    jitPlugins: ctx.jitPlugins.map((p) => p.name ?? "unnamed"),
    target: ctx.platform.target,
    profile,
  });
}

const commands = {
  preview: ["preview <path> <specifier@version>", "Prepare a route snapshot without changing live traffic"],
  activate: ["activate <preview-id>", "Select a reviewed snapshot for new page loads"],
  rollback: ["rollback <path>", "Restore one route's previous selection"],
} as const;

export const deploymentPlugin: Plugin = {
  name: "deployment",
  setup(ctx, hooks) {
    for (const name of Object.keys(commands) as (keyof typeof commands)[]) {
      const [usage, description] = commands[name];
      ctx.commands.set(name, {
        name, usage, description,
        async run(args) {
          if (args.length !== (name === "preview" ? 2 : 1)) throw new Error("Usage: fe " + usage);
          const provenance = await buildProvenance(ctx, name, args[0], args[1]);
          const result = name === "preview" ? await prepare(ctx, args[0], args[1], provenance) : await change(ctx, name, args[0], hooks, provenance);
          console.log(JSON.stringify(result));
        },
      });
    }
  },
};
