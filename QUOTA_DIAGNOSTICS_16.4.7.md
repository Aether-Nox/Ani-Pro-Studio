# Manga Pro 16.4.7 — Quota reset verification and credential diagnostics

Install over 16.4.6 in the same unpacked extension directory. Close Options, run `npm run build`, `npm test`, reload the extension and refresh the manga tab. No Rust changes. Existing credentials, cache and encryption remain unchanged.

## Changes
- Each credential retains its automatically generated SHA-256-derived identifier, individual access and generation status, health and usage history. A new Use this key button selects a credential without entering a project name. Actual project labels remain optional; unknown project ownership is not treated as independent quota allowance.
- Start performs bounded access checks and a minimal generation probe when the selected quota scope permits. If generation authentication is invalid or denied, automatic mode tries up to two other eligible credentials in that scope. It does not rotate credentials to bypass genuine provider rate limits. Accessible credentials are preferred when available.
- Full model-discovery HTTP 429 now records an access cooldown rather than a generation cooldown. A discovery cooldown prevents immediate repeated discovery. Structured quota details take priority over generic prose for daily-vs-temporary classification.
- Local quota reset now reads back the saved cooldown and legacy flag, rejects an unverified write, invalidates cached preflight results and confirms no selected generation restriction remains. The existing five-minute reset interval and explicit confirmation are retained. No network call occurs during reset. After reset, Start can perform a fresh generation probe. Genuine generation 429 reinstates applicable limits.
- HUD identifies stored local pauses separately from fresh responses. Overview shows recorded quota source (legacy/unknown, generation HTTP 429 or manual reset).

## Use
1. Check actual quota availability in Google AI Studio. If the selected scope is incorrectly paused, stop translation, open Credentials, and click Reset local quota pause. The global status line must say the reset was cleared and storage verified, with timestamp. If it shows an error, do not clear translations.
2. On the manga page click Start Translation. If quota is available, expect a fresh probe. If a real 429 is returned, follow provider limits. If metadata access is limited, that is shown separately. No need to reimport credentials or delete cached translations.
3. Use the new per-key selection button for a credential you are authorized to use; the button does not change quota ownership or remove quota restrictions.

## Limitations
No API key alone reliably identifies its owning project through model-list access. This release does not invent project identities, automatically rotate on quota exhaustion, or promise independent allowances for 100 keys. Existing legacy cooldowns are preserved until they expire or the user explicitly verifies and resets the local restriction. Tests use mocked Chrome storage and Gemini responses; no live API or installed browser-profile test. Runtime package generated with TypeScript fallback; local existing WASM retained by update ZIP. The exact reason the user's earlier reset failed cannot be established from logs alone.
