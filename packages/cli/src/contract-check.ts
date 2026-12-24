import { join } from "node:path";

export interface ModuleContractResult {
  ok: boolean;
  errors: string[];
  hasContract: boolean;
}

const EXPORT_PATTERN = /\bexport\s+(?:type|interface|function|const|let|var|class|enum|default|\{|\*|async\s+function)/;

export async function validateModuleContract(
  dir: string,
): Promise<ModuleContractResult> {
  const errors: string[] = [];

  const pkgFile = Bun.file(join(dir, "package.json"));
  if (!(await pkgFile.exists())) {
    errors.push("Missing package.json");
  } else {
    try {
      const pkg = (await pkgFile.json()) as { name?: unknown };
      if (typeof pkg.name !== "string" || pkg.name.trim().length === 0) {
        errors.push("package.json must have a valid non-empty name");
      }
    } catch {
      errors.push("Invalid JSON in package.json");
    }
  }

  const indexFile = Bun.file(join(dir, "src", "index.ts"));
  if (!(await indexFile.exists())) {
    errors.push("Missing src/index.ts");
  }

  const contractFile = Bun.file(join(dir, "src", "contract.ts"));
  const hasContract = await contractFile.exists();
  if (hasContract) {
    const source = await contractFile.text();
    if (!EXPORT_PATTERN.test(source)) {
      errors.push("src/contract.ts must contain at least one export");
    }
  }

  return { ok: errors.length === 0, errors, hasContract };
}
