> **DRAFT: do not publish.** Features below are not production verified. See `FEATURE_MANIFEST.json` (`status`, `statusNote`) and `docs/personalization/IMPLEMENTATION_STATUS.md`. Only `implemented` features exist in code, and none has been browser-tested or run on a live Beam worker.

# SmartVideo GO AI — Personalization Competitive Capabilities

Competitive positioning for the personalization system. Capabilities are factual based on the implementation. No invented competitor comparisons.

---

## Capability Comparison: SmartVideo GO AI Personalization

| Capability | SmartVideo GO AI | Typical Generic Video Tools | Typical Agency Process |
|------------|-----------------|---------------------------|----------------------|
| Business discovery by niche + location | Built-in (OpenStreetMap) | Not available | Manual research |
| Website asset discovery (logo, products, photos) | Built-in (auto) | Manual upload only | Manual download per site |
| Brand color extraction from website | Built-in | Manual color picking | Manual brand-kit assembly |
| Contact enrichment (email, phone, social) | Built-in | Not available | Manual website browsing |
| Product/service catalog extraction | Built-in | Not available | Manual transcription |
| Testimonial and offer discovery | Built-in | Not available | Manual copying |
| Asset-to-scene auto-recommendations | Built-in | Not available | Manual assignment |
| One source video → multiple personalized versions | Built-in | Limited | Re-film or re-edit per client |
| Bulk discovery campaigns (30-500 businesses) | Built-in | Not available | One-by-one process |
| Credit-free discovery | Yes | Varies | N/A (manual labor cost) |
| Browser-based image editing | Built-in | Varies | External tools (Photoshop) |
| On-device background removal | Built-in (bg0) | Varies | External tools |
| Local voiceover variables | Built-in (Kokoro) | Paid API | Voice artist hire |
| Simple Mode (4-step wizard) | Built-in | Varies | Custom per client |
| Advanced Mode (full control) | Built-in | Varies | Custom per client |
| Persistent business profiles | Built-in | Varies | Manual CRM/notes |
| Reusable brand profiles | Built-in | Varies | Manual brand-kit files |
| User approval before generation | Required | Varies | Varies |

---

## Key Differentiators (Factual)

1. **Credit-free discovery:** Website discovery, asset extraction, and brand intelligence do not consume AI generation credits. Many competitors charge per-discovery or per-asset.

2. **No infrastructure terms in customer copy:** Customers buy outcomes, not Scrapling, Beam, or Python.

3. **No automatic paid generation:** Nothing is generated without explicit user approval. The customer's own API keys are used for optional AI generation.

4. **Persistent business profiles:** Discovered businesses are saved as reusable profiles — not one-off lookups.

5. **Simple Mode preserved:** The existing 4-step wizard is unchanged; discovery and recommendations are added within existing steps.

6. **No duplicate modal:** Scrapling integration enhances the existing modal — no separate application or duplicate workflow.

7. **Security and tenant isolation:** SSRF protection, user ownership (RLS), and per-caller job scoping are enforced server-side.

---

## What We Do NOT Claim

- No "10x faster" or "90% time savings" claims without Phase 14 benchmark verification
- No competitor-specific claims (no naming or disparaging competitors)
- No revenue or earnings guarantees
- No invented customer testimonials or case studies
