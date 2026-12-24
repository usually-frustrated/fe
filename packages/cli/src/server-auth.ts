import type { Provenance } from "@fe/core";

export interface AuthCheckResult {
  ok: boolean;
  reason?: string;
}

export function verifyBearerAuth(req: Request, expectedToken: string | null): AuthCheckResult {
  if (expectedToken === null) {
    return { ok: true };
  }
  const header = req.headers.get("authorization");
  if (!header) {
    return { ok: false, reason: "Missing Authorization header" };
  }
  if (!header.startsWith("Bearer ")) {
    return { ok: false, reason: "Invalid Authorization header format" };
  }
  const token = header.slice("Bearer ".length);
  if (token !== expectedToken) {
    return { ok: false, reason: "Invalid bearer token" };
  }
  return { ok: true };
}

export function verifyProvenance(provenance: Provenance | undefined, expectedConfigHash: string): AuthCheckResult {
  if (!provenance) {
    return { ok: false, reason: "Missing provenance" };
  }
  if (provenance.configHash !== expectedConfigHash) {
    return { ok: false, reason: "Config hash mismatch" };
  }
  return { ok: true };
}
