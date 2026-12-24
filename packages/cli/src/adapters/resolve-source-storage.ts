import type { SourceStorage } from "@fe/core";
import { createGitHubSourceStorage } from "./github-source-storage";
import { createLocalSourceStorage } from "./local-source-storage";

export function resolveSourceStorage(
  root: string,
  sourcesDir: string,
  storageUri?: string,
  token?: string,
  fetchImpl?: typeof fetch,
): SourceStorage {
  if (storageUri?.startsWith("github:")) {
    return createGitHubSourceStorage({
      repo: storageUri.slice(7),
      token,
      fetchImpl,
    });
  }
  return createLocalSourceStorage(root, sourcesDir);
}
