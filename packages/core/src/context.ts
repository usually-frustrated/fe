import type { ArtifactStorage, ManifestManager, Builder, ConfigProvider, SourceStorage } from "./adapters";
import type { JitPlugin } from "./jit-plugin";
import type { FePlatformConfig } from "./platform-schema";

export interface PlatformRuntimeContext {
  uri: string;
  config: FePlatformConfig;
  configHash: string;
  target?: string;
  profile?: string;
}

export interface CommandDef {
  name: string;
  description: string;
  usage: string;
  run(args: string[]): Promise<void>;
}

export interface CliContext {
  root: string;
  adapters: {
    config: ConfigProvider;
    artifactStorage: ArtifactStorage;
    manifest: ManifestManager;
    builder: Builder;
    sourceStorage: SourceStorage;
  };
  commands: Map<string, CommandDef>;
  jitPlugins: JitPlugin[];
  platform?: PlatformRuntimeContext;
}
