import { mkdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";

export async function withManifestLock<T>(root: string, run: () => Promise<T>): Promise<T> {
  const dir = join(root, ".fe", "deployments");
  const lock = join(dir, "lock");
  mkdirSync(dir, { recursive: true });
  mkdirSync(lock);
  try {
    return await run();
  } finally {
    rmdirSync(lock);
  }
}
