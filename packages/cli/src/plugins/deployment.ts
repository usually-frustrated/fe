import type { Plugin } from "@fe/core";
import { change, prepare } from "../deployment/store";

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
          const result = name === "preview" ? await prepare(ctx, args[0], args[1]) : await change(ctx, name, args[0], hooks);
          console.log(JSON.stringify(result));
        },
      });
    }
  },
};
