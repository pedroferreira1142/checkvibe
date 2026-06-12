#!/usr/bin/env node
// vibecheck — CLI for the Vibe Transparency Standard.

import { parseArgs } from "node:util";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { loadManifest } from "./manifest.js";
import { validateManifest } from "./validate.js";
import { collectSignals } from "./signals.js";
import { score } from "./scoring.js";
import { renderReport, VTS_VERSION } from "./report.js";
import { badgeContent, renderBadge } from "./badge.js";
import { runInit } from "./init.js";
import type { Manifest, ScanResult } from "./types.js";

const VERSION = "0.1.0";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const HELP = `checkvibe v${VERSION} — Vibe Transparency Standard (VTS v${VTS_VERSION})

Tag your app as vibe coded and earn a confidence rating from honest
disclosure + verifiable evidence. Declaring "vibe coded" never lowers your score.

USAGE
  checkvibe <command> [dir] [options]

COMMANDS
  init [dir]        Interactively scaffold a .vibe.yaml manifest
  validate [dir]    Validate the manifest against the schema
  scan [dir]        Compute the Confidence Score and print a report
  badge [dir]       Write badge.svg + report.md
  help              Show this help

OPTIONS
  --json            Output machine-readable JSON (validate, scan)
  --offline         Skip network-dependent checks (npm audit)
  --out <file>      Badge output path (default: badge.svg)
  --report <file>   Report output path (default: report.md)
  -h, --help        Show help
  -v, --version     Show version

EXAMPLES
  npx checkvibe scan
  checkvibe init
  checkvibe badge --out .github/vibe-badge.svg
`;

function colorForTier(name: string): (s: string) => string {
  const useColor = process.stdout.isTTY;
  const codes: Record<string, string> = { Gold: "32", Silver: "36", Bronze: "33", Unverified: "90" };
  const code = codes[name] ?? "0";
  return (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
}

const ICON: Record<string, string> = { present: "✓", partial: "~", absent: "✗", unknown: "?" };

function printScan(result: ScanResult): void {
  const paint = colorForTier(result.tier.name);
  const out = process.stdout;
  out.write("\n");
  out.write(`  ${paint(`vibe coded · ${result.confidence}/100 · ${result.tier.name}`)}\n`);
  out.write(`  T ${result.transparency.toFixed(0)}  E ${result.evidence.toFixed(0)}${result.evidenceCapped ? " (capped)" : ""}  ×M ${result.multiplier.toFixed(2)}\n\n`);
  for (const s of result.signals) {
    out.write(`  ${ICON[s.status] ?? "?"} ${s.label.padEnd(22)} ${s.status.padEnd(8)} ${s.detail}\n`);
  }
  if (result.adjustments.length > 0) {
    out.write("\n  consistency:\n");
    for (const a of result.adjustments) {
      const sign = a.delta > 0 ? "+" : "";
      out.write(`    ${sign}${a.delta.toFixed(2)}  ${a.reason}\n`);
    }
  }
  if (result.notes.length > 0) {
    out.write("\n");
    for (const n of result.notes) out.write(`  ! ${n}\n`);
  }
  out.write("\n");
}

interface Loaded {
  manifest: Manifest | null;
  valid: boolean;
  manifestPath: string | null;
  errors: string[];
}

async function loadAndValidate(dir: string): Promise<Loaded> {
  const { path: manifestPath, raw, parseError } = await loadManifest(dir);
  if (!manifestPath) return { manifest: null, valid: false, manifestPath: null, errors: [] };
  if (raw === null) return { manifest: null, valid: false, manifestPath, errors: [parseError ?? "could not parse manifest"] };
  const { valid, errors } = await validateManifest(raw);
  return { manifest: valid ? (raw as Manifest) : null, valid, manifestPath, errors };
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      offline: { type: "boolean", default: false },
      out: { type: "string" },
      report: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });

  if (values.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  const command = positionals[0] ?? "help";
  if (values.help || command === "help") {
    process.stdout.write(HELP);
    return 0;
  }

  const dir = path.resolve(positionals[1] ?? ".");

  switch (command) {
    case "init":
      return runInit(dir, today());

    case "validate": {
      const loaded = await loadAndValidate(dir);
      if (values.json) {
        process.stdout.write(JSON.stringify({ manifestPath: loaded.manifestPath, valid: loaded.valid, errors: loaded.errors }, null, 2) + "\n");
        return loaded.valid ? 0 : 1;
      }
      if (!loaded.manifestPath) {
        process.stdout.write("No .vibe manifest found. Run `vibecheck init` to create one.\n");
        return 1;
      }
      if (loaded.valid) {
        process.stdout.write(`✓ ${loaded.manifestPath} is a valid VTS v${VTS_VERSION} manifest.\n`);
        return 0;
      }
      process.stdout.write(`✗ ${loaded.manifestPath} is invalid:\n`);
      for (const e of loaded.errors) process.stdout.write(`  - ${e}\n`);
      return 1;
    }

    case "scan": {
      const loaded = await loadAndValidate(dir);
      const signals = await collectSignals(dir, { offline: values.offline });
      const result = score(loaded.manifest, loaded.valid, loaded.manifestPath, signals);
      if (values.json) {
        process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      } else {
        printScan(result);
      }
      return 0;
    }

    case "badge": {
      const loaded = await loadAndValidate(dir);
      const signals = await collectSignals(dir, { offline: values.offline });
      const result = score(loaded.manifest, loaded.valid, loaded.manifestPath, signals);
      const badgePath = path.resolve(dir, values.out ?? "badge.svg");
      const reportPath = path.resolve(dir, values.report ?? "report.md");
      await writeFile(badgePath, renderBadge(badgeContent(result)), "utf8");
      await writeFile(reportPath, renderReport(result, today()), "utf8");
      process.stdout.write(`✓ Wrote ${badgePath}\n✓ Wrote ${reportPath}\n`);
      process.stdout.write(`  ${result.confidence}/100 · ${result.tier.name}\n`);
      return 0;
    }

    default:
      process.stderr.write(`Unknown command: ${command}\n\n${HELP}`);
      return 2;
  }
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((err) => {
    process.stderr.write(`Error: ${(err as Error).message}\n`);
    process.exit(1);
  });
