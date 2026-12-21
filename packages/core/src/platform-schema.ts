export interface BuildProfile {
  minify?: boolean;
  sourcemap?: "none" | "inline" | "external" | "linked";
  define?: Record<string, string>;
  compress?: "none" | "br" | "gzip";
}

export interface DeployTarget {
  registry: string;
  defaultProfile: string;
  origin?: string;
  storage?: string;
  auth?: string;
  rollout?: string;
  telemetry?: Record<string, unknown>;
  cdn?: Record<string, unknown>;
  jitPlugins?: string[];
}

export interface FePlatformConfig {
  plugins?: string[];
  requiredPlugins?: string[];
  jitPlugins?: string[];
  buildProfiles?: Record<string, BuildProfile>;
  targets?: Record<string, DeployTarget>;
  overrides?: Record<string, Partial<DeployTarget>>;
}

export interface FeModuleConfig {
  description?: string;
  screenshots?: string[];
  mocks?: Record<string, unknown>;
  tags?: string[];
}

export interface Provenance {
  platform: string;
  configHash: string;
  inputHash: string;
  target?: string;
  profile?: string;
  actor?: string;
}

export interface AuthProvider {
  name: string;
  getToken(): Promise<string | null>;
  getActor?(): Promise<string | null>;
}
