import { dirname, join, resolve } from "path";
import { existsSync, mkdirSync, mkdtempSync, cpSync, rmSync } from "fs";
import { tmpdir } from "os";
import type { Plugin, CliContext, Hooks, PackageVersion } from "@fe/core";
import { BOM_FILENAME, completeBom, createPublishBom, writeBomFile } from "../bom";
import { readPackageMeta, readFeDeps, slugFromSpecifier } from "../helpers";
import { createProvenance } from "../provenance";

function dependency(root: string, dir: string, name: string, range: string) {
  if (/^\^?\d+\.\d+\.\d+$/.test(range)) return range;
  const slug = slugFromSpecifier(name);
  const paths = range.startsWith("file:") ? [resolve(dir, range.slice(5))] : [
    join(dir, "node_modules", name), join(root, "node_modules", name),
    join(dir, "..", slug), join(root, slug),
  ];
  for (const path of paths) {
    if (!existsSync(join(path, "package.json"))) continue;
    const meta = readPackageMeta(path);
    if (meta.name === name) return "^" + meta.version;
  }
  throw new Error(`Cannot resolve ${name}@${range} for ${dir}`);
}

async function publish(ctx: CliContext, hooks: Hooks, target: string): Promise<void> {
  const dir = join(ctx.root, target);
  const srcDir = join(dir, "src");
  const pkgJsonPath = join(dir, "package.json");

  const declared = readFeDeps(dir);
  console.log(`[fe publish] Pre-flight build for ${target}...`);

  // Try .ts then .tsx for the entry point
  let entryFile = join(srcDir, "index.ts");
  if (!existsSync(entryFile)) {
    entryFile = join(srcDir, "index.tsx");
  }

  const dryRun = await ctx.adapters.builder.build({
    entrypoints: [entryFile],
    format: "esm",
    target: "browser",
    external: Object.keys(declared),
  });
  if (!dryRun.success) {
    console.error(`[fe publish] Pre-flight failed — fix build errors before publishing.`);
    for (const log of dryRun.logs) console.error(log);
    process.exit(1);
  }

  const { name, version } = readPackageMeta(dir);
  const slug = slugFromSpecifier(name);

  const deps = Object.fromEntries(Object.entries(declared).map(([key, range]) =>
    [key, dependency(ctx.root, dir, key, range)]));
  const ext = entryFile.endsWith(".tsx") ? "tsx" : "ts";
  const bundleUrl = `/bundle/${slug}/${version}/index.${ext}`;

  const bom = await createPublishBom(name, version, srcDir, deps);
  const tmpDir = mkdtempSync(join(tmpdir(), "fe-publish-"));
  let storedBase: string;
  try {
    writeBomFile(tmpDir, bom);
    for (const file of bom.files) {
      const dest = join(tmpDir, file.path);
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(join(srcDir, file.path), dest);
    }
    cpSync(pkgJsonPath, join(tmpDir, "package.json"));
    storedBase = await ctx.adapters.sourceStorage.upload(slug, version, tmpDir);
    const localDest = join(ctx.root, storedBase);
    if (existsSync(join(localDest, BOM_FILENAME))) {
      writeBomFile(localDest, completeBom(bom));
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  const entry: PackageVersion = { url: bundleUrl, deps };
  await ctx.adapters.manifest.registerPackage(name, version, entry);

  const provenance = ctx.platform
    ? await createProvenance({
        platform: ctx.platform.uri,
        platformConfig: ctx.platform.config,
        sourceInput: { name, version, inputHash: bom.inputHash, deps },
        jitPlugins: ctx.jitPlugins.map((p) => p.name ?? "unnamed"),
        target: ctx.platform.target,
        profile: ctx.platform.profile,
      })
    : undefined;

  console.log(`Published ${name}@${version}`);
  console.log(`Source stored at: ${storedBase}`);
  console.log(`Bundle route:     ${bundleUrl}`);
  console.log(`BOM:              ${bom.files.length} files (${bom.inputHash})`);
  if (provenance) {
    console.log(`Provenance:       config=${provenance.configHash} input=${provenance.inputHash}`);
  }
  console.log(`Deps: ${Object.keys(deps).length === 0 ? "(none)" : Object.keys(deps).join(", ")}`);
  console.log(`\nPreview with: fe preview <path> ${name}@${version}`);
}

async function runPublish(ctx: CliContext, hooks: Hooks, args: string[]): Promise<void> {
  const target = args[0];
  if (!target) {
    console.error("Usage: fe publish <target>");
    process.exit(1);
  }
  await publish(ctx, hooks, target);
}

function setupPublish(ctx: CliContext, hooks: Hooks): void {
  ctx.commands.set("publish", {
    name: "publish",
    description: "Publish MFE source for JIT compilation",
    usage: "publish <target>",
    run: (args) => runPublish(ctx, hooks, args),
  });
}

export const publishPlugin: Plugin = {
  name: "publish",
  setup: setupPublish,
};
