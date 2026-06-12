# Trust Model (VTS v0.1)

The whole point is that **being open about vibe coding earns trust instead of spending it.**
That only holds if the score is hard to game and clear about what it claims. This document
states the threat model, the defenses, and the limits.

## What the score *does* claim

A high Confidence Score says: *this app has the engineering hygiene users care about
(tests, CI, docs, security, reproducibility), the creator disclosed how it was built, and
their disclosure is consistent with what the repo actually contains.*

## What the score does **not** claim

- It is **not** a measure of how little AI was used. Authorship level is descriptive only
  and worth zero points.
- It is **not** a security audit or a correctness proof. Signals are best-effort heuristics.
- It is **not** a human code review. `disclosure.humanReviewed` is self-reported and, in
  v0.1, not machine-verifiable (it carries no penalty and only a transparency contribution).

Stating these limits *is* part of the trust: the badge links to a report that says exactly
what was and wasn't checked.

## Why declaring "vibe coded" never hurts you

Authorship (`vibe.aiAuthorship`) contributes 0 to all three of T, E, and M. There is no
arithmetic path by which "majority-ai" lowers the score versus "minority-ai". A creator who
is fully transparent and backs it with evidence reaches Gold exactly as easily as anyone
else. This is a deliberate, auditable property of the formula in [scoring.md](scoring.md).

## Threats and defenses

| Threat | Defense |
|--------|---------|
| **Claim quality you don't have** ("comprehensive testing", no tests) | Evidence is 60% of the base score and machine-verified; consistency multiplier applies an over-claim penalty on top. |
| **Lie in the manifest to look good** | Manifest claims that contradict evidence are penalized via `M`; the score and report expose the mismatch publicly. |
| **Game the detectors** (empty test file, trivial CI) | Signals use substance thresholds (README length/sections, non-trivial `.gitignore`); `partial` exists precisely for token-effort cases. Detector heuristics are versioned and improved over releases. |
| **Punish honesty** (creator discloses a real gap and gets dinged) | The **honesty shield**: a limitation acknowledged in `knownLimitations` waives the matching over-claim penalty. Under-claiming is never penalized. |
| **"Production" claim with no security posture** | `intendedUse: production` gates the score (caps E at 60) unless secrets and dependency-health signals pass. |
| **Forge the badge** | The badge is informational; the **report is the source of truth** and is regenerable from the manifest + repo by anyone. v0.3 adds signed attestations and a hosted verify endpoint so a badge can be checked against a recomputation. |
| **Stale badge** (score drifts as repo changes) | The report records the manifest version, spec version, commit/inputs, and date. A CI integration (v0.3) recomputes on each push so the badge can't silently rot. |

## Reproducibility & openness

- The formula, weights, and detector rules are **public and versioned** in this repo.
- Given the same manifest, repo state, and VTS version, `vibecheck scan` is **deterministic**
  — same inputs, same score.
- Every score ships with a **report** itemizing each signal (present/partial/absent/unknown),
  each consistency adjustment, and the arithmetic. Nothing is a black box.

## Accountability

`attestation` ties a name/handle and date to the disclosure. v0.1 treats this as a
good-faith statement; v0.3 adds cryptographic signatures (e.g. commit-signing or sigstore)
so an attestation can be tied to an identity and not repudiated.

## Non-goals (v0.1)

- No central authority, account, or gatekeeper — the standard is file-based and offline.
- No ranking/registry yet (a leaderboard is a later, opt-in layer).
- No runtime/behavioral analysis — scoring is static over the repo and manifest.
