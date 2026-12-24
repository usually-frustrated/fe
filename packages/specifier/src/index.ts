/** Returns true for any opaque "fe:<id>" specifier and legacy "@scope/fe-name" / "fe-name". */
export function isMfeSpecifier(key: string): boolean {
  return /^fe:[^\s@]+$/.test(key) || /^(?:@[^/]+\/)?fe-/.test(key);
}

/** Splits "fe:<id>@1.0.0" or "@scope/fe-name@1.0.0" into { specifier, version }. */
export function parseSpecVersion(sv: string): { specifier: string; version: string } {
  const at = sv.lastIndexOf("@");
  if (at <= 0) return { specifier: sv, version: "" };
  return { specifier: sv.slice(0, at), version: sv.slice(at + 1) };
}

/** Extracts the short slug: "fe:alacrium/sdk" → "sdk", "fe:sdk" → "sdk", "@conqueso/fe-mfe-a" → "mfe-a". */
export function slugFromSpecifier(specifier: string): string {
  const withoutScheme = specifier.startsWith("fe:") ? specifier.slice(3) : specifier;
  return withoutScheme.split("/").pop()!.replace(/^fe-/, "");
}

/** Extracts the opaque ID after "fe:" (e.g. "fe:payments/checkout" → "payments/checkout"). */
export function parseFeSpecifier(specifier: string): string | null {
  if (!specifier.startsWith("fe:")) return null;
  const id = specifier.slice(3);
  return id && !/[\s@]/.test(id) ? id : null;
}
