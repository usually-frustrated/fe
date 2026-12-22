const REPOS: Record<string, string> = {
  host: "https://github.com/Alacrium-Technologies/alacrium-host",
  graph: "https://github.com/Alacrium-Technologies/alacrium-host",
  invoices: "https://github.com/Alacrium-Technologies/alacrium-invoices",
  reports: "https://github.com/Alacrium-Technologies/alacrium-reports",
  platform: "https://github.com/Alacrium-Technologies/alacrium-platform",
  sdk: "https://github.com/usually-frustrated/fe/tree/main/sandbox/alacrium-sdk",
};

export function sourceUrl(part: string, file = "index") {
  if (part === "runtime") return "https://github.com/usually-frustrated/fe/blob/main/packages/runtime/src/platform.ts";
  const repo = REPOS[part];
  if (repo) {
    if (part === "sdk") return repo + "/blob/main/src/" + file + ".ts";
    if (part === "platform") return repo;
    const name = part === "host" ? "app" : part === "graph" ? "graph" : file;
    return repo + "/blob/main/src/" + name + ".ts";
  }
  return "https://github.com/Alacrium-Technologies";
}
