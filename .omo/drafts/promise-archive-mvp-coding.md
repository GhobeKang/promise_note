---
slug: promise-archive-mvp-coding
status: plan-complete
intent: clear
review_required: false
pending-action: user chooses direct implementation or high-accuracy dual review of .omo/plans/promise-archive-mvp-coding.md
approach: Build the MVP as vertical slices on a Supabase-first security foundation; React/Capacitor owns Auth and private Storage, FastAPI owns the public domain contract, and a non-exposed app_private schema plus RLS and atomic api-schema functions owns data integrity.
---

# Draft: promise-archive-mvp-coding

## Components (topology ledger)
<!-- Lock the SHAPE before depth. One row per top-level component that can succeed or fail independently. -->
<!-- id | outcome (one line) | status: active|deferred | evidence path -->
| id | outcome | status | evidence path |
| --- | --- | --- | --- |
| C1 | Product contract and Warm Evidence Archive design system are explicit and reusable | active | `docs/PROMISE_ARCHIVE_CONCEPT.md:9-596`, `.omo/drafts/promise-archive-mvp.md:153-238` |
| C2 | Supabase migrations reproduce schemas, tables, constraints, API functions, RLS, grants, seed data, and private Storage policy | active | `.omo/drafts/promise-archive-mvp.md:62-93` |
| C3 | FastAPI verifies Supabase JWTs and exposes a stable `/api/v1` contract without service-role user access | active | `.omo/drafts/promise-archive-mvp.md:38-60`, `.omo/drafts/promise-archive-mvp.md:94-123` |
| C4 | React/Vite/Capacitor client supports Auth, native shells, design primitives, recovery checkpoints, and feature routing | active | `.omo/drafts/promise-archive-mvp.md:124-152` |
| C5 | The end-to-end product flow covers category/action selection, routine design, execution/evidence, records, insight, and 14-day review | active | `docs/PROMISE_ARCHIVE_CONCEPT.md:90-323`, `docs/PROMISE_ARCHIVE_CONCEPT.md:413-508` |
| C6 | Automated security, contract, component, E2E, accessibility, visual, Android, and iOS gates prove the result | active | `.omo/drafts/promise-archive-mvp.md:207-238` |

## Open assumptions (announced defaults)
<!-- Record any default you adopt instead of asking, so the user can veto it at the gate. -->
<!-- assumption | adopted default | rationale | reversible? -->
| assumption | adopted default | rationale | reversible? |
| --- | --- | --- | --- |
| Auth | Email six-digit OTP; no password, Magic Link, or social auth | Avoids password reset and mobile deep-link scope while keeping user ownership | Yes, but cross-cutting |
| Platform | Commit both Android and iOS native shells; Android device QA first; iOS build on macOS CI | Matches Capacitor distribution without requiring a Mac in the current workspace | Yes, but packaging-wide |
| Data boundary | Expose only the `api` schema; keep tables in `app_private`; forward the user JWT | Prevents direct Data API table mutation and retains RLS under security-invoker functions | Expensive to reverse |
| Network | Online-first; persist only routine drafts, active execution checkpoints, and unsent idempotent completion commands | Prevents core data loss without building offline synchronization | Yes |
| Notifications | No push or local notifications; show opportunities and review due cards in Home | Not required by the concept MVP and avoids permission/scheduler scope | Yes |
| Return semantics | Mark return only after a computable scheduled opportunity was missed; free/context routines show elapsed facts without a return label | Avoids inventing a punitive arbitrary inactivity threshold | Yes |
| Evidence | One modality per execution; photo uploads are private, compressed, EXIF-stripped, and capped at 6 MiB (6,291,456 bytes) | Keeps checks and recovery deterministic | Yes |
| Tests | Risk-based hybrid: invariants/RLS/idempotency test-first; feature/contract tests in the same todo; E2E per vertical slice | Catches irreversible data/security defects early without making every UI change TDD | Yes |
| Active execution | One open execution globally per user | Keeps resume and pending-command behavior deterministic; starting another routine returns the existing execution | Yes, but product-wide |
| Idempotency | UUID unique by user and command type; exact replay returns the stored result, changed payload returns HTTP 409 | Makes retries safe while rejecting key reuse | No without migration |
| Trial boundary | `review_due_at = trial_started_at + interval '336 hours'` (14x24 hours); the routine timezone controls display only | Keeps the due instant stable across session/DST and profile-timezone changes | Yes |
| CI | GitHub Actions with `macos-26` for the unsigned iOS simulator build; actual branch push/run requires later explicit approval for an existing user-selected repository | Gives the Windows-hosted project an executable iOS gate without inferring remote authority | Yes |

