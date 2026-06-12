# Vibe Transparency Standard — Overview

**Version:** 0.1 (draft)
**Status:** spec-first; implementation pending.

## The problem

Apps built largely with AI assistants ("vibe coded") carry an unfair stigma. Creators face
a bad choice: hide how the app was built (and risk a credibility collapse if discovered),
or disclose it (and be discounted on sight). Neither serves users, who actually want to
know one thing: **can I trust this app?**

## The idea

Make disclosure the *path* to credibility, not the cost of it. A creator openly tags their
app as vibe coded via a standard manifest, and a tool turns that disclosure — combined with
verifiable repo evidence — into a **Confidence Score** users can read at a glance.

### Three principles

1. **Transparency is the entry ticket.** You must declare how the app was built to
   participate. Declaring "vibe coded" never reduces the score.
2. **Evidence earns the score.** Confidence comes from machine-verifiable signals (tests,
   CI, docs, security, license, reproducible builds), not from claims alone.
3. **Honesty protects the score.** Claims are cross-checked against evidence. Over-claiming
   is penalized; honestly disclosing a limitation is not. This is what lets an open creator
   stay credible.

## The model

```
        ┌────────────────────┐     ┌────────────────────┐
        │  .vibe.yaml         │     │  Repo evidence      │
        │  (self-disclosure)  │     │  (machine-detected) │
        └─────────┬──────────┘     └─────────┬──────────┘
                  │                            │
            Transparency (T)             Evidence (E)
                  │                            │
                  └──────────┬─────────────────┘
                             │
                    Consistency check (C)
                  (claims ⇄ evidence alignment)
                             │
                  Confidence Score (0–100) + Tier
                             │
                      Badge + Report
```

- **Manifest** ([manifest.md](manifest.md)) — what the creator declares.
- **Scoring** ([scoring.md](scoring.md)) — how T, E, and C combine into the score.
- **Trust model** ([trust-model.md](trust-model.md)) — why this resists gaming and what the
  score does and does not claim.
- **Badge** ([badge.md](badge.md)) — how the result is shown and made auditable.

## Glossary

- **VTS** — Vibe Transparency Standard (this spec).
- **Manifest** — the `.vibe.yaml` (or `.vibe.json`) file in a repo root.
- **Confidence Score** — 0–100 number expressing how trustworthy the app is given honest
  disclosure. *Not* a measure of how little AI was used.
- **Tier** — Gold / Silver / Bronze / Unverified band of the Confidence Score.
- **Signal** — one machine-detectable piece of repo evidence (e.g. "tests present").

## Roadmap

- **v0.1 (now): spec-first.** Manifest format, scoring rubric, trust model, badge spec,
  JSON Schema, worked example. ← this repo.
- **v0.2: `vibecheck` CLI (TypeScript/Node).**
  - `vibecheck init` — interactive scaffold of `.vibe.yaml`.
  - `vibecheck validate` — validate a manifest against the JSON Schema.
  - `vibecheck scan` — collect evidence signals, run consistency checks, compute the score.
  - `vibecheck badge` — write `badge.svg` + a human-readable `report.md`.
- **v0.3+:** hosted badge endpoint, signed attestations, GitHub Action, public registry.
