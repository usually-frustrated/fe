import type { CliContext } from "@fe/core";
import { candidate, current } from "./store";

const headers = { "Cache-Control": "no-store" };

export function deploymentHandler(ctx: CliContext, previewId?: string) {
  const pinned = previewId ? candidate(ctx, previewId).config : undefined;
  const selected = async () => pinned ?? current(ctx);

  async function manifest(request: Request) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/_fe\/preview\/([a-f0-9-]{36})\.json$/);
    if (!match && url.pathname !== "/_fe/active.json") return;
    let config;
    try {
      config = match ? candidate(ctx, match[1]).config : await selected();
    } catch {
      return new Response("Unavailable snapshot", { status: match ? 404 : 503, headers });
    }
    const response = structuredClone(config);
    for (const pkg of Object.values(response.packages)) {
      for (const entry of Object.values(pkg.versions)) entry.url = new URL(entry.url, url.origin).href;
    }
    return Response.json(response, { headers });
  }

  async function shell(original: Response, path: string, index: string) {
    const config = await selected();
    if (original.status === 404 && Object.hasOwn(config.routes, path)) {
      const file = Bun.file(index);
      if (await file.exists()) original = new Response(file);
    }
    if (!original.ok) return original;
    const json = JSON.stringify(config).replaceAll("<", "\\u003c");
    const html = (await original.text()).replace(
      /(<script id="__platform__" type="application\/json">)[\s\S]*?(<\/script>)/,
      (_, start, end) => start + json + end,
    );
    return new Response(html, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  }

  return { manifest, shell };
}
