# Badge Spec (VTS v0.1)

The badge is the at-a-glance, embeddable result. It is informational; the **report** is the
auditable source of truth (see [trust-model.md](trust-model.md)).

## Anatomy

A shields.io-style two-part SVG:

```
┌──────────────┬───────────────────┐
│  vibe coded  │   87 · Gold       │
└──────────────┴───────────────────┘
   label (grey)   value (tier color)
```

- **Label** (left): always `vibe coded` — the honest tag, worn as a feature.
- **Value** (right): `<score> · <tier>`, e.g. `87 · Gold`.
- **Color** (right segment): by tier — Gold = green, Silver = blue, Bronze = orange,
  Unverified = lightgrey (see [scoring.md](scoring.md#tiers)).

## Outputs of `vibecheck badge`

1. **`badge.svg`** — self-contained SVG, embeddable anywhere.
2. **`report.md`** — human-readable breakdown: T/E/M sub-scores, every signal with its
   status (present/partial/absent/unknown) and weight, every consistency adjustment, the
   final arithmetic, plus the spec version, manifest version, and date.

## Embedding

```markdown
[![vibe coded](badge.svg)](report.md)
```

The badge SHOULD link to the report so a viewer is one click from the full breakdown — that
link is what makes transparency credible rather than decorative.

## States

| State | Right segment | Color |
|-------|---------------|-------|
| Scored | `87 · Gold` | tier color |
| No manifest | `no manifest` | lightgrey |
| Invalid manifest | `unverified` | lightgrey |

## Accessibility & rendering

- Include an SVG `<title>`/`role="img"` with text like `vibe coded: 87, Gold tier` for
  screen readers.
- Fixed height (20px), width computed from text; standard shields metrics so it sits
  naturally beside other README badges.
- No external requests — the SVG is static and self-contained (v0.1). A hosted dynamic
  endpoint (`https://.../badge/<owner>/<repo>.svg`) is a v0.3 addition.
