export type PlatformUri =
  | { scheme: "file"; raw: string; path: string }
  | { scheme: "github"; raw: string; host: string; owner: string; repo: string; ref?: string }
  | { scheme: "http"; raw: string; url: string };

export function parsePlatformUri(input: string): PlatformUri {
  const raw = input.trim();
  if (!raw) throw new Error("Platform URI cannot be empty.");

  if (raw.startsWith("https://") || raw.startsWith("http://")) {
    const parsed = new URL(raw);
    return { scheme: "http", raw, url: parsed.toString() };
  }

  if (raw.startsWith("github:")) {
    const rest = raw.slice("github:".length);
    const [target, ref] = rest.split("#", 2);
    const parts = target.split("/").filter(Boolean);
    if (parts.length === 2) {
      return { scheme: "github", raw, host: "github.com", owner: parts[0], repo: parts[1], ref };
    }
    if (parts.length === 3) {
      return { scheme: "github", raw, host: parts[0], owner: parts[1], repo: parts[2], ref };
    }
    throw new Error(`Invalid github platform URI "${raw}". Use github:owner/repo or github:host/owner/repo.`);
  }

  return { scheme: "file", raw, path: raw };
}
