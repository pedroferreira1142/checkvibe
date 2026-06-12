// Interactive scaffold for a .vibe.yaml manifest.
//
// Works both interactively (TTY) and non-interactively: when stdin is not a
// TTY (e.g. `vibecheck init < answers.txt`), all input is read upfront and
// answers are consumed one line per prompt. This avoids the readline pitfall
// where piped lines arrive faster than questions are asked.

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import YAML from "yaml";
import type { Manifest } from "./types.js";
import { findManifestPath } from "./manifest.js";

type Ask = (question: string) => Promise<string>;
interface Asker {
  ask: Ask;
  close: () => void;
}

async function makeAsker(): Promise<Asker> {
  if (stdin.isTTY) {
    const rl = createInterface({ input: stdin, output: stdout });
    return { ask: (q) => rl.question(q), close: () => rl.close() };
  }
  // Non-TTY: drain stdin, then replay line by line.
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) chunks.push(chunk as Buffer);
  const lines = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
  let i = 0;
  return {
    ask: async (q) => {
      const value = lines[i++] ?? "";
      stdout.write(`${q}${value}\n`);
      return value;
    },
    close: () => {},
  };
}

async function askEnum<T extends string>(ask: Ask, question: string, choices: readonly T[], def: T): Promise<T> {
  const list = choices.map((c) => (c === def ? `[${c}]` : c)).join(" / ");
  const ans = (await ask(`${question}\n  (${list}): `)).trim().toLowerCase();
  return choices.find((c) => c.toLowerCase() === ans) ?? def;
}

async function askBool(ask: Ask, question: string, def: boolean): Promise<boolean> {
  const ans = (await ask(`${question} (${def ? "Y/n" : "y/N"}): `)).trim().toLowerCase();
  if (ans === "") return def;
  return ans.startsWith("y");
}

async function askText(ask: Ask, question: string, def = ""): Promise<string> {
  const ans = (await ask(`${question}${def ? ` [${def}]` : ""}: `)).trim();
  return ans || def;
}

export async function runInit(dir: string, today: string): Promise<number> {
  const existing = findManifestPath(dir);
  const { ask, close } = await makeAsker();
  try {
    if (existing) {
      const overwrite = await askBool(ask, `A manifest already exists at ${path.relative(dir, existing) || existing}. Overwrite?`, false);
      if (!overwrite) {
        stdout.write("Aborted.\n");
        return 1;
      }
    }

    stdout.write("\nLet's describe your app. Press Enter to accept the [default].\n\n");

    const name = await askText(ask, "App name", path.basename(path.resolve(dir)));
    const description = await askText(ask, "One-line description");
    const repository = await askText(ask, "Repository URL");
    const version = await askText(ask, "App version", "0.1.0");
    const intendedUse = await askEnum(ask, "Intended use", ["hobby", "internal", "production"] as const, "hobby");

    stdout.write("\nHow was it built? (Authorship is descriptive only — it never changes your score.)\n\n");
    const aiAuthorship = await askEnum(ask, "AI authorship", ["majority-ai", "balanced", "minority-ai"] as const, "majority-ai");
    const humanOversight = await askEnum(ask, "Human oversight", ["none", "spot-checked", "reviewed", "audited"] as const, "spot-checked");
    const toolsRaw = await askText(ask, "AI tools used (comma-separated)", "Claude Code");

    stdout.write("\nDisclosure — be honest; disclosing limitations protects your score.\n\n");
    const humanReviewed = await askBool(ask, "Has a human reviewed the code?", true);
    const securityReviewed = await askBool(ask, "Has security been deliberately reviewed?", false);
    const testing = await askEnum(ask, "Testing approach", ["none", "manual", "automated", "comprehensive"] as const, "manual");
    const dataHandling = await askEnum(ask, "Data handling", ["none", "no-pii", "pii", "sensitive"] as const, "none");
    const limitsRaw = await askText(ask, "Known limitations (semicolon-separated)");

    const by = await askText(ask, "Your name/handle for the attestation", "");

    const manifest: Manifest = {
      vts: "0.1",
      app: {
        name,
        ...(description ? { description } : {}),
        ...(repository ? { repository } : {}),
        ...(version ? { version } : {}),
        intendedUse,
      },
      vibe: {
        aiAuthorship,
        humanOversight,
        tools: toolsRaw.split(",").map((t) => t.trim()).filter(Boolean),
      },
      disclosure: {
        humanReviewed,
        securityReviewed,
        testing,
        dataHandling,
        knownLimitations: limitsRaw.split(";").map((l) => l.trim()).filter(Boolean),
      },
      attestation: {
        by: by || "anonymous",
        date: today,
        statement: "I attest this disclosure is accurate to the best of my knowledge.",
      },
    };

    const target = path.join(dir, ".vibe.yaml");
    const header = "# Vibe Transparency Standard manifest (VTS v0.1)\n# Edit freely, then run: vibecheck scan\n\n";
    await writeFile(target, header + YAML.stringify(manifest), "utf8");
    stdout.write(`\n✓ Wrote ${target}\n  Next: vibecheck scan\n`);
    return 0;
  } finally {
    close();
  }
}
