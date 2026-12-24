import type { PlatformConfig, Plugin } from "@fe/core";
import { parseSpecVersion } from "@fe/specifier";

type Consumer = { specifier: string; version: string; range: string };

function inspect(config: PlatformConfig, target?: string) {
  const consumers = new Map<string, Consumer[]>();
  const packages = [];
  for (const [specifier, entry] of Object.entries(config.packages)) {
    const versions = [];
    for (const [version, { deps }] of Object.entries(entry.versions)) {
      for (const [name, range] of Object.entries(deps)) {
        const list = consumers.get(name) ?? [];
        list.push({ specifier, version, range });
        consumers.set(name, list);
      }
      versions.push({ version, dependencies: deps });
    }
    if (!target || target === specifier) packages.push({ specifier, versions });
  }
  if (target && !packages.length) throw new Error(`Unknown package: ${target}`);
  const routes = Object.fromEntries(Object.entries(config.routes)
    .filter(([, value]) => !target || parseSpecVersion(value).specifier === target));
  return {
    evidence: "manifest",
    routes,
    packages: packages.map(pkg => ({ ...pkg, consumers: consumers.get(pkg.specifier) ?? [] })),
  };
}

function format(report: ReturnType<typeof inspect>) {
  const lines = ["Manifest declarations (runtime activity unknown)"];
  for (const [route, name] of Object.entries(report.routes)) lines.push(`${route} → ${name}`);
  for (const pkg of report.packages) {
    lines.push(pkg.specifier);
    for (const { version, dependencies } of pkg.versions) {
      lines.push(`  ${version}`);
      for (const [name, range] of Object.entries(dependencies)) {
        lines.push(`    requires ${name} ${range}`);
      }
    }
    for (const consumer of pkg.consumers) {
      lines.push(`  requested by ${consumer.specifier}@${consumer.version} (${consumer.range})`);
    }
  }
  return lines.join("\n");
}

const usage = "inspect [specifier] [--json]";

export const inspectPlugin: Plugin = {
  name: "inspect",
  setup(ctx) {
    ctx.commands.set("inspect", {
      name: "inspect",
      description: "Show routes, versions and dependencies declared in the manifest",
      usage,
      async run(args) {
        const json = args.includes("--json");
        const names = args.filter(arg => arg !== "--json");
        try {
          if (names.length > 1 || names[0]?.startsWith("-") || names[0] === "") {
            throw new Error(`Usage: fe ${usage}`);
          }
          const report = inspect(await ctx.adapters.manifest.read(), names[0]);
          console.log(json ? JSON.stringify(report) : format(report));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error(json ? JSON.stringify({ error: message }) : message);
          process.exitCode = 1;
        }
      },
    });
  },
};
