# ORYN architecture notes

## Current foundation

- React 19 + TypeScript + Vite + Tailwind CSS 4.
- Firebase Authentication and Firestore for account-owned workspace records.
- Six semantic themes: Blackout, Knightfall, Porcelain, Graphite, Nocturne and Rosé.
- Settings view with persistent appearance preferences, explicit workspace-context consent, optional module visibility and data-management controls.
- Express/Bun server for the authenticated AI endpoint, with Gemini, Groq and OpenRouter provider fallback.
- GitHub Actions quality workflow runs TypeScript, unit tests and production build.

## Data safety

- Anonymous/local workspace data uses its own storage key.
- Authenticated workspace caches are UID-scoped.
- A new account is initialized from a blank workspace, never from the previously active local account.
- Stale asynchronous auth loads are ignored.
- Firestore reads are paginated; destructive replacement deletes are split into bounded batches.
- Disabling optional modules only changes visibility and enabled-module metadata; it does not delete records.

## Known next implementation layers

1. Move the current per-account local assistant history into owner-scoped Firestore conversations and add structured activity events.
2. Expand the current explicit task command parser into confirmed, schema-validated assistant actions for habits, courses and project updates. Never let the model write directly to Firestore.
3. Add durable focus-session history, daily logs, reflection and review periods.
4. Add real notification delivery only after a provider and permission model are selected.
5. Replace embedded reference FX constants with timestamped, source-labelled live rates. Original transaction/client amounts and source currencies are now retained to prevent repeated-switch rounding drift.
6. Add automated Firestore emulator tests for account isolation, validation and replacement flows.
7. Complete browser-level responsive/accessibility testing and visual review across all six themes.

These are intentionally not represented as complete features yet.
