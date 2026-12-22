import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { FeModuleConfig } from "@fe/core";

export interface LoadedModuleConfig {
  path: string;
  config: FeModuleConfig & { platform?: string };
}

const DEFAULT_LOCATIONS = ["fe.json", join(".config", "fe.json")];

export function loadModuleConfig(root: string, explicitPath?: string): LoadedModuleConfig | null {
  if (explicitPath) {
    const file = resolve(root, explicitPath);
    if (!existsSync(file)) throw new Error(`Module config not found: ${explicitPath}`);
    return { path: file, config: JSON.parse(readFileSync(file, "utf-8")) };
  }
  for (const rel of DEFAULT_LOCATIONS) {
    const file = join(root, rel);
    if (existsSync(file)) {
      return { path: file, config: JSON.parse(readFileSync(file, "utf-8")) };
    }
  }
  return null;
}
