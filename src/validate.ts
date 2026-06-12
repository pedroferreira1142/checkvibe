// Validate a parsed manifest against schema/vibe.schema.json.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// ajv and ajv-formats are CommonJS. Under NodeNext ESM their types use
// `export =` and their default exports resolve to the module namespace
// (not constructable/callable), so load them through createRequire.
const require = createRequire(import.meta.url);

interface AjvInstance {
  compile(schema: unknown): CompiledValidator;
}
interface AjvConstructor {
  new (opts?: Record<string, unknown>): AjvInstance;
}
type CompiledValidator = ((data: unknown) => boolean) & {
  errors?: Array<{ instancePath?: string; message?: string }> | null;
};

// Use the 2020-12 build: the schema declares the draft 2020-12 meta-schema.
const Ajv = ((): AjvConstructor => {
  const m = require("ajv/dist/2020.js");
  return (m.default ?? m) as AjvConstructor;
})();
const addFormats = ((): ((ajv: AjvInstance) => void) => {
  const m = require("ajv-formats");
  return (m.default ?? m) as (ajv: AjvInstance) => void;
})();

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

let cached: CompiledValidator | null = null;

/**
 * Resolve schema/vibe.schema.json relative to this module. Both the compiled
 * (dist/validate.js) and dev (src/validate.ts) locations sit one level under
 * the package root, so "../schema/..." resolves correctly in either case.
 */
async function compileValidator(): Promise<CompiledValidator> {
  if (cached) return cached;
  const schemaUrl = new URL("../schema/vibe.schema.json", import.meta.url);
  const text = await readFile(fileURLToPath(schemaUrl), "utf8");
  const schema = JSON.parse(text);
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  cached = validate;
  return validate;
}

export async function validateManifest(raw: unknown): Promise<ValidationResult> {
  if (raw === null || typeof raw !== "object") {
    return { valid: false, errors: ["manifest is empty or not an object"] };
  }
  const validate = await compileValidator();
  const valid = validate(raw) === true;
  const errors = (validate.errors ?? []).map((e) => {
    const where = e.instancePath || "(root)";
    return `${where} ${e.message ?? "is invalid"}`.trim();
  });
  return { valid, errors };
}
