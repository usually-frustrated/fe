import { Hooks } from "@fe/core";
import type { CliContext, JitPlugin, Plugin } from "@fe/core";
import { loadExternalPlugins } from "./plugin-loader";

import { createBunBuilder } from "./adapters/bun-builder";
import { createJsonConfigProvider } from "./adapters/json-config-provider";

import { buildPlugin } from "./plugins/build";
import { createJsonManifestManager } from "./adapters/json-manifest-manager";
import { createLocalArtifactStorage } from "./adapters/local-artifact-storage";
import { createLocalSourceStorage } from "./adapters/local-source-storage";
import { adminPlugin } from "./plugins/admin";
import { publishPlugin } from "./plugins/publish";
import { devPlugin } from "./plugins/dev";
import { linkPlugin } from "./plugins/link";
import { deploymentPlugin } from "./plugins/deployment";
import { servePlugin } from "./plugins/serve";
import { checkPlugin } from "./plugins/check";
import { inspectPlugin } from "./plugins/inspect";
import { newPlugin } from "./plugins/new";
import { loadPlatformConfig } from "./platform-cache";

const BUILTIN_PLUGINS: Plugin[] = [buildPlugin, servePlugin, devPlugin, linkPlugin, adminPlugin, publishPlugin, checkPlugin, inspectPlugin, newPlugin, deploymentPlugin];

export interface BootstrapOptions {
  platformUri?: string;
  configPath?: string;
  target?: string;
  profile?: string;
  fetchImpl?: typeof fetch;
}

export async function bootstrap(root: string, options?: BootstrapOptions): Promise<{ ctx: CliContext; hooks: Hooks }> {
  const localProvider = createJsonConfigProvider(root);
  const localConfig = await localProvider.get();
  const loadedPlatform = await loadPlatformConfig(root, options?.platformUri ?? options?.configPath, options?.fetchImpl);
  const feConfig = loadedPlatform
    ? {
        ...localConfig,
        plugins: loadedPlatform.config.plugins ?? localConfig.plugins,
        requiredPlugins: loadedPlatform.config.requiredPlugins ?? localConfig.requiredPlugins,
        jitPlugins: loadedPlatform.config.jitPlugins ?? localConfig.jitPlugins,
      }
    : localConfig;
  const configProvider = loadedPlatform ? { get: async () => feConfig } : localProvider;

  const ctx: CliContext = {
    root,
    adapters: {
      config: configProvider,
      artifactStorage: createLocalArtifactStorage(root, feConfig.uploadsDir),
      manifest: createJsonManifestManager(root, feConfig.manifestPath),
      builder: createBunBuilder(),
      sourceStorage: createLocalSourceStorage(root, feConfig.sourcesDir),
    },
    commands: new Map(),
    jitPlugins: [],
    ...(loadedPlatform
      ? {
          platform: {
            uri: loadedPlatform.uri,
            config: loadedPlatform.config,
            configHash: loadedPlatform.configHash,
            ...(options?.target ? { target: options.target } : {}),
            ...(options?.profile ? { profile: options.profile } : {}),
          },
        }
      : {}),
  };

  const hooks = new Hooks();

  const required = feConfig.requiredPlugins ?? [];
  const configured = new Set(feConfig.plugins ?? []);
  const missing = required.filter((name) => !configured.has(name));
  if (missing.length > 0) {
    throw new Error(`Missing required plugin(s): ${missing.join(", ")}`);
  }

  const externalPlugins = await loadExternalPlugins(root, feConfig.plugins);

  for (const plugin of [...BUILTIN_PLUGINS, ...externalPlugins]) {
    await plugin.setup(ctx, hooks);
  }

  for (const name of feConfig.jitPlugins) {
    try {
      const mod = await import(name) as { default?: JitPlugin; jitPlugin?: JitPlugin };
      const jp = mod.default ?? mod.jitPlugin;
      if (!jp || typeof jp.transform !== "function") {
        throw new Error(`JIT plugin "${name}" does not export a valid JitPlugin object.`);
      }
      ctx.jitPlugins.push(jp);
    } catch (err) {
      throw new Error(`Failed to load JIT plugin "${name}": ${(err as Error).message}`);
    }
  }

  hooks.hook("build:options", (options) => {
    const transformed = ctx.jitPlugins.reduce((opts, jp) => jp.transform(opts), options);
    Object.assign(options, transformed);
  });

  return { ctx, hooks };
}
