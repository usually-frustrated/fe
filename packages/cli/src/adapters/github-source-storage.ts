import type { SourceStorage } from "@fe/core";

export interface GitHubSourceStorageOptions {
  repo: string;
  token?: string;
  apiBase?: string;
  fetchImpl?: typeof fetch;
}

interface GitHubAsset {
  name: string;
  url: string;
  browser_download_url?: string;
}

interface GitHubRelease {
  tag_name: string;
  assets: GitHubAsset[];
}

function normalizePath(relativePath: string): string {
  return relativePath.replace(/^\.?\//, "");
}

function buildHeaders(token: string | undefined, accept: string): Record<string, string> {
  const headers: Record<string, string> = { Accept: accept };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function createGitHubSourceStorage(opts: GitHubSourceStorageOptions): SourceStorage {
  const { repo, token } = opts;
  const apiBase = (opts.apiBase ?? "https://api.github.com").replace(/\/+$/, "");
  const fetchImpl = opts.fetchImpl ?? fetch;

  async function fetchRelease(slug: string, version: string): Promise<GitHubRelease | null> {
    const tag = `${slug}@${version}`;
    const url = `${apiBase}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`;
    const res = await fetchImpl(url, {
      headers: buildHeaders(token, "application/vnd.github+json"),
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`GitHub release lookup failed for ${tag}: ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as GitHubRelease;
  }

  return {
    async upload(slug: string, version: string): Promise<string> {
      throw new Error(`GitHubSourceStorage is read-only; publish ${slug}@${version} as a GitHub Release`);
    },

    async listFiles(slug: string, version: string): Promise<string[]> {
      const release = await fetchRelease(slug, version);
      if (!release) return [];
      return release.assets.map((asset) => asset.name);
    },

    async fetchFile(slug: string, version: string, relativePath: string): Promise<string | null> {
      const release = await fetchRelease(slug, version);
      if (!release) return null;

      const target = normalizePath(relativePath);
      const asset = release.assets.find((a) => normalizePath(a.name) === target);
      if (!asset) return null;

      const res = await fetchImpl(asset.url, {
        headers: buildHeaders(token, "application/octet-stream"),
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(`GitHub asset download failed for ${target}: ${res.status} ${res.statusText}`);
      }
      return await res.text();
    },
  };
}
