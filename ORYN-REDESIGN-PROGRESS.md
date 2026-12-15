# ORYN System Redesign & Recovery Progress

## Verification Baseline & Batches

### Batch 1 — Build Errors, Gemini SDK Integration, ESLint & Unit Tests
**Status:** Verified (`tsc --noEmit` & `npm test` 35/35 pass)

**Completed Edits:**
- Removed leftover Vite entry file `redesign-workspace/main.tsx` that caused `TS5097`.
- Updated `redesign-workspace/components/MotionPrimitives.tsx` (`NoInfer<T>` on `SegmentedControlProps`) to resolve 6 TypeScript `TS2322` errors.
- Installed `@google/genai`, `eslint`, `eslint-config-next`, `typescript-eslint`.
- Updated `app/api/assistant/route.ts` to use the `@google/genai` SDK (`GoogleGenAI` with `User-Agent: aistudio-build` telemetry header) and default model `gemini-4-hydrogen`.
- Added `eslint.config.mjs` extending `eslint-config-next/core-web-vitals` and wired `lint` / `test` scripts in `package.json`.

### Batch 2 — Routes, Fonts, Assets & Scroll Fixes
**Status:** Complete

**Completed Edits:**
- Configured `DM_Sans`, `Plus_Jakarta_Sans`, and `JetBrains_Mono` in `app/layout.tsx`, `tailwind.config.ts`, and `app/globals.css`, plus `@xyflow/react/dist/style.css` import ordering and OG metadata.
- Wired all `/dashboard/{tasks,clients,finance,goals,habits,vault,assistant}` pages to `<RedesignWorkspace>` with deep-linked `initialView` and `initialAssistantOpen`.
- Fixed broken auth illustration path in `AuthScreen.tsx` using `next/image` and `/images/auth-constellation.png`.
- Replaced `ToastBanner.tsx` invalid HSL `var(--accent)` reference and split keyed `<ToastCard>`.
- Replaced static `autoFocus` on `CollapsiblePanel` forms and CommandCenter onboarding with safe non-scrolling focus, added `useLayoutEffect` synchronous scroll reset + `overflow-anchor: none` on `.oryn-view-frame`, and cleared stale `2027` user-facing copy.

### Batch 3 — Design System Unification, Motion/Chart Polish & ESLint Remediation
**Status:** Complete

**Completed Edits:**
- Unified `app/globals.css`, `components/oryn/voice-orb.tsx`, `components/ui/ink-orbit-features.tsx`, `components/landing/*`, `redesign-workspace/components/LandingPage.tsx`, `redesign-workspace/components/ui/animated-ai-chat.tsx`, `redesign-workspace/components/AssistantPanel.tsx`, and `redesign-workspace/components/SettingsView.tsx` on Obsidian (`#08090B`) + Electric Cobalt (`#4C8DFF`) 60-30-10 tokens with dual dark/light parity and zero-pill discipline.
- Upgraded `FocusPomodoroWidget.tsx` ring stroke, `VisualCharts.tsx` reduced-motion-safe Recharts animations, `VoiceOrb` GPU/framer efficiency, and mobile `44px` touch targets.
- Eliminated all React 19 ESLint compiler errors (`refs`, `set-state-in-effect`, `immutability`, `purity`, `use-memo`, `exhaustive-deps`) across `redesign-workspace/*` and `components/*`.

### Batch 4 — Shell Expansion, Weekly Planner, Multi-Horizon Review Studio & Module Overhaul
**Status:** Complete (Pending Verification)

**Completed Edits:**
- Widened `.oryn-doc` (`1280px`) and `.oryn-doc-wide` (`1680px`) in `app/globals.css`, and refined `DesignSystem.tsx` and `Sidebar.tsx` (removed decorative header dots and outer glow shadows).
- Added decoupled pure-logic engines and `node:test` suites (`redesign-workspace/utils/weeklyPlanner.ts`, `weeklyPlanner.test.ts`, `reviewStudio.ts`, `reviewStudio.test.ts`).
- Built dedicated 7-day x 4-period `WeeklyPlanner.tsx` (inline scheduling, HTML5 drag-and-drop, inspector panel, mobile selector) integrated into `CommandCenterView.tsx` (`This Week` tab).
- Rebuilt `WeeklyResetView.tsx` into a multi-horizon Review Studio (`daily | weekly | monthly | quarterly | annual`) with archive persistence, Vault snapshot export, period-over-period telemetry, Recharts `ComposedChart`, reflection boards, 6-step reset checklist, actionable carry-over triage queue, and `/api/assistant` Review Intelligence.
- Elevated workspace modules (`HealthFitnessView.tsx` 7-day split cards + inline training session logger, `ProjectsAndGoalsView.tsx` 2-col card grid + exposed `statusFilter`, `CalendarView.tsx` sticky inspector rail, `FinanceView.tsx` side-by-side cashflow & category charts, `InboxAndVaultViews.tsx` sticky triage split & 2-col Vault grid, `SettingsView.tsx` 2-col desktop split) and unified square swatches, middot tags, and `focus({ preventScroll: true })` across `HabitMatrixView.tsx`, `AgencyOsView.tsx`, `StudentOsView.tsx`, and `PersonalCRMView.tsx`.

**Remaining Work:**
- Final `tsc --noEmit`, `npm test`, `compile_applet`, `lint_applet`, and live Chromium verification via `playwright-cli`.
