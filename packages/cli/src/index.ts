#!/usr/bin/env bun
import { cwd } from "process";
import { bootstrap } from "./bootstrap";
import { extractCliFlags, initPlatformCache } from "./platform-cache";

const root = cwd();
const { platformUri, configPath, target, profile, rest } = extractCliFlags(process.argv.slice(2));
const [command, ...args] = rest;

if (command === "init") {
  if (!platformUri) {
    console.error("Usage: fe --platform <uri> init");
    process.exit(1);
  }
  const result = await initPlatformCache(root, platformUri);
  console.log(JSON.stringify(result));
  process.exit(0);
}

const { ctx } = await bootstrap(root, { platformUri, configPath, target, profile });

const cmd = ctx.commands.get(command);
if (!cmd) {
  console.error(`Commands: ${[...ctx.commands.keys()].join(" | ")}`);
  process.exit(1);
}

await cmd.run(args);
