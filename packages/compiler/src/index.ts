/// <reference types="bun-types" />
import type { BuildOptions, BuildProfile, JitPlugin, SourceStorage } from "@fe/core";
import { SolidPlugin } from "bun-plugin-solid";
import { join } from "path";
import { existsSync, readFileSync } from "fs";

export interface CompileOptions {
  entrypoints: string[];
  outdir?: string;
  external?: string[];
  rootDir: string;
  naming?: string | Record<string, string>;
  plugins?: unknown[];
  minify?: boolean;
  sourcemap?: BuildProfile["sourcemap"];
  define?: Record<string, string>;
}

export async function compileMfe(options: CompileOptions) {
  const { entrypoints, outdir, external = ["@*/fe-*", "fe-*"], rootDir, naming, plugins, minify, sourcemap, define } = options;

  let buildPlugins: unknown[];
  if (plugins !== undefined) {
    buildPlugins = plugins;
  } else {
    let hasSolid = false;
    try {
      const pkgJsonPath = join(rootDir, "package.json");
      if (existsSync(pkgJsonPath)) {
        const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf-8"));
        if (pkg.dependencies?.["solid-js"] || pkg.devDependencies?.["solid-js"]) {
          hasSolid = true;
        }
      }
    } catch (e) {
      // ignore
    }
    buildPlugins = hasSolid ? [SolidPlugin()] : [];
  }

  const scoped = "@*/fe-*";
  if (external.includes(scoped)) {
    // Bun accepts only one wildcard per external pattern.
    const resolver: import("bun").BunPlugin = {
      name: "fe-scoped-externals",
      setup(build) {
        build.onResolve({ filter: /^@[^/]+\/fe-/ }, ({ path }) => ({ path, external: true }));
      },
    };
    buildPlugins = [resolver, ...buildPlugins];
  }

  const result = await Bun.build({
    entrypoints,
    outdir,
    format: "esm",
    target: "browser",
    external: external.filter(pattern => pattern !== scoped),
    plugins: buildPlugins as Parameters<typeof Bun.build>[0]["plugins"],
    naming,
    minify,
    sourcemap,
    define,
  });

  return result;
}

export interface JITBundlerOptions {
  storage: SourceStorage;
  external?: string[];
  jitPlugins?: JitPlugin[];
  buildProfiles?: Record<string, BuildProfile>;
  allowedVersions?: (slug: string, version: string) => boolean | Promise<boolean>;
  resolvePreloadUrls?: (slug: string, version: string) => string[] | Promise<string[]>;
  maxConcurrentCompiles?: number;
}

type CacheEntry = { js: string; etag: string; bunVersion: string; jitPluginNames: string[] };

function hashHex(input: string): string {
  return new Bun.CryptoHasher("sha256").update(input).digest("hex").slice(0, 16);
}

function buildBundleHeaders(etag: string, bunVersion: string, jitPluginNames: string[], preloadUrls: string[]): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/javascript",
    "Cache-Control": "public, max-age=60, s-maxage=86400",
    ETag: `"${etag}"`,
    "X-Fe-Bun-Version": bunVersion,
    "X-Fe-Jit-Plugins": jitPluginNames.join(",") || "none",
  };
  if (preloadUrls.length > 0) {
    headers.Link = preloadUrls.map((u) => `<${u}>; rel=modulepreload`).join(", ");
  }
  return headers;
}

function matchesEtag(req: Request, etag: string): boolean {
  const inm = req.headers.get("if-none-match");
  if (!inm) return false;
  return inm.trim() === "*" || inm.split(",").map((s) => s.trim()).includes(`"${etag}"`);
}

function createLimiter(max: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active += 1;
    try {
      return await fn();
    } finally {
      active -= 1;
      queue.shift()?.();
    }
  };
}

