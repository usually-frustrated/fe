import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin } from "@fe/core";

const FALLBACK_STUB = `declare module "fe:*" {
  // MISSING CONTRACT TYPES: run \`fe types\` to sync module declarations into .fe/types/
  const missingContractTypes: any;
  export default missingContractTypes;
  export const __MISSING_CONTRACT_TYPES__: never;
}
`;

function toSlug(specifier: string): string {
  return specifier.replace(/^@/, "").replace(/\//g, "-");
}

function wrapModuleDeclaration(specifier: string, content: string): string {
  if (/declare\s+module\s+["']/.test(content)) {
    return content;
  }
  const indented = content
    .trimEnd()
    .split("\n")
    .map((line) => (line.length > 0 ? `  ${line}` : ""))
    .join("\n");
  return `declare module "${specifier}" {\n${indented}\n}\n`;
}

export async function syncContractTypes(
  root: string,
  contracts: Record<string, string>,
): Promise<string[]> {
  const typesDir = join(root, ".fe", "types");
  await mkdir(typesDir, { recursive: true });

  const written: string[] = [];

  for (const [specifier, content] of Object.entries(contracts)) {
    const outPath = join(typesDir, `${toSlug(specifier)}.d.ts`);
    await writeFile(outPath, wrapModuleDeclaration(specifier, content), "utf8");
    written.push(outPath);
  }

  const fallbackPath = join(typesDir, "fe-fallback.d.ts");
  await writeFile(fallbackPath, FALLBACK_STUB, "utf8");
  written.push(fallbackPath);

  return written;
}

export const typesPlugin: Plugin = {
  name: "types",
  setup(ctx) {
    ctx.commands.set("types", {
      name: "types",
      description: "Sync module contract.d.ts declarations into .fe/types/",
      usage: "fe types",
      async run() {
        const manifest = await ctx.adapters.manifest.read();
        const contracts: Record<string, string> = {};

        for (const [specifier, pkg] of Object.entries(manifest.packages)) {
          const versions = Object.keys(pkg.versions);
          const latest = versions.at(-1);
          if (!latest) continue;

          const slug = toSlug(specifier);
          const dts = await ctx.adapters.sourceStorage.fetchFile(slug, latest, "contract.d.ts");
          if (dts) {
            contracts[specifier] = dts;
          }
        }

        const written = await syncContractTypes(ctx.root, contracts);
        console.log(`Synced ${written.length} type declaration file(s) to .fe/types/`);
      },
    });
  },
};
