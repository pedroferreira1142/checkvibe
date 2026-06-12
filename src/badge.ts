// Self-contained SVG badge generation (shields.io style). No network calls.

import type { ScanResult } from "./types.js";

// Approximate Verdana glyph width at 11px; good enough for badge sizing.
function textWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    if (/[ilijftI.,:;'!|]/.test(ch)) w += 3.5;
    else if (/[mwMW]/.test(ch)) w += 9;
    else if (/[A-Z]/.test(ch)) w += 7.5;
    else w += 6.5;
  }
  return w;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );
}

export interface BadgeContent {
  label: string;
  value: string;
  color: string;
}

/** Map a scan result to the badge's right-hand text + color. */
export function badgeContent(result: ScanResult): BadgeContent {
  if (!result.manifestPath) return { label: "vibe coded", value: "no manifest", color: "#9f9f9f" };
  if (!result.manifestValid) return { label: "vibe coded", value: "unverified", color: "#9f9f9f" };
  return { label: "vibe coded", value: `${result.confidence} · ${result.tier.name}`, color: result.tier.color };
}

const LABEL_BG = "#555";
const PAD = 12; // horizontal padding around text in each segment

export function renderBadge(content: BadgeContent): string {
  const { label, value, color } = content;
  const lw = Math.round(textWidth(label) + PAD * 2);
  const vw = Math.round(textWidth(value) + PAD * 2);
  const w = lw + vw;
  const h = 20;
  const lTextX = (lw / 2) * 10;
  const vTextX = (lw + vw / 2) * 10;
  const a11y = `vibe coded: ${value}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" role="img" aria-label="${escapeXml(a11y)}">
  <title>${escapeXml(a11y)}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="${w}" height="${h}" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${lw}" height="${h}" fill="${LABEL_BG}"/>
    <rect x="${lw}" width="${vw}" height="${h}" fill="${escapeXml(color)}"/>
    <rect width="${w}" height="${h}" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="110" text-rendering="geometricPrecision" transform="scale(.1)">
    <text x="${lTextX}" y="150" fill="#010101" fill-opacity=".3">${escapeXml(label)}</text>
    <text x="${lTextX}" y="140">${escapeXml(label)}</text>
    <text x="${vTextX}" y="150" fill="#010101" fill-opacity=".3">${escapeXml(value)}</text>
    <text x="${vTextX}" y="140">${escapeXml(value)}</text>
  </g>
</svg>
`;
}
