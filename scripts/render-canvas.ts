import { readFileSync, writeFileSync } from "node:fs";

interface CanvasNode {
  id: string;
  type: "text" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  label?: string;
  text?: string;
}

interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide: "top" | "bottom" | "left" | "right";
  toNode: string;
  toSide: "top" | "bottom" | "left" | "right";
  color?: string;
  label?: string;
}

interface CanvasDoc {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

const PALETTE: Record<string, { bg: string; border: string; text: string }> = {
  "1": { bg: "#fef2f2", border: "#dc2626", text: "#7f1d1d" },
  "2": { bg: "#fff7ed", border: "#ea580c", text: "#7c2d12" },
  "3": { bg: "#fefce8", border: "#ca8a04", text: "#713f12" },
  "4": { bg: "#f0fdf4", border: "#16a34a", text: "#14532d" },
  "5": { bg: "#ecfeff", border: "#0891b2", text: "#164e63" },
  "6": { bg: "#faf5ff", border: "#7c3aed", text: "#4c1d95" },
};

const GROUP_BG: Record<string, string> = {
  "1": "#fffafa",
  "2": "#fffaf5",
  "3": "#fefdf5",
  "4": "#f6fef9",
  "5": "#f4fcfd",
  "6": "#fcf9ff",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function wrapLine(line: string, maxChars: number): string[] {
  if (line.length <= maxChars) return [line];
  const indentMatch = line.match(/^(\s*[-•]?\s*)/);
  const contIndent = indentMatch ? " ".repeat(Math.min(indentMatch[1].length, 4)) : "";
  const words = line.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (candidate.length > maxChars && cur) {
      out.push(cur);
      cur = `${contIndent}${word}`;
    } else {
      cur = candidate;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function anchor(n: CanvasNode, side: CanvasEdge["fromSide"]): [number, number] {
  if (side === "left") return [n.x, n.y + n.height / 2];
  if (side === "right") return [n.x + n.width, n.y + n.height / 2];
  if (side === "top") return [n.x + n.width / 2, n.y];
  return [n.x + n.width / 2, n.y + n.height];
}

const inputPath = process.argv[2] ?? "fe.canvas";
const outputPath = process.argv[3] ?? "fe.canvas.svg";
const doc = JSON.parse(readFileSync(inputPath, "utf-8")) as CanvasDoc;

const pad = 40;
const minX = Math.min(...doc.nodes.map((n) => n.x)) - pad;
const minY = Math.min(...doc.nodes.map((n) => n.y)) - pad;
const maxX = Math.max(...doc.nodes.map((n) => n.x + n.width)) + pad;
const maxY = Math.max(...doc.nodes.map((n) => n.y + n.height)) + pad;
const width = maxX - minX;
const height = maxY - minY;

const byId = new Map(doc.nodes.map((n) => [n.id, n]));
const parts: string[] = [];

parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width}" height="${height}" style="background:#fcfcf9;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif">`);
parts.push(`<defs>`);
for (const [k, v] of Object.entries(PALETTE)) {
  parts.push(`<marker id="arr-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 1 1 L 8 5 L 1 9" fill="none" stroke="${v.border}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker>`);
}
parts.push(`</defs>`);

// Groups first
for (const n of doc.nodes.filter((x) => x.type === "group")) {
  const pal = PALETTE[n.color ?? "4"] ?? PALETTE["4"];
  const bg = GROUP_BG[n.color ?? "4"] ?? "#f8fafc";
  parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="12" fill="${bg}" stroke="${pal.border}" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  if (n.label) {
    parts.push(`<text x="${n.x + 18}" y="${n.y + 28}" font-size="14" font-weight="700" fill="${pal.text}" letter-spacing="0.04em">${esc(n.label.toUpperCase())}</text>`);
  }
}

// Text nodes
for (const n of doc.nodes.filter((x) => x.type === "text")) {
  const pal = PALETTE[n.color ?? "4"] ?? PALETTE["4"];
  parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="10" fill="#ffffff" stroke="${pal.border}" stroke-width="1.8"/>`);
  const innerPad = 14;
  const maxChars = Math.max(24, Math.floor((n.width - innerPad * 2) / 6.7));
  const rawLines = (n.text ?? "").split("\n");
  let y = n.y + 24;
  for (const raw of rawLines) {
    if (!raw.trim()) {
      y += 8;
      continue;
    }
    const isHeading = raw.startsWith("**") && raw.endsWith("**");
    const clean = raw.replace(/\*\*/g, "").replace(/`/g, "");
    const wrapped = wrapLine(clean, isHeading ? Math.floor(maxChars * 0.92) : maxChars);
    for (const line of wrapped) {
      if (y > n.y + n.height - 8) break;
      const fill = isHeading ? pal.text : "#1e293b";
      const weight = isHeading ? "700" : "400";
      const size = isHeading ? "13.5" : "12";
      parts.push(`<text x="${n.x + innerPad}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(line)}</text>`);
      y += isHeading ? 19 : 16.5;
    }
  }
}

// Edges on top of boxes for crisp arrowheads
for (const e of doc.edges) {
  const from = byId.get(e.fromNode);
  const to = byId.get(e.toNode);
  if (!from || !to) continue;
  const [x1, y1] = anchor(from, e.fromSide);
  const [x2, y2] = anchor(to, e.toSide);
  const col = e.color ?? "4";
  const pal = PALETTE[col] ?? PALETTE["4"];
  parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.border}" stroke-width="1.8" marker-end="url(#arr-${col})"/>`);
  if (e.label) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const w = e.label.length * 6.4 + 10;
    parts.push(`<rect x="${mx - w / 2}" y="${my - 10}" width="${w}" height="18" rx="4" fill="#fcfcf9" stroke="${pal.border}" stroke-width="0.8"/>`);
    parts.push(`<text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${pal.text}">${esc(e.label)}</text>`);
  }
}

parts.push(`</svg>`);
writeFileSync(outputPath, parts.join("\n") + "\n", "utf-8");
console.log(`Rendered ${doc.nodes.length} nodes and ${doc.edges.length} edges → ${outputPath}`);
