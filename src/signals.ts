// Evidence-signal detectors. Each returns a SignalResult with a status of
// present | partial | absent | unknown. Detectors are best-effort and fail open
// (an undeterminable check is reported as "unknown", not "absent").
//
// Weights sum to 100 and mirror spec/scoring.md.

import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { exec } from "node:child_process";
import path from "node:path";
import type { SignalResult } from "./types.js";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "out",
  "coverage",
  ".turbo",
  "vendor",
  "target",
  "__pycache__",
  ".venv",
  "venv",
]);

const MAX_FILES = 6000;
const MAX_DEPTH = 8;

interface RepoFiles {
  /** Repo-relative POSIX paths of every (non-ignored) file. */
  rel: string[];
  /** Lowercased basenames for quick membership checks. */
  baseLower: Set<string>;
  root: string;
}

/** Walk the repo collecting file paths, skipping ignored directories. */
async function collectFiles(root: string): Promise<RepoFiles> {
  const rel: string[] = [];
  const baseLower = new Set<string>();

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH || rel.length >= MAX_FILES) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (rel.length >= MAX_FILES) return;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await walk(abs, depth + 1);
      } else if (entry.isFile()) {
        rel.push(path.relative(root, abs).split(path.sep).join("/"));
        baseLower.add(entry.name.toLowerCase());
      }
    }
  }

  await walk(root, 0);
  return { rel, baseLower, root };
}

function hasBase(files: RepoFiles, ...names: string[]): boolean {
  return names.some((n) => files.baseLower.has(n.toLowerCase()));
}

function anyMatch(files: RepoFiles, re: RegExp): boolean {
  return files.rel.some((p) => re.test(p));
}

