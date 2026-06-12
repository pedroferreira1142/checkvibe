// Core types for the Vibe Transparency Standard (VTS v0.1).
// See ../spec for the authoritative definitions.

export type AiAuthorship = "majority-ai" | "balanced" | "minority-ai";
export type HumanOversight = "none" | "spot-checked" | "reviewed" | "audited";
export type Testing = "none" | "manual" | "automated" | "comprehensive";
export type DataHandling = "none" | "no-pii" | "pii" | "sensitive";
export type IntendedUse = "hobby" | "internal" | "production";

export interface Manifest {
  vts: string;
  app: {
    name: string;
    description?: string;
    repository?: string;
    version?: string;
    intendedUse?: IntendedUse;
  };
  vibe: {
    aiAuthorship: AiAuthorship;
    humanOversight: HumanOversight;
    tools?: string[];
    components?: Partial<Record<string, AiAuthorship>>;
  };
  disclosure: {
    humanReviewed: boolean;
    securityReviewed: boolean;
    testing: Testing;
    dataHandling?: DataHandling;
    knownLimitations?: string[];
  };
  attestation: {
    by: string;
    date: string;
    statement?: string;
    signature?: string;
  };
}

export type SignalStatus = "present" | "partial" | "absent" | "unknown";

export interface SignalResult {
  id: string;
  label: string;
  weight: number;
  status: SignalStatus;
  detail: string;
}

export type TierName = "Gold" | "Silver" | "Bronze" | "Unverified";

export interface Tier {
  name: TierName;
  color: string;
}

export interface ConsistencyAdjustment {
  reason: string;
  delta: number;
}

export interface ScanResult {
  manifestPath: string | null;
  manifestValid: boolean;
  transparency: number; // T (0-100)
  evidence: number; // E (0-100)
  evidenceCapped: boolean;
  signals: SignalResult[];
  multiplier: number; // M (0.70-1.05)
  adjustments: ConsistencyAdjustment[];
  confidence: number; // 0-100
  tier: Tier;
  notes: string[];
}