## Findings (cited - path:lines)
- The repository is greenfield: `docs/PROMISE_ARCHIVE_CONCEPT.md` is the only non-`.omo` file.
- The product must treat minimum action completion as keeping the promise and must not count continuation as another promise: `docs/PROMISE_ARCHIVE_CONCEPT.md:37-88`.
- The core build flow and runtime execution flow are explicit: `docs/PROMISE_ARCHIVE_CONCEPT.md:90-323`.
- Feedback must be observational rather than congratulatory, and metrics are derived from executions: `docs/PROMISE_ARCHIVE_CONCEPT.md:325-385`.
- The companion has four static states and must not grow, punish, or apply emotional pressure: `docs/PROMISE_ARCHIVE_CONCEPT.md:387-411`.
- Home, review, and data concepts are defined at `docs/PROMISE_ARCHIVE_CONCEPT.md:413-558`.
- MVP inclusions and exclusions are authoritative at `docs/PROMISE_ARCHIVE_CONCEPT.md:560-584`; success criteria are at `docs/PROMISE_ARCHIVE_CONCEPT.md:586-596`.
- Supabase requires explicit grants and RLS as separate controls; new projects no longer auto-expose SQL-created tables. Primary source: `https://supabase.com/docs/guides/api/securing-your-api` and `https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically`.
- Capacitor 8 requires the web build to be synchronized into native Android/iOS projects. Primary source: `https://capacitorjs.com/docs/main/getting-started/installation`.

## Decisions (with rationale)
- Use JavaScript/JSX, not TypeScript. Custom variables and ordinary functions use `snake_case`; React hooks use framework-standard `useCamelCase`; React components and Python classes use `PascalCase`; external library identifiers retain their published names.
- Use React + Vite + React Router + TanStack Query + React Hook Form + Zod; CSS Modules and semantic CSS tokens; no Redux, Tailwind, or general UI kit.
- Use Capacitor Camera, Haptics, Preferences, and App plugins only where a planned flow consumes them.
- Use Python 3.12, FastAPI, Pydantic v2/settings, HTTPX, PyJWT crypto, Ruff, mypy, and pytest; do not add an ORM or direct PostgreSQL connection.
- Use Supabase Auth, PostgreSQL/Data API, and private Storage. The client directly uses only Auth and Storage.
- Split public `category_templates`/`action_templates` from private `goal_categories`/`personal_actions`.
- Use ten application tables: `profiles`, `category_templates`, `goal_categories`, `action_templates`, `personal_actions`, `routines`, `routine_opportunities`, `promise_executions`, `execution_evidence`, `routine_reviews`.
- Use `api` views with `with (security_invoker=true)` and `api` mutation functions declared `SECURITY INVOKER`; expose `api` only and keep `app_private` outside the Data API schema list.
- Store routine/execution snapshots and review before/after snapshots so edits never rewrite historical meaning.
- Use `started -> minimum_completed -> finished_small|finished_continued`, plus `abandoned` before minimum. Count promises from `minimum_completed_at`, never a counter table.
- Make `outcome` independent from `start_context`; store scheduled-primary, scheduled-alternative, and spontaneous context, then derive moved/returned flags with server time.
- Permit one primary evidence modality plus an optional note. Timer + note satisfies the concept example without introducing multi-row modality combinations.
- Normalize JPEG/PNG/WebP input to EXIF-free JPEG before the 6 MiB Storage upload; reserve the DB evidence path before upload so a failed link is retryable rather than orphaned.
- Treat the user-approved single active execution as global per user. Starting another routine returns `409 active_execution_exists` with the resumable execution; the client must resume or abandon it first.
- Scope command UUIDs to `(user_id, command_type, client_command_id)`. Exact duplicate payloads replay the original response; changed payloads return `409 idempotency_conflict`.
- Define computable opportunities as `time_window` records with weekday set, local start/end times, and an IANA routine timezone. Only a missed primary time-window occurrence can derive return; alternative use after a missed primary in the same local week derives moved.
- Use snake_case for project-owned JS variables, ordinary functions, props, and non-component filenames; use framework-standard `useCamelCase` for hooks and `PascalCase.jsx` for components/classes; keep third-party identifiers and wire-format keys unchanged.
- Production SMTP configuration and remote Supabase migration deployment are documented prerequisites, not automated by this MVP plan.
- Use a three-tab mobile shell: Home, Promises, Records. Put account/logout/privacy in a profile menu and 14-day review entry cards in Home/Promise detail.
- Use the independent `Warm Evidence Archive` design, MaruBuri + Pretendard, the approved palette, light-first UI, original static four-state character art, and no borrowed Claude visual assets.

