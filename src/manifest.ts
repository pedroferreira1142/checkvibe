// Locating and parsing the .vibe manifest.

import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import YAML from "yaml";

export const MANIFEST_NAMES = [".vibe.yaml", ".vibe.yml", ".vibe.json"];

export interface LoadedManifest {
  path: string | null;
  raw: unknown | null;
  parseError?: string;
}

/** Return the path to the first manifest file found in `dir`, or null. */
export function findManifestPath(dir: string): string | null {
  for (const name of MANIFEST_NAMES) {
    const p = path.join(dir, name);
    if (existsSync(p)) return p;
  }
  return null;
}

/**
 * Load and parse a manifest from `dir`. YAML.parse handles both YAML and JSON.
 * Returns raw === null when no file is found or parsing fails.
 */
export async function loadManifest(dir: string): Promise<LoadedManifest> {
  const p = findManifestPath(dir);
  if (!p) return { path: null, raw: null };
  try {
    const text = await readFile(p, "utf8");
    const raw = YAML.parse(text);
    return { path: p, raw };
  } catch (e) {
    return { path: p, raw: null, parseError: (e as Error).message };
  }
}
