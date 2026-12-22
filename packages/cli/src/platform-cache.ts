import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { FePlatformConfig } from "@fe/core";
import { loadModuleConfig } from "./module-config";
import { parsePlatformUri } from "./platform-uri";
import { computeHash } from "./provenance";

export const PLATFORM_CACHE_REL = ".fe/platform.json";

export interface CachedPlatform {
  uri: string;
  etag?: string;
  configHash: string;
  config: FePlatformConfig;
  fetchedAt: string;
}

export interface LoadedPlatform {
  uri: string;
  etag?: string;
  configHash: string;
  config: FePlatformConfig;
  notModified: boolean;
}

export interface ParsedCliFlags {
  platformUri?: string;
  configPath?: string;
  target?: string;
  profile?: string;
  rest: string[];
}

export function extractCliFlags(argv: string[]): ParsedCliFlags {
  const rest: string[] = [];
  const flags: ParsedCliFlags = { rest };
  const map: Record<string, "platformUri" | "configPath" | "target" | "profile"> = {
    "--platform": "platformUri",
    "--config": "configPath",
    "--target": "target",
    "--profile": "profile",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const key = Object.prototype.hasOwnProperty.call(map, name) ? map[name] : undefined;
    if (!key) {
      rest.push(arg);
      continue;
    }
    const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
    if (!value) throw new Error(`Missing value for ${name}.`);
    flags[key] = value;
  }
  return flags;
}

export function extractPlatformFlag(argv: string[]): { platformUri?: string; rest: string[] } {
  const { platformUri, rest } = extractCliFlags(argv);
  return { platformUri, rest };
}

export function readCachedPlatform(root: string): CachedPlatform | null {
  const file = join(root, PLATFORM_CACHE_REL);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf-8")) as CachedPlatform;
  } catch {
    return null;
  }
}

export function writeCachedPlatform(root: string, entry: CachedPlatform): string {
  const file = join(root, PLATFORM_CACHE_REL);
  mkdirSync(join(root, ".fe"), { recursive: true });
  writeFileSync(file, JSON.stringify(entry, null, 2) + "\n", "utf-8");
  return file;
}

export function ensureGitignoreEntry(root: string, entry = ".fe"): void {
  const gitignorePath = join(root, ".gitignore");
  const existing = existsSync(gitignorePath) ? readFileSync(gitignorePath, "utf-8") : "";
  const lines = existing.split(/\r?\n/).map((l) => l.trim());
  if (lines.includes(entry) || lines.includes(`${entry}/`)) return;
  const prefix = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
  writeFileSync(gitignorePath, `${existing}${prefix}${entry}\n`, "utf-8");
}

export function resolveRemoteConfigUrl(uri: string): string | null {
  const parsed = parsePlatformUri(uri);
  if (parsed.scheme === "http") return parsed.url;
  if (parsed.scheme === "github") {
    const ref = parsed.ref ?? "main";
    if (parsed.host === "github.com") {
      return `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${ref}/fe.config.json`;
    }
    return `https://${parsed.host}/${parsed.owner}/${parsed.repo}/raw/${ref}/fe.config.json`;
  }
  return null;
}

export async function fetchPlatformConfig(
  root: string,
  uri: string,
  cached?: CachedPlatform | null,
  fetchImpl: typeof fetch = fetch,
): Promise<LoadedPlatform> {
  const remoteUrl = resolveRemoteConfigUrl(uri);
  const matchingCache = cached?.uri === uri ? cached : null;

  if (!remoteUrl) {
    const filePath = resolve(root, parsePlatformUri(uri).raw);
    const config = JSON.parse(readFileSync(filePath, "utf-8")) as FePlatformConfig;
    const configHash = await computeHash(config);
    return {
      uri,
      etag: configHash,
      configHash,
      config,
      notModified: matchingCache?.configHash === configHash,
    };
  }

  const headers: Record<string, string> = {};
  if (matchingCache?.etag) headers["If-None-Match"] = matchingCache.etag;

  const res = await fetchImpl(remoteUrl, { headers });
  if (res.status === 304 && matchingCache) {
    return {
      uri,
      etag: matchingCache.etag,
      configHash: matchingCache.configHash,
      config: matchingCache.config,
      notModified: true,
    };
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch platform config from "${uri}" (HTTP ${res.status}).`);
  }

  const config = (await res.json()) as FePlatformConfig;
  const configHash = await computeHash(config);
  const etag = res.headers.get("etag") ?? configHash;
  return { uri, etag, configHash, config, notModified: false };
}

export async function initPlatformCache(
  root: string,
  uri: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ uri: string; configHash: string; etag?: string; cachePath: string }> {
  const loaded = await fetchPlatformConfig(root, uri, null, fetchImpl);
  const cachePath = writeCachedPlatform(root, {
    uri: loaded.uri,
    etag: loaded.etag,
    configHash: loaded.configHash,
    config: loaded.config,
    fetchedAt: new Date().toISOString(),
  });
  ensureGitignoreEntry(root, ".fe");
  return { uri: loaded.uri, configHash: loaded.configHash, etag: loaded.etag, cachePath };
}

export async function loadPlatformConfig(
  root: string,
  flagUri?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LoadedPlatform | null> {
  const cached = readCachedPlatform(root);
  const modCfg = loadModuleConfig(root);
  const uri = flagUri ?? process.env.FE_PLATFORM_URL ?? modCfg?.config.platform ?? cached?.uri;
  if (!uri) return null;

  const loaded = await fetchPlatformConfig(root, uri, cached, fetchImpl);
  if ((cached || modCfg?.config.platform) && (!loaded.notModified || !cached || cached.uri !== loaded.uri)) {
    writeCachedPlatform(root, {
      uri: loaded.uri,
      etag: loaded.etag,
      configHash: loaded.configHash,
      config: loaded.config,
      fetchedAt: new Date().toISOString(),
    });
  }
  return loaded;
}