## Scope IN
- Repository/tooling scaffold, environment examples, locks, root README, and `DESIGN.md`.
- Supabase local config, ordered SQL migrations, seed, pgTAP tests, `api`/`app_private` schema boundary, private evidence bucket.
- FastAPI auth boundary, error contract, domain endpoints, API schemas/services/integration adapter, unit/contract/integration tests.
- React/Vite/Capacitor app, native Android/iOS shells, design tokens/primitives, Auth, three-tab navigation, recovery checkpoints.
- All concept MVP vertical flows and required empty/loading/error/permission/recovery states.
- Agent-executed PR and release-candidate verification with stored evidence under `.omo/evidence/`.

## Scope OUT (Must NOT have)
- Password, Magic Link, social auth, push/local notifications, store submission.
- Character growth/items/customization, streaks, rewards/loss, competition/social comparison, gamified success colors.
- AI verification/coaching, health/location/calendar integrations, generated realtime graphics.
- Admin/moderation UI, private-to-public promotion workflow, recommendation learning.
- Dark mode, realtime subscriptions, full offline CRUD/sync/conflict resolution.
- ORM/direct PostgreSQL backend, service-role user CRUD, generic repository/interface/event bus, counter/character/notification/analytics tables.
- Unused future components, dependencies, assets, or placeholder files.

## Open questions
None. The user approved every announced default with `기본안 승인` on 2026-07-23.

## Metis gap analysis
- Reviewer: `/root/metis_plan_gap_analysis`
- Verdict: `GAPS FOUND`; all P0/P1 corrections are folded into the decisions above and must appear as explicit plan acceptance criteria.
- Canonical path conflict resolved to `.omo/plans/promise-archive-mvp-coding.md`.
- Superseded approval draft status, normalized JPEG storage, optional evidence note, active-execution scope, idempotency replay, schedule semantics, OTP/error contract, grants/RLS detail, recovery state, migration guard, legal assets, CI provider, and exact QA artifacts are mandatory plan content.

## Approval gate
status: approved
approved-at: 2026-07-23
approved-reply: `기본안 승인`
approved-brief: `.omo/drafts/promise-archive-mvp.md`
canonical-plan: `.omo/plans/promise-archive-mvp-coding.md`
pending-action: ask whether to start implementation or run high-accuracy dual review; do not implement until the user chooses.
<!-- When exploration is exhausted and unknowns are answered, set status: awaiting-approval. -->
<!-- That durable record is the loop guard: on a later turn read it and resume at the gate instead of re-running exploration. -->
