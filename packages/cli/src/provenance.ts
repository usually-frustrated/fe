import type { BuildProfile, DeployTarget, FePlatformConfig, Provenance } from "@fe/core";

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return "{" + entries.map(([k, v]) => JSON.stringify(k) + ":" + stableStringify(v)).join(",") + "}";
}

export async function computeHash(value: unknown): Promise<string> {
  const data = new TextEncoder().encode(typeof value === "string" ? value : stableStringify(value));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

export async function createProvenance(params: {
  platform: string;
  platformConfig: unknown;
  sourceInput: unknown;
  jitPlugins?: string[];
  target?: string;
  profile?: string;
  actor?: string;
}): Promise<Provenance> {
  const configHash = await computeHash(params.platformConfig);
  const inputHash = await computeHash({
    source: params.sourceInput,
    configHash,
    jitPlugins: params.jitPlugins ?? [],
    profile: params.profile ?? null,
  });
  return {
    platform: params.platform,
    configHash,
    inputHash,
    ...(params.target ? { target: params.target } : {}),
    ...(params.profile ? { profile: params.profile } : {}),
    ...(params.actor ? { actor: params.actor } : {}),
  };
}

export function resolveTargetProfile(
  config: FePlatformConfig,
  targetName: string,
  profileOverride?: string,
): { target: DeployTarget; profileName: string; profile: BuildProfile } {
  const target = config.targets?.[targetName];
  if (!target) throw new Error(`Unknown deploy target: "${targetName}".`);
  const profileName = profileOverride ?? target.defaultProfile;
  const profile = config.buildProfiles?.[profileName];
  if (!profile) throw new Error(`Unknown build profile: "${profileName}" for target "${targetName}".`);
  return { target, profileName, profile };
}
