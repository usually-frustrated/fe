export interface BuildProfile {
  minify?: boolean;
  sourcemap?: "none" | "inline" | "external" | "linked";
  define?: Record<string, string>;
  compress?: "none" | "br" | "gzip";
}

export interface DeployTarget {
  registry: string;
  defaultProfile: string;
  prerelease?: boolean;
  promotesFrom?: string;
  origin?: string;
  storage?: string;
  auth?: string;
  rollout?: string;
  telemetry?: Record<string, unknown>;
  cdn?: Record<string, unknown>;
  jitPlugins?: string[];
}

export interface AllowedSource {
  uri: string;
  allow?: string[];
  targets?: string[];
  dangerouslyAllowAll?: boolean;
}

export interface FePlatformConfig {
  plugins?: string[];
  requiredPlugins?: string[];
  jitPlugins?: string[];
  allowedSources?: AllowedSource[];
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

export interface DepsConfig {
  deps: Record<string, string>;
  subpaths?: Record<string, string>;
}

export interface LiveConfig {
  target?: string;
  revision?: number;
  routes: Record<string, string>;
  modules?: Record<string, string>;
  release?: {
    id?: string;
    updatedAt?: string;
    provenance?: Provenance;
  };
}

export interface AuthProvider {
  name: string;
  getToken(): Promise<string | null>;
  getActor?(): Promise<string | null>;
}
