# The `.vibe.yaml` Manifest (VTS v0.1)

The manifest is a single file at the repo root: **`.vibe.yaml`** (preferred) or
**`.vibe.json`**. It is the creator's self-disclosure. It is authored by hand or scaffolded
with `vibecheck init`, and validated against [`schema/vibe.schema.json`](../schema/vibe.schema.json).

## Design rules

- **Human-first.** YAML, short enum vocabularies, no required free-form essays.
- **Honesty-safe.** Every field exists so a creator can be *more* transparent, never less.
  There is no field whose honest answer lowers the score for being honest.
- **Forward-compatible.** Unknown fields are ignored by validators of the same major
  version; the `vts` version field gates breaking changes.

## Top-level shape

```yaml
vts: "0.1"                      # required — spec version

app:                            # required — what is being rated
  name: "My App"
  description: "One line on what it does."
  repository: "https://github.com/me/my-app"
  version: "1.2.0"
  intendedUse: "production"     # hobby | internal | production

vibe:                           # required — how it was built
  aiAuthorship: "majority-ai"   # majority-ai | balanced | minority-ai
  humanOversight: "reviewed"    # none | spot-checked | reviewed | audited
  tools:                        # AI tools used
    - "Claude Code"
  components:                   # optional per-area authorship
    backend: "majority-ai"
    frontend: "balanced"
    tests: "majority-ai"
    infra: "minority-ai"
    docs: "majority-ai"

disclosure:                     # required — the honesty section
  humanReviewed: true           # has a human read the code?
  securityReviewed: false       # has security been deliberately reviewed?
  testing: "automated"          # none | manual | automated | comprehensive
  dataHandling: "no-pii"        # none | no-pii | pii | sensitive
  knownLimitations:             # honest list — disclosing here is rewarded, never penalized
    - "No load testing performed."
    - "Auth uses a single shared secret; rotate before production."

attestation:                    # required — accountability
  by: "Pedro F."
  date: "2026-06-12"
  statement: "I attest this disclosure is accurate to the best of my knowledge."
```

## Field reference

### `vts` (string, required)
Spec version the manifest targets, e.g. `"0.1"`.

### `app` (object, required)
| Field | Type | Notes |
|-------|------|-------|
| `name` | string, required | App name. |
| `description` | string | One-line summary. |
| `repository` | string (URL) | Public repo, if any. |
| `version` | string | App/release version. |
| `intendedUse` | enum | `hobby` \| `internal` \| `production`. Raises the bar for evidence at higher levels (see scoring). |

### `vibe` (object, required)
| Field | Type | Notes |
|-------|------|-------|
| `aiAuthorship` | enum, required | `majority-ai` \| `balanced` \| `minority-ai`. **Does not affect the score** — purely descriptive transparency. |
| `humanOversight` | enum, required | `none` \| `spot-checked` \| `reviewed` \| `audited`. Contributes to transparency; corroborated by evidence. |
| `tools` | string[] | AI assistants used (e.g. "Claude Code", "Cursor"). |
| `components` | object | Optional per-area authorship using the `aiAuthorship` vocabulary. Areas: `backend`, `frontend`, `tests`, `infra`, `docs`. |

### `disclosure` (object, required)
| Field | Type | Notes |
|-------|------|-------|
| `humanReviewed` | boolean, required | Cross-checked against evidence in the consistency step. |
| `securityReviewed` | boolean, required | Cross-checked against secrets/dependency signals. |
| `testing` | enum, required | `none` \| `manual` \| `automated` \| `comprehensive`. Cross-checked against detected tests/CI. |
| `dataHandling` | enum | `none` \| `no-pii` \| `pii` \| `sensitive`. Higher sensitivity raises the security evidence bar. |
| `knownLimitations` | string[] | Honest limitations. **Listing limitations earns a small transparency bonus and shields matching missing-evidence from penalty** (see trust model). |

### `attestation` (object, required)
| Field | Type | Notes |
|-------|------|-------|
| `by` | string, required | Who attests (name/handle). |
| `date` | string (ISO date), required | When attested. |
| `statement` | string | The attestation text. |
| `signature` | string | Reserved for v0.3 cryptographic signing. |

## Validation

- The manifest MUST validate against `schema/vibe.schema.json`.
- `vibecheck validate` reports schema errors with field paths.
- A manifest that is present but invalid scores as **Unverified** until fixed.
