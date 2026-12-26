import { join } from "node:path";

export interface ModuleContractResult {
  ok: boolean;
  errors: string[];
  hasContract: boolean;
}

const TYPE_EXPORT_PATTERN = /\bexport\s+(?:type|interface)\b/;
const RUNTIME_EXPORT_PATTERN = /\bexport\s+(?:(?:async\s+)?function|const|let|var|class|default)\b/g;
const IMPORT_STATEMENT_PATTERN = /^\s*import\s+(?!type\b)/gm;
const IMPORT_TYPE_FROM_PATTERN = /^\s*import\s+type\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/gm;

export function validateContractSource(
  source: string,
  allowedDeps?: string[],
): string[] {
  const errors: string[] = [];

  if (!TYPE_EXPORT_PATTERN.test(source)) {
    errors.push("src/contract.ts must contain at least one type or interface export");
  }

  for (const match of source.matchAll(RUNTIME_EXPORT_PATTERN)) {
    errors.push(
      `src/contract.ts must not contain runtime export "${match[0]}" (only export type and export interface are allowed)`,
    );
  }

  if (IMPORT_STATEMENT_PATTERN.test(source)) {
    errors.push("src/contract.ts must use import type (value imports are not allowed)");
  }

  for (const match of source.matchAll(IMPORT_TYPE_FROM_PATTERN)) {
    const spec = match[1];
    if (!spec) continue;
    if (spec.startsWith("./") || spec.startsWith("../")) {
      errors.push(`src/contract.ts must not use relative import "${spec}"`);
      continue;
    }
    if (spec.startsWith("fe:")) {
      errors.push(`src/contract.ts must not import from "${spec}"`);
      continue;
    }
    if (allowedDeps && !allowedDeps.includes(spec)) {
      errors.push(`src/contract.ts imports "${spec}" which is not in allowedDeps`);
    }
  }

  return errors;
}

export async function validateModuleContract(
  dir: string,
  allowedDeps?: string[],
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
    errors.push(...validateContractSource(source, allowedDeps));
  }

  return { ok: errors.length === 0, errors, hasContract };
}
