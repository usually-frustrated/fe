import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { DepsConfig, LiveConfig } from "@fe/core";

const DEFAULT_DEPS_PATH = "deps.json";
const DEFAULT_LIVE_PATH = "live.json";

function resolveConfigPath(root: string, path: string): string {
  return resolve(join(root, path));
}

async function readJsonFile<T>(fullPath: string): Promise<T | null> {
  const file = Bun.file(fullPath);
  if (!(await file.exists())) {
    return null;
  }
  return (await file.json()) as T;
}

export async function readDepsConfig(
  root: string,
  path: string = DEFAULT_DEPS_PATH,
): Promise<DepsConfig | null> {
  return readJsonFile<DepsConfig>(resolveConfigPath(root, path));
}

export async function readLiveConfig(
  root: string,
  path: string = DEFAULT_LIVE_PATH,
): Promise<LiveConfig | null> {
  return readJsonFile<LiveConfig>(resolveConfigPath(root, path));
}

export async function writeLiveConfig(
  root: string,
  config: LiveConfig,
  path: string = DEFAULT_LIVE_PATH,
): Promise<void> {
  const fullPath = resolveConfigPath(root, path);
  await mkdir(dirname(fullPath), { recursive: true });
  await Bun.write(fullPath, `${JSON.stringify(config, null, 2)}\n`);
}
