# Basic AI modes run on a free provider chosen per mode

Status: Accepted. Date: 2026-12-21.

## Context

Every mode calls Anthropic today (`callModel` in the function). The owner prefers free APIs
for basic features. The free options were checked against our rules (no keys in the app,
privacy, EU use) from the providers' own terms:

- Google AI Studio free tier is not usable: the Gemini API terms allow only the paid service
  for apps made available to users in the EEA, Switzerland or the UK, and the free tier lets
  Google use prompts to improve its products with human review.
- Cloudflare Workers AI has 10,000 free Neurons per day, states that it does not train on
  customer content, and hosts text models, a vision model (Mistral Small 3.1) and an image
  model (FLUX.1 schnell). Llama 3.2 Vision is not used: its licence excludes EU-based users.
- OpenRouter `:free` (50 calls a day), Z.ai (servers in China), NVIDIA NIM (prototyping only)
  and small one-time credits (Stability, Leonardo) do not fit.

## Decision

The model provider is a setting per mode, behind the same single Edge Function and the same
`askStructured` (Zod check, one retry with the problem named). `callModel` becomes
`callModel(provider, system, messages)`; a table maps each mode to a provider, and the
table is the only place that names one (ADR-0002 stays true: one function, one client).

First assignment, to be confirmed by a comparison on real inputs before it ships:

- Free provider (Cloudflare Workers AI): `dish`, `translate`, `enrich`, `family`, `optimize`,
  `variant`, `recognize` (vision), `illustrate` (ADR-0011).
- Stay on Anthropic until a comparison shows the free model is good enough: reading
  handwritten or printed pages and PDFs (`read`, `read_files`), which need strong cursive and
  German and Italian text recognition.

A provider answer that fails the Zod check twice, or an exhausted free allowance, ends in
the existing "the AI is used up for now" message. Falling back to the paid provider happens
only if the owner turns it on with the secret `AI_FALLBACK_TO_ANTHROPIC=1`; by default there
is no silent spending. Our rules still check every number and safety value (ADR-0003), so a
weaker model changes quality, not safety.

## Consequences

- New secrets in the Edge Function, set by the owner in the dashboard, never in chat:
  `CF_ACCOUNT_ID` and `CF_API_TOKEN`.
- The free allowance is shared by all modes: 10,000 Neurons per day, reset at 00:00 UTC.
  The usage table gets a per-mode share so images cannot starve text.
- The model that answered is already returned and logged; the provider is added to it.
- Needs a comparison script that runs the same saved inputs through both providers and
  prints the differences, run through the function so no key leaves it.
- Free-tier terms change: SOURCES.md records the date each was read; re-read before a Play
  Store release (D1).

## Amendment, 2026-12-21 (built)

The comparison script was dropped: a script would need a signed-in session and the keys
stay in the function. Instead `AI_PROVIDER_<MODE>` secrets flip one mode between providers,
and the phone checks 21 to 23 in `docs/AUDIT.md` compare them on real inputs. The usage table
keeps the day cap for drawings (`MODE_DAY_LIMITS`). `AI_FALLBACK_TO_ANTHROPIC` was not built:
an exhausted or failing free provider ends in the "used up for now" message (D17: no paid
fallback).