async function readPackageJson(root: string): Promise<Record<string, unknown> | null> {
  const p = path.join(root, "package.json");
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(await readFile(p, "utf8"));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Individual detectors
// ---------------------------------------------------------------------------

function detectTests(files: RepoFiles, pkg: Record<string, unknown> | null): SignalResult {
  // Test directories (test/ tests/ __tests__/) or test/spec filenames.
  // Note: a bare spec/ directory is intentionally NOT treated as tests (it is
  // commonly used for documentation); spec is matched only as a filename suffix.
  const fileMatch = anyMatch(
    files,
    /(^|\/)(test|tests|__tests__)\/|(\.|_)(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$|[^/]+_test\.(py|go)$/i,
  );
  const scripts = (pkg?.scripts ?? {}) as Record<string, string>;
  const testScript = scripts.test;
  const realTestScript =
    !!testScript && !/no test specified/i.test(testScript);
  const status = fileMatch || realTestScript ? "present" : "absent";
  const detail =
    status === "present"
      ? `detected ${fileMatch ? "test files" : ""}${fileMatch && realTestScript ? " and " : ""}${realTestScript ? "a test script" : ""}`
      : "no test files or test script found";
  return { id: "tests", label: "Tests exist", weight: 18, status, detail };
}

function detectCi(files: RepoFiles): SignalResult {
  const present =
    anyMatch(files, /^\.github\/workflows\/.+\.(ya?ml)$/i) ||
    hasBase(
      files,
      ".gitlab-ci.yml",
      "azure-pipelines.yml",
      "jenkinsfile",
      "bitbucket-pipelines.yml",
      ".travis.yml",
    ) ||
    anyMatch(files, /^\.circleci\/config\.ya?ml$/i);
  return {
    id: "ci",
    label: "CI configured",
    weight: 14,
    status: present ? "present" : "absent",
    detail: present ? "CI workflow detected" : "no CI configuration found",
  };
}

async function detectReadme(files: RepoFiles): Promise<SignalResult> {
  const readme = files.rel.find((p) => /^readme(\.(md|markdown|txt|rst))?$/i.test(p));
  if (!readme) {
    return { id: "readme", label: "README substantive", weight: 12, status: "absent", detail: "no README found" };
  }
  let text = "";
  try {
    text = await readFile(path.join(files.root, readme), "utf8");
  } catch {
    /* ignore */
  }
  const headings = (text.match(/^#{1,6}\s/gm) ?? []).length;
  if (text.length >= 500 && headings >= 2) {
    return { id: "readme", label: "README substantive", weight: 12, status: "present", detail: `${readme}: ${text.length} chars, ${headings} headings` };
  }
  return { id: "readme", label: "README substantive", weight: 12, status: "partial", detail: `${readme} present but thin (${text.length} chars, ${headings} headings)` };
}

function detectLicense(files: RepoFiles, pkg: Record<string, unknown> | null): SignalResult {
  const fileLicense = files.rel.some((p) => /^(licen[sc]e|copying)(\.|$)/i.test(p));
  const pkgLicense = typeof pkg?.license === "string" && pkg.license.length > 0;
  const present = fileLicense || pkgLicense;
  return {
    id: "license",
    label: "LICENSE present",
    weight: 8,
    status: present ? "present" : "absent",
    detail: present ? (fileLicense ? "license file found" : `package.json license: ${String(pkg?.license)}`) : "no license found",
  };
}

const LOCKFILES = [
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "poetry.lock",
  "pipfile.lock",
  "cargo.lock",
  "go.sum",
  "composer.lock",
  "gemfile.lock",
];

function detectLockfile(files: RepoFiles): SignalResult {
  const found = LOCKFILES.find((l) => files.baseLower.has(l));
  return {
    id: "lockfile",
    label: "Lockfile present",
    weight: 10,
    status: found ? "present" : "absent",
    detail: found ? `found ${found}` : "no dependency lockfile found",
  };
}

const SECRET_SCAN_EXT = new Set([
  ".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs", ".json", ".yml", ".yaml",
  ".py", ".rb", ".go", ".rs", ".java", ".kt", ".php", ".sh", ".env",
  ".cfg", ".ini", ".properties", ".xml", ".txt", ".toml",
]);
const MAX_SCAN_BYTES = 256 * 1024;

const PRIVATE_KEY_RE = /-----BEGIN (?:RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY-----/;
const AWS_KEY_RE = /\bAKIA[0-9A-Z]{16}\b/;
const GENERIC_SECRET_RE =
  /(?:secret|api[_-]?key|access[_-]?token|auth[_-]?token|password|passwd)\s*[:=]\s*['"][^'"\n]{8,}['"]/i;

async function detectSecrets(files: RepoFiles): Promise<SignalResult> {
  const findings: string[] = [];
  for (const rel of files.rel) {
    if (findings.length >= 3) break;
    const base = rel.split("/").pop() ?? rel;
    const ext = path.extname(rel).toLowerCase();
    const isEnv = /^\.env($|\.)/i.test(base) && !/\.example$|\.sample$|\.template$/i.test(base);
    if (!isEnv && !SECRET_SCAN_EXT.has(ext)) continue;
    const abs = path.join(files.root, rel);
    try {
      const st = await stat(abs);
      if (st.size > MAX_SCAN_BYTES) continue;
      const text = await readFile(abs, "utf8");
      if (PRIVATE_KEY_RE.test(text)) findings.push(`${rel}: private key block`);
      else if (AWS_KEY_RE.test(text)) findings.push(`${rel}: AWS access key id`);
      else if (isEnv && /^\s*[A-Z0-9_]+\s*=\s*\S+/m.test(text)) findings.push(`${rel}: committed .env with values`);
      else if (!isEnv && ext !== ".md" && ext !== ".txt" && GENERIC_SECRET_RE.test(text)) findings.push(`${rel}: hard-coded secret literal`);
    } catch {
      /* unreadable file: skip */
    }
  }
  const clean = findings.length === 0;
  return {
    id: "secrets",
    label: "No committed secrets",
    weight: 16,
    status: clean ? "present" : "absent",
    detail: clean ? "no obvious secrets detected" : findings.join("; "),
  };
}

function runNpmAudit(root: string): Promise<{ critical: number; high: number } | null> {
  return new Promise((resolve) => {
    // Use `exec` with a fixed command string (no user input): it goes through
    // the platform shell, which resolves `npm`/`npm.cmd` and avoids both the
    // Windows `.cmd` spawn EINVAL and the execFile+shell deprecation.
    try {
      exec(
        "npm audit --json",
        { cwd: root, timeout: 30_000, maxBuffer: 16 * 1024 * 1024 },
        (_err, stdout) => {
          // npm audit exits non-zero when vulnerabilities exist, but still prints JSON.
          if (!stdout) return resolve(null);
          try {
            const data = JSON.parse(stdout);
            const v = data?.metadata?.vulnerabilities ?? {};
            resolve({ critical: Number(v.critical ?? 0), high: Number(v.high ?? 0) });
          } catch {
            resolve(null);
          }
        },
      );
    } catch {
      resolve(null);
    }
  });
}

async function detectDependencyHealth(
  files: RepoFiles,
  pkg: Record<string, unknown> | null,
  opts: { offline: boolean },
): Promise<SignalResult> {
  const id = "deps";
  const label = "Dependency health";
  const weight = 10;
  const nodeLock = files.baseLower.has("package-lock.json") || files.baseLower.has("pnpm-lock.yaml") || files.baseLower.has("yarn.lock");
  if (!pkg || !nodeLock) {
    return { id, label, weight, status: "unknown", detail: "no Node project + lockfile to audit (v0.1 supports npm audit only)" };
  }
  if (opts.offline) {
    return { id, label, weight, status: "unknown", detail: "skipped (--offline)" };
  }
  const result = await runNpmAudit(files.root);
  if (!result) {
    return { id, label, weight, status: "unknown", detail: "npm audit unavailable (offline or errored)" };
  }
  const bad = result.critical + result.high;
  return {
    id,
    label,
    weight,
    status: bad === 0 ? "present" : "absent",
    detail: bad === 0 ? "no critical/high advisories" : `${result.critical} critical, ${result.high} high advisories`,
  };
}

function detectLint(files: RepoFiles): SignalResult {
  const present =
    anyMatch(files, /^\.eslintrc(\.(js|cjs|json|ya?ml))?$/i) ||
    anyMatch(files, /^eslint\.config\.[cm]?[jt]s$/i) ||
    anyMatch(files, /^\.prettierrc(\.|$)/i) ||
    anyMatch(files, /^prettier\.config\./i) ||
    hasBase(files, "biome.json", ".rubocop.yml", "rustfmt.toml", ".flake8", "ruff.toml", ".editorconfig");
  return {
    id: "lint",
    label: "Lint/format config",
    weight: 6,
    status: present ? "present" : "absent",
    detail: present ? "linter/formatter config detected" : "no lint/format config found",
  };
}

async function detectGitignore(files: RepoFiles): Promise<SignalResult> {
  if (!files.baseLower.has(".gitignore")) {
    return { id: "gitignore", label: ".gitignore present", weight: 6, status: "absent", detail: "no .gitignore found" };
  }
  let lines = 0;
  try {
    const text = await readFile(path.join(files.root, ".gitignore"), "utf8");
    lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#")).length;
  } catch {
    /* ignore */
  }
  if (lines >= 3) return { id: "gitignore", label: ".gitignore present", weight: 6, status: "present", detail: `${lines} rules` };
  return { id: "gitignore", label: ".gitignore present", weight: 6, status: "partial", detail: `only ${lines} rule(s)` };
}

/** Run every detector against `root`. */
export async function collectSignals(root: string, opts: { offline: boolean } = { offline: false }): Promise<SignalResult[]> {
  const files = await collectFiles(root);
  const pkg = await readPackageJson(root);
  return [
    detectTests(files, pkg),
    detectCi(files),
    await detectReadme(files),
    detectLicense(files, pkg),
    detectLockfile(files),
    await detectSecrets(files),
    await detectDependencyHealth(files, pkg, opts),
    detectLint(files),
    await detectGitignore(files),
  ];
}
