import type { BuildOptions } from "./types";

export interface JitPlugin {
  name?: string;
  transform(options: BuildOptions): BuildOptions;
}
