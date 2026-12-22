import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { computeHash } from "./provenance";

export interface BomFileEntry {
  path: string;
  sha256: string;
}

export interface PublishBom {
  name: string;
  version: string;
  status: "pending" | "complete";
  inputHash: string;
  files: BomFileEntry[];
  deps: Record<string, string>;
  createdAt: string;
  completedAt?: string;
}

export const BOM_FILENAME = "bom.json";

async function sha256Hex(content: Buffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(content));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function walkFiles(dir: string, root: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".env" || entry.name.startsWith(".env.") || entry.name === "node_modules") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, root, out);
    else if (entry.isFile()) out.push(relative(root, full).replaceAll("\\", "/"));
  }
  return out.sort();
}

export async function createPublishBom(
  name: string,
  version: string,
  srcDir: string,
  deps: Record<string, string> = {},
): Promise<PublishBom> {
  const relPaths = walkFiles(srcDir, srcDir);
  const files: BomFileEntry[] = [];
  for (const path of relPaths) {
    files.push({ path, sha256: await sha256Hex(readFileSync(join(srcDir, path))) });
  }
  const inputHash = await computeHash({ name, version, files, deps });
  return {
    name,
    version,
    status: "pending",
    inputHash,
    files,
    deps,
    createdAt: new Date().toISOString(),
  };
}

export function writeBomFile(destDir: string, bom: PublishBom): string {
  mkdirSync(destDir, { recursive: true });
  const file = join(destDir, BOM_FILENAME);
  writeFileSync(file, JSON.stringify(bom, null, 2) + "\n", "utf-8");
  return file;
}

export function completeBom(bom: PublishBom): PublishBom {
  return { ...bom, status: "complete", completedAt: new Date().toISOString() };
}

export function checkBomRetry(existing: PublishBom | null, incoming: PublishBom): "upload" | "complete-only" | "noop" | "conflict" {
  if (!existing) return "upload";
  if (existing.inputHash !== incoming.inputHash) return "conflict";
  return existing.status === "complete" ? "noop" : "complete-only";
}