async function jitHandle(
  req: Request,
  storage: SourceStorage,
  cache: Map<string, CacheEntry>,
  inFlight: Map<string, Promise<Response>>,
  limit: <T>(fn: () => Promise<T>) => Promise<T>,
  external: string[],
  jitPlugins: JitPlugin[],
  buildProfiles: Record<string, BuildProfile>,
  allowedVersions?: (slug: string, version: string) => boolean | Promise<boolean>,
  resolvePreloadUrls?: (slug: string, version: string) => string[] | Promise<string[]>,
): Promise<Response | null> {
  const url = new URL(req.url);
  const profileMatch = url.pathname.match(/^\/bundle\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
  let profileName: string | undefined;
  let profile: BuildProfile | undefined;
  let slug: string;
  let version: string;
  let filePath: string;
  if (profileMatch && Object.prototype.hasOwnProperty.call(buildProfiles, profileMatch[1])) {
    [, profileName, slug, version, filePath] = profileMatch;
    profile = buildProfiles[profileName];
  } else {
    const match = url.pathname.match(/^\/bundle\/([^/]+)\/([^/]+)\/(.+)$/);
    if (!match) return null;
    [, slug, version, filePath] = match;
  }

  if (allowedVersions && !(await allowedVersions(slug, version))) {
    return new Response(`Version not registered: ${slug}@${version}`, { status: 404 });
  }

  const cacheKey = profileName ? `${profileName}:${slug}@${version}/${filePath}` : `${slug}@${version}/${filePath}`;

  const preloadUrls = resolvePreloadUrls ? await resolvePreloadUrls(slug, version) : [];
  const cached = cache.get(cacheKey);
  if (cached) {
    const headers = buildBundleHeaders(cached.etag, cached.bunVersion, cached.jitPluginNames, preloadUrls);
    if (matchesEtag(req, cached.etag)) return new Response(null, { status: 304, headers });
    return new Response(cached.js, { headers });
  }

  const pending = inFlight.get(cacheKey);
  if (pending) {
    const res = (await pending).clone();
    const etag = res.headers.get("etag")?.replace(/^"|"$/g, "");
    if (etag && matchesEtag(req, etag)) return new Response(null, { status: 304, headers: res.headers });
    return res;
  }

  const task = limit(() => compileForRequest(storage, cache, cacheKey, slug, version, filePath, external, jitPlugins, profileName, profile, preloadUrls));
  inFlight.set(cacheKey, task);
  try {
    const res = (await task).clone();
    const etag = res.headers.get("etag")?.replace(/^"|"$/g, "");
    if (etag && matchesEtag(req, etag)) return new Response(null, { status: 304, headers: res.headers });
    return res;
  } finally {
    inFlight.delete(cacheKey);
  }
}

async function compileForRequest(
  storage: SourceStorage,
  cache: Map<string, CacheEntry>,
  cacheKey: string,
  slug: string,
  version: string,
  filePath: string,
  external: string[],
  jitPlugins: JitPlugin[],
  profileName?: string,
  profile?: BuildProfile,
  preloadUrls: string[] = [],
): Promise<Response> {
  const allFiles = (await storage.listFiles(slug, version)).slice().sort();
  if (allFiles.length === 0) {
    return new Response(`Source not found: ${slug}@${version}`, { status: 404 });
  }

  const tmpDir = `/tmp/fe-jit/${slug}/${version}`;
  const sourceHasher = new Bun.CryptoHasher("sha256");
  for (const file of allFiles) {
    const src = await storage.fetchFile(slug, version, file);
    if (src === null) continue;
    sourceHasher.update(file + "\0" + src + "\0");
    const dest = `${tmpDir}/${file}`;
    await Bun.write(dest, src);
  }
  const sourceHash = sourceHasher.digest("hex").slice(0, 16);

  let plugins: unknown[] | undefined;
  if (jitPlugins.length > 0) {
    let opts: BuildOptions = {
      entrypoints: [`${tmpDir}/${filePath}`],
      format: "esm",
      target: "browser",
      external,
    };
    for (const jp of jitPlugins) {
      opts = jp.transform(opts);
    }
    plugins = opts.plugins;
  }

  const result = await compileMfe({
    entrypoints: [`${tmpDir}/${filePath}`],
    external,
    rootDir: tmpDir,
    plugins,
    minify: profile?.minify,
    sourcemap: profile?.sourcemap,
    define: profile?.define,
  });

  if (!result.success) {
    const msgs = result.logs.map((l: { message: string }) => l.message).join("\n");
    return new Response(`JIT compile error:\n${msgs}`, { status: 500 });
  }

  const output = result.outputs[0];
  if (!output) {
    return new Response("JIT bundler produced no output", { status: 500 });
  }

  const js = await output.text();
  const bunVersion = Bun.version;
  const jitPluginNames = jitPlugins.map((p) => p.name ?? "unnamed");
  const etag = hashHex(`${bunVersion}:${jitPluginNames.join(",")}:${profileName ?? ""}:${sourceHash}`);
  cache.set(cacheKey, { js, etag, bunVersion, jitPluginNames });

  return new Response(js, {
    headers: buildBundleHeaders(etag, bunVersion, jitPluginNames, preloadUrls),
  });
}

export function createJITBundler(options: JITBundlerOptions) {
  const { storage, external = ["@*/fe-*", "fe-*"], jitPlugins = [], buildProfiles = {}, allowedVersions, resolvePreloadUrls, maxConcurrentCompiles = 6 } = options;
  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<Response>>();
  const limit = createLimiter(Math.max(1, maxConcurrentCompiles));

  return { handle: (req: Request) => jitHandle(req, storage, cache, inFlight, limit, external, jitPlugins, buildProfiles, allowedVersions, resolvePreloadUrls) };
}
