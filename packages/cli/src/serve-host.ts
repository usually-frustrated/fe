export interface SourceFirstHostHtmlOptions {
  title?: string;
  importMap: Record<string, string>;
  entryUrl: string;
  cspNonce?: string;
  liveConfig?: unknown;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

export function renderSourceFirstHostHtml(
  opts: SourceFirstHostHtmlOptions,
): string {
  const title = escapeHtml(opts.title ?? "App");
  const nonceAttr = opts.cspNonce
    ? ` nonce="${escapeHtml(opts.cspNonce)}"`
    : "";
  const importMapJson = serializeJsonForScript({ imports: opts.importMap });
  const liveConfigTag =
    opts.liveConfig !== undefined
      ? `\n  <script id="fe-platform-config" type="application/json"${nonceAttr}>${serializeJsonForScript(opts.liveConfig)}</script>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <script type="importmap"${nonceAttr}>${importMapJson}</script>${liveConfigTag}
</head>
<body>
  <div id="root"></div>
  <script type="module" src="${escapeHtml(opts.entryUrl)}"${nonceAttr}></script>
</body>
</html>
`;
}
