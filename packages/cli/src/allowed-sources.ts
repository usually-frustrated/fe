import type { AllowedSource } from "@fe/core";

export function isSpecifierAllowedFromSource(
  specifier: string,
  sourceUri: string,
  allowedSources?: AllowedSource[],
  target?: string,
): boolean {
  if (!allowedSources || allowedSources.length === 0) {
    return true;
  }

  const entry = allowedSources.find((source) => {
    if (source.uri !== sourceUri) {
      return false;
    }
    if (source.targets && source.targets.length > 0) {
      return target !== undefined && source.targets.includes(target);
    }
    return true;
  });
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
  target?: string,
): void {
  if (!isSpecifierAllowedFromSource(specifier, sourceUri, allowedSources, target)) {
    throw new Error(
      `Specifier "${specifier}" is not allowed from source "${sourceUri}"`,
    );
  }
}
