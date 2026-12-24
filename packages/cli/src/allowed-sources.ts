import type { AllowedSource } from "@fe/core";

export function isSpecifierAllowedFromSource(
  specifier: string,
  sourceUri: string,
  allowedSources?: AllowedSource[],
): boolean {
  if (!allowedSources || allowedSources.length === 0) {
    return true;
  }

  const entry = allowedSources.find((source) => source.uri === sourceUri);
  if (!entry) {
    return false;
  }

  if (entry.dangerouslyAllowAll === true) {
    return true;
  }

  return entry.allow?.includes(specifier) ?? false;
}

export function assertSpecifierAllowed(
  specifier: string,
  sourceUri: string,
  allowedSources?: AllowedSource[],
): void {
  if (!isSpecifierAllowedFromSource(specifier, sourceUri, allowedSources)) {
    throw new Error(
      `Specifier "${specifier}" is not allowed from source "${sourceUri}"`,
    );
  }
}
