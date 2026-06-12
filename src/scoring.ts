// The scoring engine. Deterministic implementation of spec/scoring.md:
//   Confidence = clamp(round((0.4*T + 0.6*E) * M), 0, 100)

import type {
  ConsistencyAdjustment,
  Manifest,
  ScanResult,
  SignalResult,
  Tier,
} from "./types.js";

const TIER_COLORS: Record<Tier["name"], string> = {
  Gold: "#2ea44f",
  Silver: "#007ec6",
  Bronze: "#fe7d37",
  Unverified: "#9f9f9f",
};

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function signal(signals: SignalResult[], id: string): SignalResult | undefined {
  return signals.find((s) => s.id === id);
}

function isAbsent(signals: SignalResult[], id: string): boolean {
  return signal(signals, id)?.status === "absent";
}

function isPresent(signals: SignalResult[], id: string): boolean {
  return signal(signals, id)?.status === "present";
}

// ---------------------------------------------------------------------------
// T — Transparency (0-100)
// ---------------------------------------------------------------------------

export function transparencyScore(manifest: Manifest | null, valid: boolean): number {
  if (!manifest || !valid) return 0;
  let t = 50; // required core present & valid
  if (manifest.app.repository) t += 8;
  if (manifest.app.intendedUse) t += 5;
  if (manifest.vibe.tools && manifest.vibe.tools.length > 0) t += 7;
  if (manifest.vibe.components && Object.keys(manifest.vibe.components).length > 0) t += 8;
  if (manifest.disclosure.dataHandling) t += 7;
  if (manifest.disclosure.knownLimitations && manifest.disclosure.knownLimitations.length > 0) t += 10;
  if (manifest.attestation.statement) t += 5;
  return Math.min(100, t);
}

// ---------------------------------------------------------------------------
// E — Evidence (0-100). Unknown signals are excluded from numerator AND
// denominator (fail open). Partial awards half weight.
// ---------------------------------------------------------------------------

export function evidenceScore(
  signals: SignalResult[],
  manifest: Manifest | null,
): { evidence: number; capped: boolean } {
  let num = 0;
  let den = 0;
  for (const s of signals) {
    if (s.status === "unknown") continue;
    den += s.weight;
    if (s.status === "present") num += s.weight;
    else if (s.status === "partial") num += s.weight / 2;
  }
  let evidence = den === 0 ? 0 : (num / den) * 100;

  // intendedUse gate: a "production" claim requires at least partial secrets +
  // dependency-health evidence, else E is capped at 60.
  let capped = false;
  if (manifest?.app.intendedUse === "production") {
    const secretsBad = isAbsent(signals, "secrets");
    const depsBad = isAbsent(signals, "deps");
    if (secretsBad || depsBad) {
      capped = evidence > 60;
      evidence = Math.min(evidence, 60);
    }
  }
  return { evidence, capped };
}

// ---------------------------------------------------------------------------
// M — Consistency multiplier (0.70-1.05)
// ---------------------------------------------------------------------------

function mentionsAny(limitations: string[] | undefined, keywords: string[]): boolean {
  if (!limitations || limitations.length === 0) return false;
  const blob = limitations.join(" ").toLowerCase();
  return keywords.some((k) => blob.includes(k));
}

export function consistency(
  manifest: Manifest | null,
  signals: SignalResult[],
  valid: boolean,
): { multiplier: number; adjustments: ConsistencyAdjustment[] } {
  const adjustments: ConsistencyAdjustment[] = [];
  if (!manifest || !valid) return { multiplier: 1, adjustments };

  const limitations = manifest.disclosure.knownLimitations;
  const claimsAutomatedTests =
    manifest.disclosure.testing === "automated" || manifest.disclosure.testing === "comprehensive";

  // Over-claim: automated/comprehensive testing claimed but no tests detected.
  if (claimsAutomatedTests && isAbsent(signals, "tests")) {
    if (mentionsAny(limitations, ["test", "coverage", "untested"])) {
      adjustments.push({ reason: "testing gap claimed but acknowledged in knownLimitations (penalty waived)", delta: 0 });
    } else {
      adjustments.push({ reason: "claims automated/comprehensive testing but no tests detected", delta: -0.12 });
    }
  }

  // Over-claim: security reviewed but secrets committed.
  if (manifest.disclosure.securityReviewed && isAbsent(signals, "secrets")) {
    if (mentionsAny(limitations, ["secret", "security", "credential", "key"])) {
      adjustments.push({ reason: "security gap acknowledged in knownLimitations (penalty waived)", delta: 0 });
    } else {
      adjustments.push({ reason: "claims security reviewed but committed secrets detected", delta: -0.15 });
    }
  }

  // Over-claim: audited oversight but neither tests nor CI present.
  if (manifest.vibe.humanOversight === "audited" && isAbsent(signals, "tests") && isAbsent(signals, "ci")) {
    if (mentionsAny(limitations, ["test", "ci", "audit"])) {
      adjustments.push({ reason: "audited oversight gap acknowledged in knownLimitations (penalty waived)", delta: 0 });
    } else {
      adjustments.push({ reason: "claims audited oversight but no tests or CI detected", delta: -0.08 });
    }
  }

  // Corroboration bonuses.
  if (claimsAutomatedTests && isPresent(signals, "tests") && isPresent(signals, "ci")) {
    adjustments.push({ reason: "testing claim corroborated by tests + CI", delta: 0.03 });
  }
  if (manifest.disclosure.securityReviewed && isPresent(signals, "secrets") && isPresent(signals, "deps")) {
    adjustments.push({ reason: "security claim corroborated by clean secrets + dependencies", delta: 0.02 });
  }

  const raw = 1 + adjustments.reduce((sum, a) => sum + a.delta, 0);
  return { multiplier: clamp(raw, 0.7, 1.05), adjustments };
}

// ---------------------------------------------------------------------------
// Tier + overall score
// ---------------------------------------------------------------------------

export function tierFor(confidence: number, hasValidManifest: boolean): Tier {
  if (!hasValidManifest) return { name: "Unverified", color: TIER_COLORS.Unverified };
  let name: Tier["name"];
  if (confidence >= 85) name = "Gold";
  else if (confidence >= 65) name = "Silver";
  else if (confidence >= 45) name = "Bronze";
  else name = "Unverified";
  return { name, color: TIER_COLORS[name] };
}

export function score(
  manifest: Manifest | null,
  valid: boolean,
  manifestPath: string | null,
  signals: SignalResult[],
): ScanResult {
  const notes: string[] = [];
  if (!manifestPath) notes.push("No .vibe manifest found — reported as Unverified. Run `vibecheck init` to create one.");
  else if (!valid) notes.push("Manifest is present but invalid — reported as Unverified. Run `vibecheck validate` for details.");

  const transparency = transparencyScore(manifest, valid);
  const { evidence, capped } = evidenceScore(signals, manifest);
  if (capped) notes.push("Evidence capped at 60: intendedUse is 'production' but secrets and/or dependency-health evidence is missing.");
  const { multiplier, adjustments } = consistency(manifest, signals, valid);

  const confidence = clamp(Math.round((0.4 * transparency + 0.6 * evidence) * multiplier), 0, 100);
  const hasValidManifest = !!manifest && valid;
  const tier = tierFor(confidence, hasValidManifest);

  return {
    manifestPath,
    manifestValid: hasValidManifest,
    transparency,
    evidence,
    evidenceCapped: capped,
    signals,
    multiplier,
    adjustments,
    confidence,
    tier,
    notes,
  };
}
