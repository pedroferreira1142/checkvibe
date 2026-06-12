# Scoring Rubric (VTS v0.1)

The Confidence Score is deterministic, open, and versioned. Anyone can recompute it from
the manifest plus the repo. This document is the source of truth for `vibecheck scan`.

```
Confidence = clamp( round( (0.4 · T + 0.6 · E) · M ), 0, 100 )
```

- **T** — Transparency score (0–100), from the manifest.
- **E** — Evidence score (0–100), from repo signals.
- **M** — Consistency multiplier (0.70–1.05), from claims-vs-evidence alignment.

Evidence is weighted more heavily than transparency (0.6 vs 0.4) so the score is anchored
in verifiable facts, not self-report. The multiplier `M` is where over-claiming is punished
and corroboration rewarded.

---

## T — Transparency (0–100)

Points for completing the disclosure. **Authorship level (`vibe.aiAuthorship`) earns no
points and costs none** — declaring "majority-ai" is neutral by design.

| Item | Points |
|------|-------:|
| Required core present & valid (`vts`, `app.name`, `vibe.aiAuthorship`, `vibe.humanOversight`, `disclosure.*` required, `attestation.by`/`date`) | 50 |
| `app.repository` provided | 8 |
| `app.intendedUse` provided | 5 |
| `vibe.tools` non-empty | 7 |
| `vibe.components` provided | 8 |
| `disclosure.dataHandling` provided | 7 |
| `disclosure.knownLimitations` non-empty (honesty bonus) | 10 |
| `attestation.statement` provided | 5 |
| **Max** | **100** |

A present-but-invalid manifest scores **T = 0** and forces the Unverified tier.

---

## E — Evidence (0–100)

Machine-detected repo signals. Each signal is `present` (full), `partial`, or `absent`.
Weights below sum to 100. Language-specific detectors (e.g. `tsconfig` strictness) map onto
the generic signal they satisfy.

| Signal | Weight | `present` means |
|--------|-------:|-----------------|
| Tests exist | 18 | Test files and/or a test script are detected. |
| CI configured | 14 | A CI workflow is present (e.g. `.github/workflows/*`). |
| README substantive | 12 | README present and over a minimum length/section bar. |
| LICENSE present | 8 | A recognized license file. |
| Lockfile present | 10 | Reproducible deps (e.g. `package-lock.json`, `pnpm-lock.yaml`). |
| No committed secrets | 16 | Secrets scan finds no obvious keys/tokens/`.env` with secrets. |
| Dependency health | 10 | No known critical/high advisories (best-effort, e.g. `npm audit`). |
| Lint/format config | 6 | Linter/formatter config present. |
| `.gitignore` present | 6 | Present and non-trivial. |

`partial` awards half the weight. Detectors are best-effort and **fail open** (an
unrunnable check, e.g. no network for audit, is reported as `unknown` and excluded from
both numerator and denominator rather than counted as a failure).

### `intendedUse` gate

For `intendedUse: production`, the **No committed secrets** and **Dependency health**
signals are required to be at least `partial`; if either is `absent`, E is capped at 60.
This keeps a "production" claim honest without affecting hobby/internal projects.

---

## M — Consistency multiplier (0.70–1.05)

Start at `M = 1.00`, then apply adjustments and clamp to `[0.70, 1.05]`.

### Over-claim penalties (claim asserted, evidence absent)
| Claim | Contradicting evidence | Adjustment |
|-------|------------------------|-----------:|
| `disclosure.testing` is `automated`/`comprehensive` | Tests absent | −0.12 |
| `disclosure.securityReviewed: true` | Committed secrets found | −0.15 |
| `disclosure.humanReviewed: true` | (advisory only in v0.1 — not machine-verifiable) | 0 |
| `vibe.humanOversight: audited` | No tests **and** no CI | −0.08 |

### Corroboration bonuses (claim asserted, evidence confirms)
| Claim | Confirming evidence | Adjustment |
|-------|---------------------|-----------:|
| `disclosure.testing` is `automated`/`comprehensive` | Tests **and** CI present | +0.03 |
| `disclosure.securityReviewed: true` | No secrets **and** dependency health OK | +0.02 |

### Honesty shield (the key mechanic)
If a missing signal is **explicitly acknowledged** in `disclosure.knownLimitations` (matched
by keyword to the signal, e.g. a limitation mentioning "test"/"load"/"security"), the
corresponding over-claim penalty is **waived**. Disclosing a gap honestly never costs you.
Under-claiming (e.g. `testing: none` while tests exist) is never penalized.

---

## Tiers

| Confidence | Tier | Badge color |
|-----------:|------|-------------|
| 85–100 | Gold | green |
| 65–84 | Silver | blue |
| 45–64 | Bronze | orange |
| 0–44 | Unverified | lightgrey |

A missing or invalid manifest is reported as **Unverified** regardless of evidence — the
standard rewards *declaring*, and there is nothing to attest against without a manifest.

## Worked example

For [`examples/.vibe.yaml`](../examples/.vibe.yaml) in a repo with tests, CI, README,
license, lockfile, no secrets, clean deps, lint config, `.gitignore` (E ≈ 94), a complete
honest manifest (T ≈ 100), and corroborated testing claim (M ≈ 1.03):

```
Confidence = clamp(round((0.4·100 + 0.6·94) · 1.03), 0, 100)
           = clamp(round((40 + 56.4) · 1.03)) = clamp(round(99.3)) = 99  → Gold
```
