import type { Plugin } from "@fe/core";

export interface RolloutEntry {
  path: string;
  target: string;
  percent: number;
}

function validatePercent(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`Invalid rollout percent: ${value}. Expected a number between 0 and 100.`);
  }
  return value;
}

export function createGradualRolloutPlugin(opts?: { initialPercent?: number }): Plugin {
  const initialPercent = opts?.initialPercent !== undefined ? validatePercent(opts.initialPercent) : 0;
  const weights = new Map<string, RolloutEntry>();

  return {
    name: "gradual-rollout-example",
    setup(ctx) {
      ctx.commands.set("rollout", {
        name: "rollout",
        usage: "rollout <path> <specifier@version> <percent>",
        description: "Set in-memory gradual rollout weight for a route",
        async run(args) {
          if (args.length < 2 || args.length > 3) {
            throw new Error("Usage: fe rollout <path> <specifier@version> <percent>");
          }
          const [path, target, rawPercent] = args;
          const percent = rawPercent !== undefined ? validatePercent(Number(rawPercent)) : initialPercent;
          const entry: RolloutEntry = { path, target, percent };
          weights.set(path, entry);
          console.log(JSON.stringify(entry));
        },
      });
    },
  };
}
