import { deploymentHandler } from "../deployment/http";
import { join } from "path";
import type { Plugin, CliContext, Hooks } from "@fe/core";
import { createJITBundler } from "@fe/compiler";

async function serveFetch(
  req: Request,
  jit: { handle: (req: Request) => Promise<Response | null> },
  root: string,
  distDir: string,
  uploadsPrefix: string,
): Promise<Response> {
  const jitResponse = await jit.handle(req);
  if (jitResponse) return jitResponse;

  const url = new URL(req.url);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;

  if (pathname.startsWith(`/${uploadsPrefix}/`)) {
    const file = Bun.file(join(root, pathname.slice(1)));
    if (await file.exists()) return new Response(file);
    return new Response("Not found", { status: 404 });
  }

  const file = Bun.file(join(distDir, pathname));
  if (await file.exists()) return new Response(file);
  return new Response("Not found", { status: 404 });
}

export async function createServeHandler(ctx: CliContext, previewId?: string) {
  const config = await ctx.adapters.config.get();
  const dist = join(ctx.root, config.shellDir, "dist");
  const deployment = deploymentHandler(ctx, previewId);
  const jit = createJITBundler({ storage: ctx.adapters.sourceStorage, jitPlugins: ctx.jitPlugins });
  return async (req: Request) => {
    const manifest = await deployment.manifest(req);
    if (manifest) return manifest;
    const path = new URL(req.url).pathname;
    const response = await serveFetch(req, jit, ctx.root, dist, config.uploadsDir);
    if (path === "/" || path === "/index.html" || response.status === 404) {
      return deployment.shell(response, path, join(dist, "index.html"));
    }
    return response;
  };
}

async function runServe(ctx: CliContext, hooks: Hooks, args: string[]): Promise<void> {
  const index = args.indexOf("--preview");
  if (index !== -1 && !args[index + 1]) throw new Error("Missing preview ID");
  const previewId = index === -1 ? undefined : args[index + 1];
  const port = args[0] && index !== 0 ? Number(args[0]) : 3000;
  const fetch = await createServeHandler(ctx, previewId);
  const uploadsDir = join(ctx.root, (await ctx.adapters.config.get()).uploadsDir);
  Bun.serve({ port, fetch, ...(previewId ? { hostname: "127.0.0.1" } : {}) });
  console.log(`Serving at http://localhost:${port}`);
  console.log(`JIT bundler active at /bundle/`);
  console.log(`Uploads served from: ${uploadsDir}`);
}

function setupServe(ctx: CliContext, hooks: Hooks): void {
  ctx.commands.set("serve", {
    name: "serve",
    description: "Serve the built shell with integrated JIT MFE bundler",
    usage: "serve [port=3000] [--preview <id>]",
    run: (args) => runServe(ctx, hooks, args),
  });
}

export const servePlugin: Plugin = {
  name: "serve",
  setup: setupServe,
};
