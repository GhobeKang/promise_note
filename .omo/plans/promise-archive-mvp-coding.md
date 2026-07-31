# promise-archive-mvp-coding - Work Plan

## TL;DR (For humans)
**What you'll get:** Android와 iOS 소스를 포함한 Promise Archive MVP입니다. 이메일 OTP 로그인부터 약속 만들기, 작은 실행·증거 기록, 사실 기반 기록/인사이트, 14일 점검까지 한 흐름으로 동작하며 FastAPI와 Supabase SQL 구성이 함께 제공됩니다.

**Why this approach:** 사용자 데이터는 외부에 노출되지 않는 스키마와 행 단위 권한으로 보호하고, 앱의 모든 상태 변경은 사용자 토큰을 그대로 전달하는 단일 API 경계를 통과합니다. 기능은 실제 사용자 흐름 단위로 완성하고 중복 탭·재시도·앱 재시작에서도 기록이 부풀거나 사라지지 않도록 원자성과 멱등성을 먼저 고정합니다.

**What it will NOT do:** 알림, 소셜 로그인, 전체 오프라인 동기화, 관리자 기능, AI 코치, 스트릭·포인트·보상, 다크 모드, 원격 배포, 앱 서명 및 스토어 제출은 포함하지 않습니다.

**Effort:** XL
**Risk:** High - 인증/RLS/비공개 사진, 동시 실행 멱등성, Android·iOS 수명주기를 함께 검증해야 하는 교차 플랫폼 MVP입니다.
**Decisions to sanity-check:** 이메일 6자리 OTP, 사용자당 전역 실행 1개, 계산 가능한 일정 누락에만 복귀/이동 판정, MaruBuri+Pretendard와 따뜻한 종이·테라코타 팔레트, iOS 빌드 시점의 GitHub 검증 브랜치 별도 승인입니다.

Your next move: 바로 구현을 시작하거나, 구현 전에 고정밀 이중 검토를 한 번 더 실행합니다. Full execution detail follows below.

---

> TL;DR (machine): XL/high-risk greenfield MVP; FastAPI + React/Capacitor Android/iOS + Supabase SQL/RLS/Storage, 38 evidence-bound tasks and four independent final gates.

## Scope
### Must have
- Greenfield repository bootstrap with root `AGENTS.md`, `.editorconfig`, `.gitignore`, `.node-version` fixed to `22.23.1`, root `package.json`/`package-lock.json` pinning `supabase@2.75.0`, `README.md`, and project-root `DESIGN.md`.
- `backend/` Python 3.12 FastAPI package using `uv`, a `src/promise_archive` layout, Pydantic v2 models, HTTPX Data API adapter, PyJWT/JWKS validation, Ruff, mypy, pytest, and no ORM/direct PostgreSQL client.
- `frontend/` React 19 + Vite JavaScript/JSX package, React Router 7, TanStack Query 5, React Hook Form 7, Zod 4, Supabase JS 2, Phosphor icons, Vitest/Testing Library/MSW/Playwright, and CSS Modules over semantic tokens.
- Capacitor 8 Android/iOS projects with App, Camera, Haptics, and Preferences adapters; `webDir` is `dist`; native sources and lock/resolution files are committed.
- Supabase local configuration that exposes only the `api` schema. Application tables live in `app_private`; private Storage uses the `promise-evidence` bucket.
- Ordered migration files:
  - `supabase/migrations/20260723000100_app_schema.sql`
  - `supabase/migrations/20260723000200_api_security.sql`
  - `supabase/migrations/20260723000300_catalog_routine_api.sql`
  - `supabase/migrations/20260723000400_execution_evidence_api.sql`
  - `supabase/migrations/20260723000500_insight_review_api.sql`
  - `supabase/migrations/20260723000600_storage_policies.sql`
- Ten tables: `profiles`, `category_templates`, `goal_categories`, `action_templates`, `personal_actions`, `routines`, `routine_opportunities`, `promise_executions`, `execution_evidence`, and `routine_reviews`.
- Every user-owned child carries `user_id`, uses `(user_id, id)` parent uniqueness plus composite FKs, has indexed RLS/filter columns, and preserves history through routine/execution/review snapshots.
- Explicit default-privilege revocation, object-level grants, RLS policies, `api` views declared `with (security_invoker=true)`, mutation functions declared `SECURITY INVOKER`, and pgTAP proof for anon/user-A/user-B/direct-schema attempts.
- Email six-digit OTP through Supabase Auth; production custom SMTP remains a documented deployment prerequisite. FastAPI receives only the access token, validates it, and forwards it request-by-request with the publishable key.
- Error envelope `{error: {code, message, details, retryable, request_id}}`; status mapping: 401 auth/session, 403 policy, 404 invisible/missing, 409 state/idempotency, 422 validation, 429 OTP/rate limit, 502 upstream protocol, 503/504 retryable upstream.
- Three-tab app shell (`홈`, `약속`, `기록`) plus profile menu. Required routes cover OTP, first-promise onboarding, catalog/personal action, category activate/rest/archive, four-step routine builder, Home, active execution, evidence, routine detail/rest/archive, records/insights, and 14-day review.
- Execution state `started -> minimum_completed -> finished_small|finished_continued`, with `abandoned` allowed only before minimum. One open execution globally per user; promise count derives from `minimum_completed_at`.
- Retry-sensitive category/action/routine creation and execution/evidence/review command UUID uniqueness by `(user_id, command_type, client_command_id)`: an identical replay returns the original result, while key reuse with changed target/payload returns `409 idempotency_conflict`.
- Start context and outcome remain independent. Only a missed primary `time_window` opportunity can derive `returned_after_gap`; using an alternative after the missed primary in the same routine-local ISO week derives `moved_from_plan`.
- One primary evidence modality (`photo|timer|number|one_line|simple_confirm`) plus optional note. Timer + note is supported; `one_line` requires the note.
- Photo inputs JPEG/PNG/WebP are decoded, resized to a 2048 px maximum edge, stripped of EXIF through canvas re-encode, output as JPEG quality 0.82 (retry 0.72 if needed), rejected above 6 MiB (6,291,456 bytes), reserved in DB before upload, and uploaded with `upsert:false`.
- Online-first recovery for only four local records: `routine_builder_draft_v1`, `active_execution_checkpoint_v1`, `pending_commands_v1`, and `pending_photo_evidence_v1`. Auth tokens and image bytes are not written to Preferences.
- Design metaphor: a quiet personal archive desk, not a productivity scoreboard—warm paper surfaces hold concise factual records, ink-like typography establishes trust, terracotta acts like a restrained archival mark, and the small keeper observes without judging or rewarding.
- Warm Evidence Archive design: local MaruBuri Regular/SemiBold for titles/observations and Pretendard Variable for UI/body/numbers; canvas `#F7F2E8`, surface `#FFFDF8`, primary `#26221E`, secondary `#61594F`, muted `#746A5F`, terracotta `#9A4A32`, accent-soft `#F0DDD3`, decorative-ring `#D3C7B8`, control-border `#998A79`, focus `#8F3F2B`, error `#A13B39`, and error-surface `#F7E5E2`; 4/8 spacing, 10-12 px card radius, 52 px primary CTA, at least 48 px touch targets, safe-area/dynamic-type/reduced-motion rules, equal finish/continue hierarchy, and four original static companion assets.
- Deterministic observational insights from execution rows: total kept promises, recent continuation/spontaneous/moved/returned facts, four-week per-routine rhythm, insufficient-data state, and no scores/predictions.
- 14-day review due at the absolute instant `trial_started_at + interval '336 hours'` (14x24 hours, independent of session/DST timezone). `keep` ends the initial review cycle; minimum/normal size, primary/alternative opportunity, or frequency adjustments start a new 14-day cycle; `archive` preserves all history.
- Agent-executed database, backend, frontend, E2E, accessibility, visual, real-Chromium Lighthouse, Android build/smoke, and macOS 26 unsigned iOS simulator gates, with artifacts in `.omo/evidence/`.

### Must NOT have (guardrails, anti-slop, scope boundaries)
- No password, Magic Link, social auth, push/local notifications, store submission, service-role user CRUD, or secret key in the browser/backend user path.
- No `public` or `app_private` schema in the Data API exposed-schema list; no `SECURITY DEFINER` API mutation function; no unqualified dynamic SQL or wildcard grants.
- No direct domain-table calls from React, ORM/SQLAlchemy, direct PostgreSQL connection, generic repository/interface/event-bus layer, or duplicated domain rules that exist only in FastAPI.
- No hard delete in normal user flows, aggregate/counter/character/notification/event tables, materialized analytics, realtime subscriptions, or premature full-text/trigram indexes.
- No multiple simultaneous active executions, additional promise count for continuation, evidence failure that reverses completion, device clock as the authoritative state-transition clock, or arbitrary seven-day return rule.
- No full offline CRUD, conflict resolver, background sync engine, cached auth refresh token in Capacitor Preferences, or storage of raw photo bytes in local recovery state.
- No streaks, points, badges, confetti, gamified green success hierarchy, competition/social comparison, AI coach/verification, health/location/calendar integration, character growth/items/customization, dark mode, or generated realtime animation.
- No gradients, glass/clay effects, giant pills, copied Claude mascot/layout/assets, generic dashboard chrome, arbitrary hex/spacing values outside tokens, hover-only actions, or color-only states.
- No tutorial carousel, empty Settings tab, admin/moderation UI, private-to-public promotion workflow, learned recommendation ranking, or advanced prediction dashboard.
- No unused dependency/component/asset/placeholder. Do not create an empty retirement folder; only move a genuinely superseded pre-existing file to `review/retired/<date>/` with a note.
- Do not run `supabase db push`, link or mutate a remote Supabase project, configure production SMTP, publish a deployment, sign native binaries, or submit stores in this plan.
- Do not create or push a remote repository by default. One branch push to an existing user-selected GitHub repository is permitted only after a later explicit approval solely to execute the unsigned `macos-26` iOS verification; without it the iOS gate and overall plan remain incomplete.

## Verification strategy
> All checks are agent-executed. The sole human intervention is explicit authorization for the external GitHub branch/run needed by the iOS build; no credential or remote target is inferred.
- Test decision: approved risk-based hybrid. Write failing pgTAP/domain tests first for RLS, state transitions, schedule derivation, idempotency, and concurrency; add FastAPI contract and React component tests in the same implementation todo; add Playwright scenarios with each complete vertical slice.
- Database commands from repository root: `npm ci`, `npm run db:start`, `npm run db:reset`, `npm run db:lint`, `npm run db:test`. `db:lint` expands to `supabase db lint --local --schema app_private,api --level warning --fail-on error`; `db:test` expands to `supabase test db --local`.
- Backend commands from `backend/`: `uv sync --locked --all-groups`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy src`, `uv run pytest -q`.
- Frontend commands from `frontend/`: `npm ci`, `npm run lint`, `npm run check:unused`, `npm run test:unit`, `npm run build`, `npm run test:e2e -- --project=chromium`.
- Native commands: `npm run build && npx cap sync android && .\android\gradlew.bat -p android lintDebug testDebugUnitTest assembleDebug` on Windows; after explicit approval to push the verification branch to an existing user-selected GitHub repository, run `npm run build && npx cap sync ios && xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug CODE_SIGNING_ALLOWED=NO build` on GitHub Actions `macos-26`.
- Visual/accessibility matrix: Playwright Chromium at 360x800, 390x844, 430x932, and 1440x900; default text and browser 200% zoom; reduced motion; keyboard-only; axe with zero serious/critical violations; screenshots for OTP, empty/populated Home, builder steps, active/minimum/finish, evidence error, records, and review.
- Performance: production build in real Playwright-controlled Chrome, mobile and desktop Lighthouse 100 for performance/accessibility/best-practices/SEO on login and seeded Home, no React Doctor performance finding, and zero unnecessary renders reported by `react-scan/lite` on audited navigation.
- Security fixtures: two fixed users (`11111111-1111-4111-8111-111111111111`, `22222222-2222-4222-8222-222222222222`), anon, expired JWT, wrong audience, missing `kid`, direct `Accept-Profile|Content-Profile: app_private`, cross-owner row IDs, cross-owner Storage paths, replayed command IDs, and concurrent minimum/finish calls.
- Time fixtures: Asia/Seoul boundary at 23:59/00:00, America/New_York DST transition, missed primary versus non-computable context opportunity, exactly-before/at 14-day due, and profile-timezone change after routine creation.
- Every todo writes `.omo/evidence/task-<NN>-promise-archive-mvp-coding/summary.md` plus raw command logs/traces/screenshots named in its QA scenarios. A summary without the asserted command result is not evidence.
- Remote deployment, custom SMTP delivery, store signing, and App Store/Play submission are explicitly not acceptance criteria.

## Execution strategy
### Parallel execution waves
> Target 5-8 todos per wave. Fewer than 3 (except the final) means you under-split.
- **Wave 1 — Contracts and runnable shells (Todos 1-6):** root contract, Supabase local project, FastAPI, React/Vite, design system, and native shells. Todos 2-4 run in parallel; design/native follow the web scaffold.
- **Wave 2 — Security and cross-stack identity (Todos 7-12):** ten-table schema, non-exposed data boundary, Storage reservation, JWT/Data API adapter, OTP/session, and CI/contract baseline.
- **Wave 3 — First-promise vertical slice (Todos 13-19):** template seed/search, category/action APIs/UI, routine/opportunity atomic functions, routine API, four-step builder/manage surface, and first E2E.
- **Wave 4 — Keep-the-promise vertical slice (Todos 20-27):** execution state machine, evidence lifecycle, FastAPI mutations, Home snapshot, Home/active execution/evidence UI, and concurrency/recovery E2E.
- **Wave 5 — Observation and adjustment (Todos 28-33):** records/insights/review data and APIs, records/review UI, companion assets, and complete empty/error/privacy polish.
- **Wave 6 — Release-candidate hardening (Todos 34-38):** visual/accessibility, performance, full cross-user/time security E2E, Android/iOS gates, and dependency/secret/privacy/release documentation audit.
- A single integration owner edits aggregate files after each wave: root manifests, `backend/src/promise_archive/api/router.py`, `frontend/src/app/router.jsx`, `frontend/src/app/AppProviders.jsx`, and migration ordering. Feature workers do not race on them.
- No wave advances on self-report. The integration owner re-runs that wave's commands, opens the produced evidence, and confirms assertions before unblocking dependents.

### Dependency matrix
| Todo | Depends on | Blocks | Can parallelize with |
| --- | --- | --- | --- |
| 1 | — | 3, 4, 12, 38 | 2 |
| 2 | — | 7, 12 | 1, 3, 4 |
| 3 | 1 | 10, 12 | 2, 4 |
| 4 | 1 | 5, 6, 11, 12 | 2, 3 |
| 5 | 4 | 11, 15, 18, 24-26, 30-34 | 6 |
| 6 | 4 | 25, 26, 33, 37 | 5 |
| 7 | 2 | 8, 9, 13, 16, 20, 21, 28 | — |
| 8 | 7 | 9, 10, 12, 13, 16, 20 | — |
| 9 | 7, 8 | 21, 26 | 10, 11 |
| 10 | 3, 8 | 11, 12, 14, 17, 22, 23, 29 | 9 |
| 11 | 5, 10 | 12, 15, 18, 19, 24-26 | 9 |
| 12 | 1-4, 8, 10, 11 | 19, 27, 34, 36 | — |
| 13 | 7, 8 | 14, 16 | — |
| 14 | 10, 13 | 15 | 16, 17 |
| 15 | 5, 11, 14 | 18, 19 | 16, 17 |
| 16 | 7, 8, 13 | 17, 20, 28 | 14, 15 |
| 17 | 10, 16 | 18, 19, 23 | 14, 15 |
| 18 | 5, 11, 15, 17 | 19, 24, 31, 33 | — |
| 19 | 12, 18 | 34, 36 | — |
| 20 | 7, 8, 16 | 21-27, 28 | — |
| 21 | 9, 20 | 22, 26-30 | 23, 24 |
| 22 | 10, 20, 21 | 23-27, 29 | 23, 24 |
| 23 | 10, 17, 20 | 24, 25, 27, 34, 36 | 21, 22 |
| 24 | 5, 11, 18, 23 | 25, 27, 30-35 | 21, 22 |
| 25 | 6, 22, 23, 24 | 26, 27, 32, 33, 37 | — |
| 26 | 6, 9, 21, 22, 25 | 27, 29, 30, 33, 37 | — |
| 27 | 12, 20-26 | 34, 36, 37 | — |
| 28 | 7, 16, 20, 21 | 29-31, 36 | — |
| 29 | 10, 22, 28 | 30, 31, 36 | — |
| 30 | 5, 21, 24, 26, 29 | 32-36 | 31 |
| 31 | 18, 24, 29 | 33-36 | 30 |
| 32 | 24, 25, 30 | 33-35 | 31 |
| 33 | 6, 18, 24-26, 30-32 | 34-38 | — |
| 34 | 12, 19, 27, 30-33 | 35-38 | — |
| 35 | 24, 30, 32-34 | 38 | 36 |
| 36 | 12, 19, 27-31, 33, 34 | 37, 38 | 35 |
| 37 | 6, 25-27, 33, 36 | 38 | 35 |
| 38 | 33-37 | F1-F4 | — |

## Todos
> Implementation + Test = ONE todo. Never separate.
<!-- APPEND TASK BATCHES BELOW THIS LINE WITH edit/apply_patch - never rewrite the headers above. -->
- [x] 1. Bootstrap the repository contract and pinned root tooling
  What to do:
  - If `git rev-parse --is-inside-work-tree` is false, run `git init -b main`; do not add a remote. Preserve `docs/PROMISE_ARCHIVE_CONCEPT.md` and approved `.omo/drafts` files.
  - Create root `AGENTS.md` encoding the user's rules: project-owned variables, ordinary functions, and props use descriptive `snake_case`; classes/components use `PascalCase`; React custom hooks use the framework-required `useCamelCase` form so Rules of Hooks tooling remains sound; components are purpose/feature grouped; lint warnings are errors; never create unused files; move only genuinely superseded existing files to `review/retired/<YYYY-MM-DD>/`.
  - Create `.editorconfig`, `.gitignore`, `.node-version` (`22.23.1`), root `package.json`/`package-lock.json` with `private:true`, `packageManager:npm@10.9.8`, exact `supabase@2.75.0`, and scripts `db:start`, `db:stop`, `db:reset`, `db:lint`, `db:test`.
  - Create a factual `README.md` with prerequisites, topology, local commands, environment files, and explicit remote/store exclusions. Do not create a workspace framework, placeholder retirement directory, secret, or unconsumed sample.
  Parallelization: Wave 1 | Blocked by: — | Blocks: 3, 4, 12, 38
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:9-15`; `.omo/drafts/promise-archive-mvp-coding.md`; Supabase CLI 2.75.0 help verified during planning.
  Acceptance criteria:
  - `node --version` equals `v22.23.1`; root `npm ci` succeeds; `npm exec supabase -- --version` equals `2.75.0`.
  - `git rev-parse --is-inside-work-tree` is true, `git diff --check` is empty, and required root contract files exist.
  - `git check-ignore frontend/.env backend/.env .omo/evidence/probe.log` succeeds while `git check-ignore README.md AGENTS.md` fails.
  QA scenarios:
  - Happy: run `npm ci; npm exec supabase -- --version; git diff --check`; save `.omo/evidence/task-01-promise-archive-mvp-coding/happy.log`.
  - Failure: create a temporary ignored probe only under the task evidence directory, assert `git check-ignore` matches it, delete that exact probe, and save `failure.log`.
  Commit: Y | `chore(repo): establish project contracts and pinned tooling`

- [x] 2. Initialize the reproducible local Supabase project and pgTAP harness
  Execution note (2026-07-28): Static harness checks passed, but remote runtime pgTAP was explicitly skipped by the user. This checkbox is closed as a user waiver, not as a runtime verification pass.
  What to do:
  - Create `supabase/config.toml`, `supabase/seed.sql`, `supabase/tests/database/000_test_helpers.sql`, and `001_bootstrap.test.sql`; configure local API/Auth/Storage/Mailpit without linking a remote project.
  - In `[api]`, expose only `api`; never list `public` or `app_private`. Keep `extra_search_path` to `public,extensions` and fully qualify app SQL.
  - Helpers create pgTAP if absent, insert the two fixed test users into `auth.users` inside test transactions, set/clear JWT claims, and switch anon/authenticated without database.dev/community network packages. Seed is transactional and contains no private user fixture.
  Parallelization: Wave 1 | Blocked by: — | Blocks: 7, 12
  References: `https://supabase.com/docs/guides/local-development/cli-workflows`; `https://supabase.com/docs/guides/local-development/testing/overview`; `.omo/drafts/promise-archive-mvp-coding.md` security fixtures.
  Acceptance criteria:
  - `npm run db:start`, `npm run db:reset`, and `npm run db:test` succeed from empty local Docker state.
  - `supabase status -o env` reports local services; no remote ref/access token/database password is committed.
  - Bootstrap pgTAP proves `auth.uid()` is null as anon and equals each fixed user after helper authentication.
  QA scenarios:
  - Happy: run the three commands and save `happy.log` plus a key-redacted `status.redacted.json` under `.omo/evidence/task-02-promise-archive-mvp-coding/`.
  - Failure: run an anon authenticated-only probe assertion; pgTAP must prove denial in `failure.log`.
  Commit: Y | `chore(supabase): initialize local database test workflow`

- [x] 3. Scaffold the typed FastAPI service and backend quality harness
  What to do:
  - Create `backend/pyproject.toml`, `uv.lock`, `.python-version` (`3.12.1`), `.env.example`, and `src/promise_archive/{__init__.py,main.py,config.py}`.
  - Lock FastAPI `<1`, Pydantic v2/settings `<3`, HTTPX `<1`, PyJWT crypto `<3`, Uvicorn `<1`; dev groups Ruff `<1`, mypy `<2`, pytest `<9`, pytest-asyncio `<1`, respx `<1`, pytest-cov `<7`.
  - Establish consumed `api/`, `core/`, `integrations/`, `schemas/`, `services/` packages. Add lifespan-managed shared HTTPX and unauthenticated `GET /health` returning `{status:ok}`; deeper security is Todo 10.
  - Configure Ruff plus mypy with untyped defs/unused ignores/implicit optionals rejected. Add `tests/unit/test_config.py` and `tests/contract/test_health.py`; no ORM/repository abstraction or service-key setting.
  Parallelization: Wave 1 | Blocked by: 1 | Blocks: 10, 12
  References: `https://fastapi.tiangolo.com/tutorial/bigger-applications/`; `https://fastapi.tiangolo.com/advanced/events/`; `https://fastapi.tiangolo.com/tutorial/testing/`; `.omo/drafts/promise-archive-mvp-coding.md`.
  Acceptance criteria:
  - From `backend/`: `uv sync --locked --all-groups`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy src`, `uv run pytest -q` all pass.
  - OpenAPI has only health at this stage; lifespan closes cleanly; `rg -n service_role|SUPABASE_SECRET|sqlalchemy|asyncpg|psycopg backend` has no runtime match.
  QA scenarios:
  - Happy: `uv run pytest -q tests/contract/test_health.py`; save `happy.log` and `health.json` under `.omo/evidence/task-03-promise-archive-mvp-coding/`.
  - Failure: `uv run pytest -q tests/unit/test_config.py -k rejects_invalid_origin` proves fail-closed config; save `failure.log`.
  Commit: Y | `chore(api): scaffold FastAPI service and quality gates`

- [x] 4. Scaffold the JavaScript React/Vite application and frontend test harness
  What to do:
  - Create `frontend/` from the React JavaScript Vite template, then replace/remove generated demo assets and example CSS before commit; never keep an unimported scaffold file.
  - Set Node engine 22.23.1, `save-exact=true`, and install exact resolved versions in approved majors: React/DOM 19, Vite, React Router 7, TanStack Query 5, React Hook Form 7, Zod 4, Supabase JS 2, Phosphor React 2; dev ESLint 9, Vitest/jsdom, Testing Library/user-event, MSW, Playwright, axe, Knip, react-grab, react-scan, and the react-doctor CLI.
  - Create `src/main.jsx`, `src/app/{App.jsx,router.jsx,AppProviders.jsx}`, `src/lib/{query_client.js,runtime_config.js}`, `src/test/{setup.js,server.js}`, and ESLint/Vite/Vitest/Playwright configs. Runtime config accepts only the public Supabase URL, Supabase publishable key, and FastAPI base URL; fail closed on missing/malformed values and define no secret/service-role setting.
  - Define `lint`, `check:unused`, `check:react`, `test:unit`, `build`, `test:e2e`, `test:visual`, `test:a11y`, and later `test:lighthouse`. Gate react-grab/react-scan dynamic imports behind `import.meta.env.DEV`; keep doctor static-only. Use snake_case for project-owned variables/ordinary functions/props/non-component filenames, framework-standard `useCamelCase` for custom hooks, and `PascalCase.jsx` for components; preserve third-party names.
  - Render only a minimal route shell and add provider/config tests. Do not create future screens, Redux, Tailwind, a general UI kit, `.ts`, or `.tsx`.
  Parallelization: Wave 1 | Blocked by: 1 | Blocks: 5, 6, 11, 12
  References: `https://react.dev/learn/build-a-react-app-from-scratch`; `.omo/drafts/promise-archive-mvp.md:124-152`; root `AGENTS.md` from Todo 1.
  Acceptance criteria:
  - From `frontend/`: `npm ci`, `npm run lint`, `npm run check:unused`, `npm run check:react`, `npm run test:unit`, and `npm run build` pass with zero warnings.
  - Development exposes the approved React inspection tools; production output contains no overlay/runtime import.
  - `rg --files frontend/src` contains no Vite logo/counter/demo, `.ts`, or `.tsx`; production output contains only the three documented public runtime values, no secret/remote production fixture, and no unapproved package.
  QA scenarios:
  - Happy: run the full command set; save `.omo/evidence/task-04-promise-archive-mvp-coding/happy.log` and `dist-manifest.txt`.
  - Failure: `npm run test:unit -- runtime_config` proves missing URL/key renders a safe configuration error without printing a key; save `failure.log`.
  Commit: Y | `chore(app): scaffold React Vite JavaScript client`

- [x] 5. Codify Warm Evidence Archive design, fonts, tokens, and consumed primitives
  What to do:
  - Fill `DESIGN.md` with the approved concept, type, palette, spacing/radii, borders, icons, state semantics, touch/safe-area/200%-text/reduced-motion rules, companion brief, anti-patterns, and first-viewport density.
  - Source only MaruBuri Regular/SemiBold from Naver and Pretendard Variable from its official package; convert MaruBuri to WOFF2 if required. Keep those three used files, licenses, and `frontend/src/assets/fonts/ASSET_SOURCES.md` with URL/date/SHA-256.
  - Create `frontend/src/styles/{fonts.css,tokens.css,global.css}` with exact approved tokens, swap loading, tabular counts, `100dvh`, and safe-area variables. Keep globals to font/token/reset/layout foundations; components use colocated snake_case CSS Modules. Product colors outside `tokens.css` are forbidden.
  - Create and consume only `components/primitives/{Button,TextField,Surface,StatusLabel}.jsx` in the login shell/tests. Add `scripts/check_design_tokens.mjs` and `check:design` for contrast, raw colors, target sizes, fonts, and licenses.
  - Do not create speculative dialog/chart/sheet/gallery components.
  Parallelization: Wave 1 | Blocked by: 4 | Blocks: 11, 15, 18, 24-26, 30-34
  References: `.omo/drafts/promise-archive-mvp.md:153-186`; `docs/PROMISE_ARCHIVE_CONCEPT.md:325-411`; `https://hangeul.naver.com/maruproject_11`; `https://github.com/orioncactus/pretendard`.
  Acceptance criteria:
  - `npm run check:design`, lint, targeted unit tests, and build pass.
  - Contrast is at least 4.5:1 for text and 3:1 for controls/focus; CTA is 52 px and all targets at least 48x48 px.
  - Raw-hex/gradient/backdrop checks find no prohibited style outside `tokens.css`.
  QA scenarios:
  - Happy: Playwright at 390 px/200% zoom; save `.omo/evidence/task-05-promise-archive-mvp-coding/happy-390-200.png` and `happy.log`.
  - Failure: targeted test detects a test-only undeclared color; save `failure.log`.
  Commit: Y | `feat(design): establish Warm Evidence Archive system`

- [x] 6. Add Capacitor 8 Android/iOS shells without speculative plugins
  What to do:
  - Add exact Capacitor 8 core/CLI/Android/iOS plus `@capacitor/app`; create `frontend/capacitor.config.js` with MVP app ID `com.promisearchive.app`, Korean name `약속 기록실`, `webDir:dist`, and default platform schemes. Document that a store release may require a user-owned bundle ID migration rather than changing it silently.
  - Generate and commit `frontend/android/` and `frontend/ios/` once, including Gradle wrapper and SwiftPM resolution. Add consumed `src/lib/native_app.js` for platform, app-state, and Android-back listeners.
  - Configure viewport-fit/safe area, light-only Android/iOS appearance (including status/navigation surfaces through native theme/plist, without another plugin), and web/native tests. Do not add Camera, Haptics, Preferences, push, auth deep links, or signing yet.
  Parallelization: Wave 1 | Blocked by: 4 | Blocks: 25, 26, 33, 37
  References: `https://capacitorjs.com/docs/main/getting-started/installation`; `https://capacitorjs.com/docs/getting-started/environment-setup`; `.omo/drafts/promise-archive-mvp.md:120-151`.
  Acceptance criteria:
  - `npm run build`, `npx cap sync android`, `npx cap sync ios`, and `npx cap doctor` pass where host tooling applies; Windows syncs but does not build iOS.
  - `npx cap ls` has only approved plugins; native manifests have no camera/notification/background/tracking permission.
  - Tests prove listeners register once, clean up, and use a web fallback.
  QA scenarios:
  - Happy: save cap list and sync output in `.omo/evidence/task-06-promise-archive-mvp-coding/happy.log`.
  - Failure: unsupported-platform test asserts fallback; save `failure.log`.
  Commit: Y | `chore(native): add Capacitor Android and iOS shells`

- [x] 7. Create the ten-table app_private schema, constraints, snapshots, and indexes
  Verification note: implementation and static review passed; `db:reset`, `db:lint`, and runtime pgTAP remain explicitly unverified because the user skipped DB runtime testing.
  What to do:
  - Implement `supabase/migrations/20260723000100_app_schema.sql` with `app_private`/`api`, UUID generation, text+CHECK states, server `timestamptz`, and a private updated-at trigger.
  - Define the ten approved tables. Templates use identity bigint; user rows use UUID. Enforce category template/custom XOR and `active|resting|archived` state; typed action-template defaults for minimum/normal/unit/modality/frequency and primary opportunity type/label; exactly one routine action source; routine action/modality/unit/timezone/trial and `frequency_per_week` 1-7 snapshots; one primary and one alternative opportunity with `time_window|after_action|context|free` shape checks; execution outcome separate from context; dedicated command ID/hash/result receipt columns on the created/command-owned category, personal-action, routine, execution, evidence, and review rows; one open execution per user; at most one typed evidence row per execution plus optional note and `captured|pending_upload|linked` status; review before/after JSON objects. Do not add an eleventh generic command table.
  - Store minimum/normal action text for every routine. Timer targets use positive integer seconds; number targets use finite numerics with one shared unit and minimum <= normal; photo/one-line/simple-confirm routines store no fabricated numeric target.
  - Enforce trimmed nonblank and database/Pydantic length parity: category name 40, category reason 240, action name 80, routine direction/minimum/normal text 160, opportunity label 120, and evidence note 500 Unicode characters. Optional text is null or valid—never whitespace-only.
  - Add `(user_id,id)` parent uniqueness and composite FKs down every user-owned chain. Never cascade catalog/routine/execution history; only auth-user account purge may cascade.
  - Index every FK/RLS owner field and approved query, including partial open/completed execution indexes. Do not add pg_trgm, partitioning, counters, or materialized views.
  - Add `supabase/tests/database/002_schema_constraints.test.sql` for structure and invalid row shapes.
  Parallelization: Wave 2 | Blocked by: 2 | Blocks: 8, 9, 13, 16, 20, 21, 28
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:510-558`; `.omo/drafts/promise-archive-mvp-coding.md`; `https://www.postgresql.org/docs/current/ddl-constraints.html`.
  Acceptance criteria:
  - Clean `db:reset`, `db:lint`, and targeted pgTAP pass.
  - Catalog edits do not change snapshots; archive does not delete history.
  - SQL rejects invalid modality columns, timestamp order, trial order, cross-owner FK, duplicate opportunity role, second open execution, and bad state/outcome.
  QA scenarios:
  - Happy: insert/query one complete owner chain; save `.omo/evidence/task-07-promise-archive-mvp-coding/happy.log`.
  - Failure: run all `throws_ok` invalid fixtures; save `failure.log`.
  Commit: Y | `feat(db): define Promise Archive domain schema`

- [x] 8. Lock api/app_private with grants, RLS, invoker views, and profile bootstrap
  Verification note: implementation and static security review passed; DB reset/lint/pgTAP and direct PostgREST profile-header rejection remain unverified under the user's DB runtime-test waiver.
  What to do:
  - Implement `20260723000200_api_security.sql`: revoke default table/sequence/function privileges from `public,anon,authenticated`; grant only explicit rights needed by invoker objects; grant anon no domain access.
  - Enable RLS on all app tables. Active templates are authenticated-read-only. User tables require non-null `auth.uid()` owner equality for SELECT/INSERT/UPDATE; provide no normal DELETE. Use both `USING`/`WITH CHECK` and column grants for immutable/security fields.
  - Declare every API view `with (security_invoker=true)`. Add fully-qualified, empty-search-path `api.ensure_profile(p_timezone)` and `api.update_profile_timezone(p_timezone)` as `SECURITY INVOKER`; validate against `pg_timezone_names`, revoke PUBLIC/anon execute, and grant authenticated only.
  - Keep `app_private`/`public` out of the exposed schema list and add `003_rls_grants.test.sql` for anon/A/B, owner mutation, hard-delete denial, invoker mode, ACL, and exposed-schema assertions.
  Parallelization: Wave 2 | Blocked by: 7 | Blocks: 9, 10, 12, 13, 16, 20
  References: `https://supabase.com/docs/guides/api/securing-your-api`; `https://supabase.com/docs/guides/database/postgres/row-level-security`; `https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically`; `.omo/drafts/promise-archive-mvp.md:38-60`.
  Acceptance criteria:
  - Clean DB reset/lint/targeted pgTAP pass.
  - Direct `Accept-Profile: app_private` and `Content-Profile: app_private` fail; `api` exposes only explicit user-scoped views/functions.
  - User B rows never appear to A; user-id/security-field mutation and history delete fail.
  QA scenarios:
  - Happy: A calls `ensure_profile` twice and gets one row; save sanitized HTTP transcript in `.omo/evidence/task-08-promise-archive-mvp-coding/happy.log`.
  - Failure: anon, B cross-ID, direct schema, and owner mutation tests save `failure.log` with tokens redacted.
  Commit: Y | `feat(db): enforce invoker API boundary and RLS`

- [x] 9. Protect private photo Storage with pre-reserved evidence paths
  Verification note: storage policy and pgTAP static review passed; live upload/download checksum and client `upsert:false` remain unverified under the user's DB/runtime-test waiver.
  What to do:
  - Implement `20260723000600_storage_policies.sql` for private bucket `promise-evidence`, exact 6 MiB (6,291,456-byte) limit, and `image/jpeg` output only.
  - Require `{auth.uid()}/{execution_id}/{object_uuid}.jpg`, random UUID names, and `upsert:false`.
  - Storage INSERT/SELECT policies require authenticated owner, bucket/path match, and an owner-scoped `execution_evidence` reservation with identical path and `pending_upload|linked` state. Grant no normal object UPDATE/DELETE.
  - Add `006_storage_rls.test.sql` for own/missing/cross-owner reservation, wrong path/type/size, overwrite, read, and delete.
  Parallelization: Wave 2 | Blocked by: 7, 8 | Blocks: 21, 26
  References: `https://supabase.com/docs/guides/storage/security/access-control`; `https://supabase.com/docs/guides/storage/buckets/fundamentals`; `.omo/drafts/promise-archive-mvp.md:84-89`.
  Acceptance criteria:
  - Bucket privacy/limit/MIME are exact and targeted pgTAP passes.
  - Own reserved upload/read works; missing/cross-owner/wrong-path/upsert/update/delete fails.
  - Policy verifies the evidence reservation owner, not only a string prefix.
  QA scenarios:
  - Happy: reserved tiny JPEG upload/download checksum goes to `.omo/evidence/task-09-promise-archive-mvp-coding/happy.log`.
  - Failure: B access plus owner upsert/delete produce asserted denial in `failure.log`.
  Commit: Y | `feat(storage): protect private evidence uploads`

- [x] 10. Implement JWT verification, per-request Data API forwarding, CORS, and errors
  What to do:
  - Add backend `core/{security.py,errors.py,request_context.py}`, `integrations/{supabase_jwt_verifier.py,supabase_data_api.py}`, and `api/dependencies.py`. Shared HTTPX clients hold base URL/timeouts/publishable key only; attach `apikey`, user Authorization, and read `Accept-Profile:api` or write/RPC `Content-Profile:api` per request without mutating global headers.
  - ES256/RS256: allowlist algorithms; validate `kid,iss,aud,exp,sub,role`; JWKS TTL at most 600s and one refresh on unknown kid. Local HS256 only when `SUPABASE_ALLOW_LEGACY_HS256=true`: verify via `/auth/v1/user`, never a shared secret. Production default rejects HS256.
  - Allow only `http://localhost:5173`, `http://localhost`, `capacitor://localhost` CORS. Implement `{error:{code,message,details,retryable,request_id}}` with approved status taxonomy and redact auth/email/key/signed-URL data.
  - Define one allowlisted SQL/PostgREST error catalog using stable function error identifiers and named constraints. Map only known identifiers to 404/409/422; treat unknown upstream shapes as redacted 502, never expose raw SQL messages, schema/table names, or PostgREST diagnostics.
  - Add unit/contract/integration tests, including parallel A/B calls proving no global-header token leak.
  Parallelization: Wave 2 | Blocked by: 3, 8 | Blocks: 11, 12, 14, 17, 22, 23, 29
  References: `https://supabase.com/docs/guides/auth/jwts`; `https://fastapi.tiangolo.com/tutorial/cors/`; `.omo/drafts/promise-archive-mvp.md:38-60`, `:94-123`.
  Acceptance criteria:
  - Full backend gates pass for valid asymmetric/local legacy and expired/wrong-audience/issuer/role/kid/alg, JWKS rotation, timeout, and redaction cases.
  - A/B concurrency proves each PostgREST request saw only its own bearer token.
  - `rg -n service_role|JWT_SECRET|SUPABASE_SECRET backend` finds no runtime/config match.
  QA scenarios:
  - Happy: targeted verifier/header tests save `.omo/evidence/task-10-promise-archive-mvp-coding/happy.log`.
  - Failure: expired, missing-kid, disabled-HS256, and 504 responses save sanitized `failure.log`.
  Commit: Y | `feat(api): secure Supabase identity and data forwarding`

- [x] 11. Build email OTP, session refresh, profile bootstrap, and logout cleanup
  What to do:
  - Add `features/auth/` email entry, six-digit verification, 60-second resend, expired/invalid/429/network states, and accessible announcements. Use `signInWithOtp({email,options:{shouldCreateUser:true}})` and `verifyOtp({email,token,type:email})`; document `{{ .Token }}` template without remote mutation.
  - Add `lib/supabase_client.js`, auth provider, guarded routes, and `GET|PATCH /api/v1/profile`. Bootstrap timezone from the device's valid IANA name with explicit `Asia/Seoul` fallback; the profile menu can later apply the current device timezone. Existing routines retain their stored timezone while new routines default from the profile. Supabase JS owns refresh tokens; FastAPI gets only access tokens.
  - On 401 refresh/retry once. Logout unsubscribes and clears Query cache/signed URLs/the four approved recovery keys; if a builder draft, unsent command, or unuploaded photo exists, require in-app confirmation before local discard. A server-created active execution or pending reservation remains recoverable after the same account signs in again.
  - Local E2E reads Mailpit. Production SMTP/sender/rate limits are documented prerequisites. Add component/MSW tests; no password, Magic Link, social auth, tutorial, or permission prompt.
  Parallelization: Wave 2 | Blocked by: 5, 10 | Blocks: 12, 15, 18, 19, 24-26
  References: `https://supabase.com/docs/guides/auth/auth-email-passwordless`; `https://supabase.com/docs/reference/javascript/auth-signinwithotp`; `https://supabase.com/docs/guides/auth/auth-smtp`; `.omo/drafts/promise-archive-mvp-coding.md`.
  Acceptance criteria:
  - Auth/profile tests cover send/verify/invalid/expired/429/countdown/one refresh/second 401, valid/invalid/device-fallback timezone, existing-routine timezone stability, and logout cleanup.
  - OTP paste, labels, focus, and errors work without color-only signaling.
  - Bundles/logs contain no token, OTP, service key, or non-test email fixture.
  QA scenarios:
  - Happy: Mailpit OTP reaches authenticated shell/profile; save `.omo/evidence/task-11-promise-archive-mvp-coding/happy.zip` and `happy.png`.
  - Failure: expired code, 429, and double-401 recovery produce `failure.zip` with redacted logs.
  Commit: Y | `feat(auth): add email OTP and safe session lifecycle`

- [x] 12. Establish OpenAPI contract export and parallel PR quality jobs
  What to do:
  - Add deterministic OpenAPI export and committed `contracts/openapi.json`; CI regenerates and fails on drift. Add frontend MSW base handlers for current health/profile/error contracts only.
  - Create `.github/workflows/quality.yml` with `permissions:contents:read` and parallel backend/frontend/database/contract jobs using fixed action releases, Node 22.23.1, Python 3.12.1, lock-only installs, and local Supabase. No production secret.
  - Add root `verify` orchestration that never silently skips missing Docker/Chrome. Add tracked-source and built-dist secret scans that explicitly distinguish approved local/public Supabase publishable configuration from service-role/secret/private credentials, and reject loose dependency specs after lock generation.
  - Do not add native, Lighthouse, deployment, remote migration, signing, or full product E2E jobs yet.
  Parallelization: Wave 2 | Blocked by: 1-4, 8, 10, 11 | Blocks: 19, 27, 34, 36
  References: `.omo/drafts/promise-archive-mvp.md:188-223`; `https://docs.github.com/actions/security-guides/security-hardening-for-github-actions`; OpenAPI from Todo 10.
  Acceptance criteria:
  - Local equivalents of all jobs pass; OpenAPI regeneration produces zero diff.
  - Workflow has no write permission, remote credential, deploy, `latest`, secret/service-role name, or skipped failure.
  - Temporary contract drift and fake-key evidence fixture make their detectors non-zero without changing tracked files.
  QA scenarios:
  - Happy: root `npm run verify` logs and OpenAPI checksum go to `.omo/evidence/task-12-promise-archive-mvp-coding/happy/`.
  - Failure: detector results for temporary drift/fake key go to `failure.log`, then only those exact fixtures are deleted.
  Commit: Y | `ci(quality): add reproducible cross-stack gates`

- [x] 13. Seed the fixed catalog and implement owner-safe category/action SQL search
  Verification note: seed, SQL/RPC surface, static pgTAP coverage, and FastAPI contract tests passed; local database reset and pgTAP execution remain explicitly waived.
  What to do:
  - Put the five concept categories and 23 named actions from `PROMISE_ARCHIVE_CONCEPT.md:116-154` in transactional `supabase/seed.sql`, using stable slugs and sort order. Seed defaults are fixed, not inferred at runtime: health (`걷기` 2분/10분 timer 3, `스트레칭` 1분/5분 timer 3, `근력 운동` 3회/10회 number 2, `물 마시기` 30ml/250ml number 7, `수면 준비` 화면끄기/씻고조명낮추기 simple_confirm 7); learning (`독서` 1쪽/5쪽 number 3, `외국어 학습` 1분/10분 timer 3, `문제 풀이` 1문제/3문제 number 3, `강의 듣기` 2분/15분 timer 2, `복습` 1분/10분 timer 3); life (`책상 정리` 물건1개/물건5개 number 5, `설거지` 컵1개/남은설거지 simple_confirm 7, `환기` 1분/10분 timer 7, `지출 기록` 1건기록/그날전체기록 simple_confirm 7, `다음 날 준비` 물건1개/가방과옷 simple_confirm 5); recovery (`명상` 1분/3분 timer 3, `감정 기록` 단어1개/문장1개 one_line 3, `감사 기록` 1가지/3가지 one_line 3, `호흡` 3회/10회 number 3, `화면에서 떨어지기` 1분/10분 timer 5); relationship (`가족에게 안부 묻기` 메시지1개/짧은통화 simple_confirm 2, `친구에게 연락하기` 안부1개/대화 simple_confirm 1, `감사 표현하기` 감사한마디/이유한문장 one_line 2).
  - Interpret each trailing integer above as `default_frequency_per_week` and validate 1-7; retain unit and modality defaults as separate typed columns, never an encoded display string.
  - Seed editable primary-opportunity defaults exactly: `after_action` — 걷기 “저녁 식사를 마친 후”, 스트레칭 “잠자리에 들기 전”, 근력 운동 “운동복으로 갈아입은 후”, 물 마시기 “아침에 일어난 후”, 수면 준비 “잠자리에 들기 30분 전”, 독서 “저녁 양치를 마친 후”, 문제 풀이 “저녁 식사를 마친 후”, 복습 “수업이나 업무를 마친 후”, 책상 정리 “하루 일을 마친 후”, 설거지 “식사를 마친 후”, 환기 “아침에 일어난 후”, 지출 기록 “결제를 마친 후”, 다음 날 준비 “잠자리에 들기 전”, 명상 “자리에 앉은 후”, 감사 기록 “잠자리에 들기 전”, 가족에게 안부 묻기 “저녁 식사를 마친 후”, 감사 표현하기 “도움을 받은 후”; `context` — 외국어 학습 “이동 중 10분 여유가 생겼을 때”, 강의 듣기 “이어폰을 사용할 수 있는 이동 시간”, 감정 기록 “감정이 복잡하다고 느낄 때”, 호흡 “긴장이 올라온다고 느낄 때”, 화면에서 떨어지기 “화면을 오래 보고 있다고 느낄 때”, 친구에게 연락하기 “친구가 떠올랐을 때”. Seed no default alternative; the builder offers it explicitly.
  - Implement the catalog/personal-action portion of `20260723000300_catalog_routine_api.sql`: authenticated template views, idempotent owner category create, update/activate/rest/archive/restore, normalized exact/contains search over templates+own personal actions, and idempotent immediate private personal-action creation. Creation stores its command receipt on the created row; exact replay returns it and changed payload conflicts. Rest/archive hides contained routines from start surfaces without rewriting their statuses/history, rejects an open contained execution, and activation/restore reveals only routines not independently resting/archived. Exact normalized action duplicates in one goal category return the existing/similar item; never create candidate/public promotion fields or UI.
  - Define one immutable SQL normalizer for search/uniqueness: UTF-8 NFKC, trim, collapse internal whitespace to one space, then lower-case. Store/index the normalized value, bind the contains query as data, and accept its small-MVP sequential scan after owner/category filtering; do not add trigram/full-text infrastructure.
  - Add `004_catalog_actions.test.sql` for seed idempotency/order, creation exact/changed replay, custom category XOR, independent category active/rest/archive transitions, contained-routine visibility, open-execution conflict, search/no-result, duplicate normalization, private visibility, archive preservation, and injection-like query input.
  Parallelization: Wave 3 | Blocked by: 7, 8 | Blocks: 14, 16
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:112-186`; `.omo/drafts/promise-archive-mvp-coding.md` split-catalog decision.
  Acceptance criteria:
  - Two consecutive `db:reset` runs yield exactly 5 active templates and 23 active action templates with stable slugs and no duplicate.
  - For a template-linked goal category, user A search merges only that template category's active actions with A's personal actions in that goal category; a custom category searches only its own personal actions and offers private creation. B never sees A text, and later exact search finds the new private action.
  - Search parameters remain data, never dynamic SQL; targeted pgTAP passes.
  QA scenarios:
  - Happy: search `독서`, create/search a private action, and save TAP/API rows to `.omo/evidence/task-13-promise-archive-mvp-coding/happy.log`.
  - Failure: B visibility, duplicate whitespace, and injection-shaped text are rejected/safely treated; save `failure.log`.
  Commit: Y | `feat(catalog): seed recommendations and private action search`

- [x] 14. Expose category and action contracts through FastAPI
  Verification note: FastAPI contract, error boundary, lint, format, mypy, and OpenAPI checks passed; local Supabase integration remains covered by the database runtime-test waiver.
  What to do:
  - Add `schemas/{category.py,action.py}`, `services/catalog_service.py`, and routes for `GET /api/v1/category-templates`, `GET|POST /api/v1/goal-categories`, `PATCH /goal-categories/{id}` for active/resting state, explicit archive/restore actions, `GET /actions?goal_category_id=&q=`, and `POST /personal-actions`. Require/echo `Idempotency-Key` on both creation routes.
  - Validate trimmed Korean text, length, category ownership, allowed state transitions, and source fields with Pydantic. Return 404 rather than revealing a foreign private ID; map duplicates/state conflicts to stable 409 codes.
  - Call only `api` schema views/functions with forwarded user JWT. Update router/OpenAPI via the integration owner and add contract/integration tests with respx plus local Supabase.
  Parallelization: Wave 3 | Blocked by: 10, 13 | Blocks: 15
  References: Todo 10 error/auth contract; Todo 13 SQL functions; `docs/PROMISE_ARCHIVE_CONCEPT.md:112-186`.
  Acceptance criteria:
  - Backend quality gates pass and OpenAPI regeneration has zero drift.
  - A can create/replay/search/rest/archive/restore own rows; changed creation replay returns 409, B gets 404, and empty/too-long/invalid-state inputs return 422/409 envelope exactly.
  - Logs never contain private action content at info/error level.
  QA scenarios:
  - Happy: local integration traverses template category -> private action -> search; save `.omo/evidence/task-14-promise-archive-mvp-coding/happy.log`.
  - Failure: foreign ID, bad state, blank text, duplicate, and upstream timeout responses save `failure.log`.
  Commit: Y | `feat(api): expose category and action contracts`

- [x] 15. Build category selection, action search, and private-action frontend flow
  Verification note: user explicitly waived visual QA on 2026-07-29. Lint, unused-dependency, unit, and production-build gates passed; no real-browser screenshot verdict is claimed.
  What to do:
  - Create reusable `features/catalog/` step components/hooks for five templates, custom category, category-selection reason, debounced action search, similar result, no-result private creation, loading/error/retry, and “나만 볼 수 있어요” privacy copy. Todo 18 embeds this as the first builder step; do not create a second competing form/submission path.
  - Keep API state in TanStack Query and form state in React Hook Form/Zod; do not mirror server state in effects. Preserve entered text across retry/back and never show another user's content.
  - Use only approved primitives/tokens/Phosphor icons. At most one primary CTA per screen; no horizontal infinite chip strip or tutorial carousel.
  - Add component/MSW tests for template/custom, search, no-result, duplicate suggestion, private create, network failure, and 200% text.
  Parallelization: Wave 3 | Blocked by: 5, 11, 14 | Blocks: 18, 19
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:112-186`; `DESIGN.md` from Todo 5; Todo 14 OpenAPI.
  Acceptance criteria:
  - Frontend lint/unused/unit/build gates pass; every new component is consumed under `features/catalog`.
  - A keyboard-only user can finish both template and custom paths; no-result exposes private creation; retry retains values.
  - Screenshot states at 360/390/430 show no clipping or nested-scroll trap.
  QA scenarios:
  - Happy: RTL/MSW completes template and private action paths; save `.omo/evidence/task-15-promise-archive-mvp-coding/happy.log` and screenshots.
  - Failure: 500/slow/no-result/duplicate/200%-zoom cases save `failure.log` and `failure.png`.
  Commit: Y | `feat(app): add category and private action selection`

- [x] 16. Implement atomic routine/opportunity create, edit, archive, and restore SQL
  What to do:
  - Complete routine portion of `20260723000300_catalog_routine_api.sql` with invoker functions `create_routine`, `update_routine`, `archive_routine`, `restore_routine` plus user-scoped detail/list views.
  - One idempotent create transaction stores its command receipt on the routine row, verifies a template action belongs to the goal category's template or a personal action belongs to that exact owner/category, copies it into snapshots, validates/copies `frequency_per_week` 1-7, inserts exactly one primary and optional one alternative, and sets `trial_started_at=clock_timestamp()` plus `review_due_at=trial_started_at+interval '336 hours'`.
  - `time_window` requires weekday integers 1-7, local start/end, IANA routine timezone, and end after start; `after_action|context` require label and no fabricated schedule; `free` has no schedule. Numeric min/normal with the same unit enforces minimum <= normal.
  - Before a review is due, a direct change to minimum/normal/modality/frequency/primary/alternative restarts the absolute 336-hour trial; direction/reason-only edits do not. Once due, reject behavioral PATCH with `review_required` so Todo 28 records an immutable before/after review instead of bypassing it.
  - Routine rest/archive hides that routine from start views but retains its prior snapshots/history; reject either transition while the user has an open execution for it. Activate/restore reinstates the appropriate prior state, while a resting/archived parent category still keeps it hidden.
  - Add `005_routines.test.sql` for atomic rollback, exact/changed creation replay, snapshots, opportunities, frequency, direct-edit trial reset/non-reset, due-edit rejection, timezone, trial boundary, rest/archive/restore, parent-category visibility, owner isolation, and catalog-edit independence.
  Parallelization: Wave 3 | Blocked by: 7, 8, 13 | Blocks: 17, 20, 28
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:188-289`, `:487-532`; Todo 7 schema; approved trial/opportunity decisions.
  Acceptance criteria:
  - Targeted pgTAP and DB lint pass; partial input leaves no routine/opportunity row.
  - Routine reads never depend on current template wording; exact due instant is 14x24 hours after start and does not change when profile timezone changes.
  - Bad weekday/timezone/amount/source/owner/open-execution archive returns asserted SQL error mapped later to 409/422.
  QA scenarios:
  - Happy: create, edit through review-safe snapshots, archive, restore; save `.omo/evidence/task-16-promise-archive-mvp-coding/happy.log`.
  - Failure: invalid schedule and forced mid-transaction exception prove rollback in `failure.log`.
  Commit: Y | `feat(db): add atomic routine lifecycle`

- [ ] 17. Expose routine lifecycle contracts through FastAPI
  What to do:
  - Add `backend/src/promise_archive/schemas/routine.py`, `services/routine_service.py`, and `api/v1/routes/routines.py` for `GET|POST /api/v1/routines`, `GET|PATCH /api/v1/routines/{routine_id}`, and explicit archive/restore actions. Require/echo `Idempotency-Key` on routine creation and document exact replay/conflict.
  - Model opportunities as a discriminated union by `type`; validate IANA timezone names, weekday/time shapes, label requirements, snapshot source, modality, `frequency_per_week` 1-7, numeric unit, and `minimum_amount <= normal_amount` when comparable. Never accept `user_id`, trial timestamps, counters, or immutable snapshot fields from clients.
  - Map owner-safe missing IDs to 404, validation to 422, and open-execution, due-review edit, archive, or state conflicts to stable 409 codes. Call only Todo 16 `api` functions with the request bearer token.
  - Add unit, OpenAPI contract, respx, and local-Supabase integration tests; keep generated contract deterministic.
  Parallelization: Wave 3 | Blocked by: 10, 16 | Blocks: 18, 19, 23
  References: Todo 10 auth/error boundary; Todo 16 SQL functions; `docs/PROMISE_ARCHIVE_CONCEPT.md:188-289`, `:487-532`.
  Acceptance criteria:
  - Backend lint, type, test, and OpenAPI-drift gates pass.
  - Create/exact-replay/read/edit/rest/archive/restore round-trips preserve one routine, server snapshots, and absolute 14-day due time; changed creation replay returns 409 and foreign IDs return indistinguishable 404 responses.
  - Invalid opportunity shapes, timezone, numeric bounds, source, and archive-with-open-execution return the documented envelope/status.
  QA scenarios:
  - Happy: local API creates a time-window routine with an alternative, edits it, archives it, and restores it; save `.omo/evidence/task-17-promise-archive-mvp-coding/happy.log`.
  - Failure: run foreign-ID, invalid-timezone, malformed-union, bad-amount, and open-execution conflict cases; save `failure.log` with tokens redacted.
  Commit: Y | `feat(api): expose routine lifecycle contracts`

- [x] 18. Build the four-step routine builder and routine management UI
  What to do:
  - Create consumed modules under `frontend/src/features/routines/{pages,components,hooks,schemas}/`: step 1 composes Todo 15 category/reason/action controls and adds the routine direction, step 2 minimum/normal promise, step 3 primary/alternative opportunity plus frequency and 14-day explanation, and step 4 record method/summary.
  - Use React Hook Form with Zod per step, one final API mutation, back navigation without data loss, semantic progress text, and one primary CTA. Render schedule controls only for `time_window`; render labels for `after_action|context`; render no fabricated schedule for `free`.
  - Persist a versioned, non-sensitive `routine_builder_draft_v1` in Capacitor Preferences/web fallback; reject unknown versions, restore after app restart, and clear on successful creation or logout. Confirm before route-leave discard.
  - Build the Promises tab as independent category groups with category activate/rest/archive and routine list/detail/edit/activate/rest/archive/restore plus recent-record links. New routines default to the profile IANA timezone but save their own editable snapshot. Resting/archived items remain viewable but cannot start; transition conflicts explain how to finish or abandon the active execution first, and a due behavioral edit redirects to the review flow without discarding form values.
  - Add RTL/MSW tests and 360/390/430 px screenshots for every step, restore, edit, validation, and archive states.
  Parallelization: Wave 3 | Blocked by: 5, 11, 15, 17 | Blocks: 19, 24, 31, 33
  References: Todo 5 `DESIGN.md`; Todo 17 OpenAPI; `docs/PROMISE_ARCHIVE_CONCEPT.md:188-289`, `:487-509`.
  Acceptance criteria:
  - Frontend lint, unused-code, unit, and build gates pass; all purpose-grouped components are imported by a route or test and no speculative file remains.
  - Both template and private-action paths create exactly one routine with exact frequency/primary/alternative values and server-derived trial dates; category rest/archive affects only its own group and preserves records.
  - Reload restores a compatible draft; success/logout clears it; route leave and archive conflicts are recoverable and accessible.
  QA scenarios:
  - Happy: Playwright completes all four steps, reloads at step 3, resumes, creates, edits, archives, and restores; save `.omo/evidence/task-18-promise-archive-mvp-coding/happy.zip` and step screenshots.
  - Failure: invalid minimum/normal, incomplete schedule, unknown draft version, network retry, and archive conflict save `failure.zip` and `failure.png`.
  Commit: Y | `feat(app): add routine builder and management`

- [ ] 19. Lock the onboarding-to-first-routine vertical slice with real E2E
  What to do:
  - Add Playwright fixtures that boot the real local Supabase, Mailpit, FastAPI, and Vite stack, create isolated A/B test users, read the six-digit OTP from Mailpit, and clean only owned fixtures through supported local test helpers.
  - Implement `frontend/e2e/onboarding_first_routine.spec.js`: email OTP -> profile -> template category/recommendation path -> four-step builder -> Home, plus a separate custom-category/private-action path.
  - Cover builder reload recovery, pre-commit API failure and post-commit lost-response replay without field loss/duplicate routine, logout cleanup, and A/B isolation. Tag the smallest deterministic paths `@p0` and add them to the quality workflow without hidden retries or production credentials.
  - Capture browser trace, screenshot, sanitized API log, and DB assertions; redact OTP/access tokens and never snapshot real email addresses.
  Parallelization: Wave 3 | Blocked by: 12, 18 | Blocks: 34, 36
  References: Todo 11 Mailpit auth; Todo 12 CI harness; Todo 18 routine builder; `docs/PROMISE_ARCHIVE_CONCEPT.md:112-289`.
  Acceptance criteria:
  - `npm run test:e2e -- --grep @p0` passes twice from clean DB state with zero retries and deterministic seeded catalog counts.
  - The resulting owner chain is profile -> category -> action snapshot -> routine -> primary/optional alternative; B cannot list or open A data.
  - Reload and transient 500 cases preserve the draft, while logout removes it after explicit discard confirmation.
  QA scenarios:
  - Happy: run both real OTP paths and save `.omo/evidence/task-19-promise-archive-mvp-coding/happy/trace.zip`, screenshots, and sanitized assertions.
  - Failure: inject one recoverable API 500 and one B cross-owner route attempt; save `failure/trace.zip` and `failure.log`.
  Commit: Y | `test(e2e): cover first routine onboarding slice`

- [ ] 20. Implement the atomic execution state machine and command idempotency in SQL
  What to do:
  - Create `supabase/migrations/20260723000400_execution_evidence_api.sql` with invoker functions `start_execution`, `complete_minimum`, `finish_execution`, and `abandon_execution` plus owner-scoped active/detail reads.
  - Enforce one globally open execution per user and transitions `started -> minimum_completed -> finished_small|finished_continued`; allow `abandoned` only before minimum. Use server timestamps; retain optional device timestamp/offset as informational data only.
  - Require a UUID `client_command_id` for every execution-state mutation. Use command-type-specific receipt columns/partial unique indexes on `promise_executions` to enforce `(user_id,command_type,client_command_id)`, store a canonical payload hash/result, replay the original result for an exact retry, and raise a stable conflict when the same key carries changed input. Serialize conflicting start/complete/finish calls without incrementing twice; add no generic registry table.
  - Derive completion totals from non-null `minimum_completed_at`; add no mutable counter. Require both the routine and parent category to be active, then snapshot routine/opportunity/context at start so later edits cannot rewrite history.
  - Compute `returned` only when a primary `time_window` opportunity is actually missed in the routine timezone. Compute `moved` only when its alternative is then used in the same local ISO week. `free|context|after_action` never receive arbitrary seven-day return status.
  - Add `007_execution_state.test.sql` for transitions, inactive routine/category rejection, exact/mismatched replay, global-open uniqueness, concurrent commands, server time, snapshot durability, timezone/DST, return, and move semantics.
  Parallelization: Wave 4 | Blocked by: 7, 8, 16 | Blocks: 21-27, 28
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:256-324`, `:460-486`; approved execution/idempotency decisions in `.omo/drafts/promise-archive-mvp-coding.md`.
  Acceptance criteria:
  - Clean DB reset/lint and targeted pgTAP pass, including real concurrent sessions.
  - Exact duplicate commands return byte-equivalent logical results; changed payload/key reuse returns the asserted 409-domain code; only one execution can be open and only one minimum timestamp is stored.
  - Small and continued finishes each add exactly one derived completion; abandon adds zero; no legal command can reverse `minimum_completed`.
  QA scenarios:
  - Happy: start -> minimum -> continue -> finish with exact command replay; save `.omo/evidence/task-20-promise-archive-mvp-coding/happy.log` and final rows.
  - Failure: run simultaneous starts/minimum taps, mismatched replay, illegal finish/abandon, and DST/missed-window boundaries; save `failure.log`.
  Commit: Y | `feat(db): add idempotent execution state machine`

- [ ] 21. Implement typed evidence capture and photo reservation SQL
  What to do:
  - Extend `20260723000400_execution_evidence_api.sql` with invoker functions `reserve_photo_evidence`, `save_execution_evidence`, `link_photo_evidence`, and owner-scoped evidence reads. Reuse Todo 20's command-type-specific receipt convention on `execution_evidence` for exact replay/mismatched-payload conflict behavior.
  - Enforce exactly one primary modality per evidence row: `photo`, `timer`, `number`, `one_line`, or `simple_confirm`. Permit an optional note alongside any primary modality; require a nonblank note for `one_line`, positive duration for timer, finite value/unit for number, and true confirmation for simple confirm.
  - Reserve a photo row and random `.jpg` path before Storage upload with `pending_upload`; if that execution already owns a pending reservation, return it instead of inserting. Link only an existing owner/bucket/path-matching JPEG object and transition to `linked`. An upload/link error leaves the same reservation `pending_upload` for server-first recovery without a second row; non-photo saves use `captured`. Upsert/overwrite remains forbidden.
  - Keep evidence persistence independent from minimum completion: a save/upload failure never clears or delays `minimum_completed_at`, changes the outcome, or decrements derived totals. Reject foreign execution/path and modality mutation after capture.
  - Add `008_execution_evidence.test.sql` for every modality, optional note, one-line requirement, invalid mixed fields, reserve/replay/retry/link, missing/cross-owner object, and completion independence.
  Parallelization: Wave 4 | Blocked by: 9, 20 | Blocks: 22, 26-30
  References: Todo 9 Storage policy; Todo 20 idempotency/state machine; `docs/PROMISE_ARCHIVE_CONCEPT.md:291-324`, `:432-459`.
  Acceptance criteria:
  - DB reset/lint and evidence pgTAP pass; each accepted row has one primary modality and any optional note without overloaded fields.
  - A reserved path can be uploaded and linked once; missing, wrong-bucket, wrong-owner, wrong-extension, and overwritten paths cannot link.
  - Forced Storage/evidence failure after minimum leaves the completion timestamp and derived total unchanged and offers a retryable reservation.
  QA scenarios:
  - Happy: save all five modalities, including timer+note and reserved photo upload/link; save `.omo/evidence/task-21-promise-archive-mvp-coding/happy.log`.
  - Failure: mixed modalities, blank one-line, missing object, B path, duplicate link, and post-minimum upload failure save `failure.log`.
  Commit: Y | `feat(db): add typed execution evidence capture`

- [ ] 22. Expose execution and evidence commands through FastAPI
  What to do:
  - Add `schemas/{execution.py,evidence.py}`, `services/{execution_service.py,evidence_service.py}`, and routes for `GET /api/v1/executions/{execution_id}` plus `POST /api/v1/routines/{routine_id}/executions`, `POST /api/v1/executions/{execution_id}/minimum-complete`, `/finish`, `/abandon`, `/evidence`, `/evidence/photo-reservations`, and `POST /api/v1/evidence/{evidence_id}/photo-link`. Detail includes owner-safe pending evidence metadata for recovery.
  - Require one UUID `Idempotency-Key` header on every command, pass it unchanged as `client_command_id`, echo it in the response, and document exact-replay versus changed-payload 409 behavior in OpenAPI. Do not accept user IDs, server timestamps, derived counts, or storage paths supplied outside reservation responses.
  - Validate discriminated evidence bodies, command-specific transition payloads, informational device timestamps/offsets, UUIDs, and size limits. Preserve Todo 10 error envelope; make only timeout/transport/5xx responses retryable.
  - Forward the current bearer token only to Todo 20/21 `api` functions; redact request bodies containing note text or object paths from logs. Add unit, contract, respx, local-Supabase, and concurrency tests.
  Parallelization: Wave 4 | Blocked by: 10, 20, 21 | Blocks: 23-27, 29
  References: Todo 10 request/error contract; Todo 20/21 SQL functions; `docs/PROMISE_ARCHIVE_CONCEPT.md:256-324`, `:432-486`.
  Acceptance criteria:
  - Backend gates and OpenAPI drift check pass; all mutation contracts mark `Idempotency-Key` required and response schemas are fully typed.
  - Exact replays return the same execution/evidence IDs and logical body; header reuse with changed input returns stable 409; foreign IDs return 404.
  - Parallel A/B and double-tap integration tests show no token leak, duplicate open execution, duplicate minimum, or cross-owner evidence.
  QA scenarios:
  - Happy: invoke start/minimum/finish and each evidence contract against local Supabase, replay each key, and save `.omo/evidence/task-22-promise-archive-mvp-coding/happy.log`.
  - Failure: changed-payload replay, illegal transition, malformed evidence, B access, and upstream timeout save sanitized `failure.log`.
  Commit: Y | `feat(api): expose idempotent execution commands`

- [ ] 23. Add a single owner-safe Home snapshot query and API
  What to do:
  - Extend the execution migration with stable `api.get_home_snapshot()` returning one typed payload: derived lifetime kept count, active execution, due-review summaries, today's scheduled routines, all active anytime routines, recent 28-day small/continued/returned/moved/spontaneous facts, and one deterministic observation when evidence supports it.
  - Resolve “today” and opportunity weekday/window in each routine's stored IANA timezone using server time. Only matching primary `time_window` routines enter “오늘 떠올려볼 약속”; `after_action|context|free` cues remain in the anytime list because the server cannot infer that event. A scheduled routine may also appear in anytime; resting/archived routines or routines under a resting/archived category cannot start. Return empty arrays/null observation rather than invented encouragement.
  - Keep the read owner-scoped under RLS, index-backed, and one Data API call; do not cache across users or persist counters/AI text. Include stable ordering and enough cursor/detail IDs for navigation.
  - Surface due-review cards only for active routines under active categories; resting/archived items retain their absolute due timestamp and appear immediately if reactivated while overdue, without a punitive overdue label.
  - Add `backend/src/promise_archive/schemas/home.py`, `services/home_service.py`, and `GET /api/v1/home`; add SQL query-plan fixtures, backend contract/integration tests, and OpenAPI regeneration.
  Parallelization: Wave 4 | Blocked by: 10, 17, 20 | Blocks: 24, 25, 27, 34, 36
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:289-395`; Todo 17 routine reads; Todo 20 execution semantics; Todo 22 API boundary.
  Acceptance criteria:
  - Home is one authenticated FastAPI request and one user-scoped Data API RPC; backend and targeted DB gates pass.
  - Kept count equals executions with `minimum_completed_at`, never outcomes/evidence rows; active execution and due-review data are exact.
  - Asia/Seoul and a DST-observing timezone select the correct local weekday/window; empty/new accounts receive valid zero/empty payloads.
  QA scenarios:
  - Happy: seed scheduled, spontaneous, small, continued, returned, moved, active, and review-due facts; save `.omo/evidence/task-23-promise-archive-mvp-coding/happy.json` plus query plan.
  - Failure: A/B isolation, archived/resting filtering, DST edge, and upstream timeout save `failure.log` with no private text.
  Commit: Y | `feat(home): add factual owner-scoped snapshot API`

- [ ] 24. Build the evidence-led Home and three-tab application shell
  What to do:
  - Create `features/home/` and finish the authenticated shell with exactly three bottom tabs: Home, Promises, Records. Put account/logout/privacy in an accessible profile menu, not a fourth Settings tab.
  - Render the lifetime kept count as the dominant first-viewport fact, a non-animated companion placeholder, active-execution resume card, `오늘 떠올려볼 약속`, `지금 작게 시작하기`, due-review cards, recent rhythm facts, and a deterministic observation. Show at least two anytime routines then “전체 보기” when needed.
  - Preserve one obvious start CTA per card, distinguish scheduled context from voluntary start without ranking either, and use approved status labels rather than gamified green, streaks, confetti, XP, or comparative scoring.
  - Implement skeleton, new-account, no-routine, no-record, partial-empty, 401-refresh, network-error/retry, and archived-routine states. Add RTL/MSW/navigation tests and responsive screenshots.
  Parallelization: Wave 4 | Blocked by: 5, 11, 18, 23 | Blocks: 25, 27, 30-35
  References: Todo 5 design system; Todo 23 Home contract; `docs/PROMISE_ARCHIVE_CONCEPT.md:291-411`.
  Acceptance criteria:
  - Frontend lint, unused-code, unit, and build gates pass; tab/back/focus behavior is correct on web and native shell.
  - Seeded Home shows the exact derived count and ordered cards without extra requests for per-card facts; empty Home offers routine creation without shame language.
  - At 360/390/430 px and 200% text the main count, first actionable card, tabs, focus, and safe areas remain visible without horizontal overflow.
  QA scenarios:
  - Happy: Playwright loads seeded Home, resumes active execution, expands anytime routines, and opens a due review; save `.omo/evidence/task-24-promise-archive-mvp-coding/happy.zip` and viewport screenshots.
  - Failure: new-account, partial-empty, offline, expired-session, and archived-deep-link states save `failure.zip` and `failure.png`.
  Commit: Y | `feat(app): build factual Home experience`

- [ ] 25. Build active execution UX with bounded crash/offline recovery
  What to do:
  - Add and consume exact plugins `@capacitor/preferences` and `@capacitor/haptics`; sync both native projects. Create `features/execution/` plus native wrappers with web fallbacks and single-registration cleanup.
  - Implement start -> minimum action -> equal-weight “작게 마치기”/“더 이어가기” -> finish. Commit minimum immediately through its own idempotent command; after server acknowledgement update the kept count and emit one subtle haptic only—no confetti, animation reward, praise score, or repeated haptic.
  - Persist versioned `active_execution_checkpoint_v1` only after the server returns an execution ID. Persist a bounded `pending_commands_v1` for unsent minimum/finish/abandon commands, including their UUID keys and payload hashes; replay sequentially on reconnect and reconcile exact server results. Starting a new execution remains online-only.
  - Derive timer display from server `started_at` plus the current clock after foreground/resume; never persist an interval counter. Clearly label optimistic offline actions as “전송 대기” and do not claim an authoritative count until acknowledged.
  - Handle background/foreground, process restart, duplicate taps, conflict reconciliation, finished-on-another-device, unknown preference versions, and logout warning/discard. Do not implement general record caches or full offline sync.
  Parallelization: Wave 4 | Blocked by: 6, 22, 23, 24 | Blocks: 26, 27, 32, 33, 37
  References: Todo 6 native shell; Todo 20/22 idempotency contract; `docs/PROMISE_ARCHIVE_CONCEPT.md:297-324`.
  Acceptance criteria:
  - Unit/RTL/build/cap-sync gates pass; `npx cap ls` contains only App, Preferences, and Haptics at this point.
  - Crash/reload resumes the server execution with correct elapsed time; two taps/reconnects create one minimum and one terminal outcome.
  - Offline pending state is explicit, bounded, versioned, and cleared only after acknowledgement or confirmed logout discard; another-device completion reconciles safely.
  QA scenarios:
  - Happy: Playwright and native harness start, background, resume, reload, complete minimum, continue, and finish; save `.omo/evidence/task-25-promise-archive-mvp-coding/happy.zip` and state snapshots.
  - Failure: offline minimum/finish, changed-payload conflict, duplicate taps, corrupt preference, and logout-with-pending save `failure.zip` and `failure.log`.
  Commit: Y | `feat(app): add resilient active execution flow`

- [ ] 26. Build typed evidence forms and the private photo pipeline
  What to do:
  - Add and consume `@capacitor/camera`, sync native projects, and build purpose-grouped evidence components for photo, timer, number, one-line, and simple confirmation plus an optional note shared by all modalities.
  - Request camera/photo permission only when the user chooses photo; provide a file-picker fallback accepting JPEG/PNG/WebP. Decode and draw to Canvas to strip EXIF, correct orientation, scale the longest edge to at most 2048 px, encode JPEG at quality `0.82`, retry once at `0.72` when over 6 MiB, and reject with retake guidance if still oversized.
  - Reserve through FastAPI before direct `upsert:false` Storage upload, then call photo-link. Persist only versioned reservation metadata as `pending_photo_evidence_v1`, never image bytes/base64; after restart or re-login query the server first, reconcile an uploaded object, or ask the user to choose the image again while reusing the returned reservation.
  - Submit non-photo evidence through FastAPI with a fresh idempotency key. Evidence failures show retry/save-later without undoing acknowledged minimum completion or changing its count.
  - Add deterministic image fixtures and unit/RTL/MSW/native-adapter tests for normalization metadata, sizes, permissions, retries, all modality validation, optional note, and signed/private behavior.
  Parallelization: Wave 4 | Blocked by: 6, 9, 21, 22, 25 | Blocks: 27, 29, 30, 33, 37
  References: Todo 9 Storage contract; Todo 21/22 evidence contracts; `docs/PROMISE_ARCHIVE_CONCEPT.md:291-324`, `:432-459`.
  Acceptance criteria:
  - Frontend gates, cap sync, and targeted image tests pass; `npx cap ls` adds Camera and no unapproved plugin.
  - Every uploaded object is JPEG, at most 2048 px on its longest edge and 6 MiB, has no original EXIF, uses the reserved owner path, and cannot overwrite.
  - Permission denial, 0.72 oversize, upload interruption, restart, and link retry remain recoverable; minimum completion stays visible and unchanged.
  QA scenarios:
  - Happy: save all modalities, photo-normalize JPEG/PNG/WebP fixtures, upload/link one photo, restart, and read own result; save `.omo/evidence/task-26-promise-archive-mvp-coding/happy/` with metadata/checksums.
  - Failure: deny permission, exceed size, interrupt upload/link, attempt upsert/B path, and submit invalid modality fields; save `failure/` logs and screenshots.
  Commit: Y | `feat(app): add private typed evidence capture`

- [ ] 27. Lock the start-to-evidence execution slice with real E2E
  What to do:
  - Add Playwright specs for scheduled and voluntary starts, minimum completion, small finish, continue finish, all non-photo evidence, reserved photo upload/link, active-execution resume, and Home count refresh against the real local stack.
  - Prove idempotency under double-click, intercepted lost response/retry, app reload, concurrent tabs, and reconnect replay. In separate isolated fixtures, small finish yields one kept count and continued finish also yields one—not an extra count for continuing.
  - Cover offline pending-command labels, foreground timer correction, permission denial/file fallback, interrupted photo upload/link recovery, and logout discard confirmation.
  - Add A/B direct object and API isolation assertions, browser traces/screenshots, sanitized DB row checks, and deterministic `@p0` paths to quality CI.
  Parallelization: Wave 4 | Blocked by: 12, 20-26 | Blocks: 34, 36, 37
  References: Todos 19-26; `docs/PROMISE_ARCHIVE_CONCEPT.md:289-395`, `:432-486`.
  Acceptance criteria:
  - Execution `@p0` passes twice from clean state with zero hidden retries; small and continued fixtures each have one `minimum_completed_at` and one derived kept count.
  - Duplicate/lost-response/concurrent-tab/reconnect cases never create a second open execution, minimum timestamp, outcome, evidence row, or photo object.
  - Permission/storage/evidence failures do not reverse completion; A cannot fetch B execution, evidence metadata, object, or signed URL.
  QA scenarios:
  - Happy: run small, continued+timer-note, and photo paths; save `.omo/evidence/task-27-promise-archive-mvp-coding/happy/` traces, screenshots, checksums, and sanitized DB assertions.
  - Failure: double taps, lost response, offline, permission denial, interrupted link, B access, and logout pending state save `failure/` artifacts.
  Commit: Y | `test(e2e): cover resilient execution slice`

- [ ] 28. Implement immutable records, factual insights, and atomic 14-day review SQL
  What to do:
  - Create `supabase/migrations/20260723000500_insight_review_api.sql` with owner-scoped functions for keyset-paginated execution records, one record detail, 28-day aggregate facts, independent per-category facts, per-routine recent four-week rhythms, and due-review detail. Order records by `(minimum_completed_at,id)` descending with no offset paging.
  - Derive small/continued/spontaneous/returned/moved and evidence summaries from immutable execution snapshots/timestamps. Return facts and simple bar inputs only; do not compute streaks, failure rates, percentile comparisons, scores, or AI prose.
  - Add idempotent `api.apply_routine_review`: write one `routine_reviews` before/after JSON snapshot and atomically apply `keep|reduce_minimum|change_normal|move_primary|set_alternative|change_frequency|archive`. `keep` ends the due state; adjustment choices restart an absolute 14-day trial at server time; archive preserves all history.
  - Validate choice-specific payloads with the same routine/opportunity invariants, prevent review before due, and make exact command replay stable. Never rewrite prior routine/execution/review snapshots.
  - Add `009_records_insights_reviews.test.sql` for pagination, aggregates, sparse/empty data, owner isolation, due instant, all decisions, rollback, replay, archive preservation, and timezone/DST facts.
  Parallelization: Wave 5 | Blocked by: 7, 16, 20, 21 | Blocks: 29-31, 36
  References: `docs/PROMISE_ARCHIVE_CONCEPT.md:326-395`, `:487-558`; approved 14-day decision in `.omo/drafts/promise-archive-mvp-coding.md`.
  Acceptance criteria:
  - Clean DB reset/lint and targeted pgTAP pass; record pagination has no duplicate/gap under a stable fixture.
  - Aggregate totals reconcile exactly to source executions and never double-count continued/evidence rows; unsupported “return” contexts remain absent.
  - Every review choice produces one immutable before/after row; keep clears due, adjustments set exactly `server_now + interval '336 hours'`, and archive keeps every prior record.
  QA scenarios:
  - Happy: paginate records, reconcile 28-day/4-week facts, and apply/replay every review choice; save `.omo/evidence/task-28-promise-archive-mvp-coding/happy.log`.
  - Failure: early review, invalid choice payload, changed-payload replay, B access, mid-transaction exception, and DST boundary save `failure.log`.
  Commit: Y | `feat(db): add records insights and routine reviews`

- [ ] 29. Expose records, insights, and review contracts through FastAPI
  What to do:
  - Add `schemas/{record.py,insight.py,review.py}`, matching services, and routes for `GET /api/v1/records`, `GET /api/v1/records/{execution_id}`, `GET /api/v1/insights`, `GET /api/v1/routines/{routine_id}/review`, and `POST /api/v1/routines/{routine_id}/review`.
  - Encode/decode a validated opaque keyset cursor, cap page size at 50, and expose only owner-safe evidence summaries. For photos return the private object path needed by the signed-URL client flow, never a public URL or service-generated bypass URL.
  - Require `Idempotency-Key` on review mutation and model each decision as a discriminated Pydantic body. Map not-due/changed-replay/state conflicts to stable 409, bad cursor/payload to 422, and foreign IDs to 404.
  - Add unit, OpenAPI, respx, local-Supabase, pagination, and A/B integration tests; redact record notes/photo paths from request logs.
  Parallelization: Wave 5 | Blocked by: 10, 22, 28 | Blocks: 30, 31, 36
  References: Todo 10 API boundary; Todo 28 SQL contracts; `docs/PROMISE_ARCHIVE_CONCEPT.md:326-395`, `:487-509`.
  Acceptance criteria:
  - Backend gates and OpenAPI drift check pass; cursor traversal returns each fixture exactly once and rejects malformed/oversized requests.
  - API facts reconcile to SQL source rows, and record detail exposes no private object beyond its authenticated owner's path.
  - Exact review replay returns the same review/result; changed payload, early review, foreign routine, and upstream timeout use documented envelopes.
  QA scenarios:
  - Happy: traverse two record pages, open typed evidence detail, fetch insight/review facts, and apply/replay a reduction; save `.omo/evidence/task-29-promise-archive-mvp-coding/happy.log`.
  - Failure: malformed cursor, B record/path, early/invalid review, changed replay, and timeout save sanitized `failure.log`.
  Commit: Y | `feat(api): expose records insights and reviews`

- [ ] 30. Build the Records tab and thin factual insights UI
  What to do:
  - Create `features/records/` for keyset infinite records, detail, typed evidence rendering, and private photo loading; create `features/insights/` for the 28-day small/continued sentence, one simple proportional bar, per-category facts on the Promises tab, per-routine four-week facts, and return/move observations.
  - Generate short-lived signed photo URLs through the authenticated Supabase Storage client only when a photo enters view; cache no longer than expiry, clear on unmount/logout, and never put object paths/URLs in analytics, console, or persistent preferences.
  - Label outcomes as descriptive context (`작게 지킴`, `더 이어감`, `다시 시작함`, `옮겨서 지킴`) without grades, red failure states, streak loss, or comparative scoring. Pair every bar/color with exact text and accessible names.
  - Add empty/sparse/mixed-modality/loading/pagination/photo-expiry/network/archived-routine states plus RTL/MSW and responsive screenshot tests.
  Parallelization: Wave 5 | Blocked by: 5, 21, 24, 26, 29 | Blocks: 32-36
  References: Todo 5 design rules; Todo 29 contracts; `docs/PROMISE_ARCHIVE_CONCEPT.md:326-411`, `:432-459`.
  Acceptance criteria:
  - Frontend gates pass; scrolling pages yields no duplicate records and opening/closing a record does not leak a signed URL.
  - Every displayed total/bar reconciles to API facts and remains understandable without color; empty data produces neutral copy and no fabricated observation.
  - A cannot render B object path; expired signed URLs refresh once through the owner session and then show a recoverable private-photo error.
  QA scenarios:
  - Happy: Playwright pages mixed records, opens each modality/photo, checks 28-day and four-week facts, and saves `.omo/evidence/task-30-promise-archive-mvp-coding/happy.zip` plus screenshots.
  - Failure: empty/sparse results, expired URL, B path, offline next page, and 200% text save `failure.zip` and `failure.png`.
  Commit: Y | `feat(app): add private records and factual insights`

- [ ] 31. Build the due 14-day routine review experience
  What to do:
  - Create `features/reviews/` with a due-review summary showing trial facts and current minimum, normal amount, frequency, primary, and alternative, then mutually exclusive choices: keep, reduce minimum, change normal amount, move primary, add/change alternative, change frequency, or archive.
  - Reuse routine amount/frequency/opportunity controls only for the selected adjustment, show an exact before/after preview and the resulting trial rule before submission, and send one UUID idempotency key. A destructive archive choice requires explicit routine-name confirmation.
  - Explain neutrally that keep ends the current check and an adjustment starts a new 14-day check; do not call low activity failure or recommend a choice based on a score.
  - Handle not-due deep links, already-reviewed/replayed commands, changed-on-another-device conflict, offline submission, retry, and return to Home/Promises. Add RTL/MSW and responsive visual tests for every decision.
  Parallelization: Wave 5 | Blocked by: 18, 24, 29 | Blocks: 33-36
  References: Todo 18 opportunity controls; Todo 28/29 review contract; `docs/PROMISE_ARCHIVE_CONCEPT.md:487-509`.
  Acceptance criteria:
  - Frontend gates pass; keyboard/touch users can inspect, preview, confirm, and complete each decision with one submitted command.
  - UI before/after values match the persisted review row; keep clears due, adjustments display a new absolute due date 14 days later, and archive retains linked records.
  - Retry/replay cannot create a second review; conflicts refresh the current server state without discarding an unsent form silently.
  QA scenarios:
  - Happy: Playwright applies each decision in isolated fixtures and saves `.omo/evidence/task-31-promise-archive-mvp-coding/happy/` traces and before/after screenshots.
  - Failure: not-due, offline retry, duplicate tap, another-device change, invalid schedule, and archive-name mismatch save `failure/` artifacts.
  Commit: Y | `feat(app): add neutral 14-day routine review`

- [ ] 32. Generate and integrate the original four-pose Promise Keeper companion
  What to do:
  - During implementation, explicitly load and use the `imagegen` skill. Generate one visually consistent original character with this locked brief: “small folded archival-note keeper, warm hand-ink outline `#61594F`, terracotta detail `#9A4A32`, paper fill `#FFFDF8`, transparent background, quiet editorial picture-book texture, no gradient, no trophy/confetti/heart/XP, no resemblance to an existing mascot, no reward or disappointed pose.”
  - Produce exactly four poses: observing today's promises, writing a small start, summarizing continued action, and welcoming a return after a gap. Use temporary generation/crop sources only; commit four optimized 256 px WebP files under `frontend/src/assets/companion/` and record prompt/tool/date/checksums in `ASSET_SOURCES.md`.
  - Add one consumed `components/companion/PromiseKeeper.jsx` mapping semantic states to assets and concise Korean alt text; use it on Home, active execution, record summary, and return observation. Mark genuinely decorative repeats empty-alt.
  - Keep the character subordinate to facts, still by default, and never vary its health/mood/form by activity. Do not add a gallery, animation system, currency, equipment, or unused poses.
  Parallelization: Wave 5 | Blocked by: 24, 25, 30 | Blocks: 33-35
  References: Todo 5 approved design; `docs/PROMISE_ARCHIVE_CONCEPT.md:397-431`; `imagegen` skill at implementation time.
  Acceptance criteria:
  - Exactly four referenced WebP assets exist, each at most 256 px on its longest edge and within the frontend asset budget; checksums/source note are present and no temporary source is tracked.
  - Visual review confirms consistent silhouette/palette, transparent edges, legibility on canvas/surface, and absence of reward/failure imagery or recognizable mascot imitation.
  - Frontend lint/build/accessibility tests pass and each semantic state renders its correct alt/decorative treatment.
  QA scenarios:
  - Happy: capture all four integrated states at 1x/2x and on canvas/surface; save `.omo/evidence/task-32-promise-archive-mvp-coding/happy/` contact sheet, dimensions, and checksums.
  - Failure: automated asset test rejects a fifth/unreferenced/oversized/non-WebP file and visual QA checks dark edge/transparent halo; save `failure.log` and `failure.png`.
  Commit: Y | `feat(design): add original Promise Keeper companion`

- [ ] 33. Complete cross-feature recovery, privacy, and native interaction polish
  What to do:
  - Audit every route/feature for first-load, slow-load, empty, partial-empty, validation, 401/session expiry, 403/404, 409 conflict, 429, offline, timeout, retry, permission denial, archived item, and unexpected-error states. Use one shared error vocabulary without leaking notes, emails, paths, tokens, or internal SQL.
  - Finish profile menu with email masked by default, timezone display plus “현재 기기 시간대로 변경”, privacy explanation (“records and photos are private to this account”), logout/pending-command warning, and build/version information. Clearly document in-app and README that self-service account deletion, store submission, telemetry, and remote production operations are outside this MVP.
  - Verify `viewport-fit=cover`, safe-area padding, Android hardware back precedence, keyboard resize/focus visibility, modal focus trap/return, deep-link not-found recovery, tap targets, reduced motion, and no nested scroll traps on all flows.
  - Run unused-file/dependency/import checks. If—and only if—a pre-existing tracked user file becomes obsolete, move it to `review/retired/2026-07-23/` with a short manifest; do not create an empty review folder or retain generated demo artifacts.
  - Add cross-feature RTL/MSW/native-adapter tests and a route/state inventory that maps each required state to an executable test.
  Parallelization: Wave 5 | Blocked by: 6, 18, 24-26, 30-32 | Blocks: 34-38
  References: AGENTS.md instructions; Todo 5 design rules; Todo 11/25 recovery rules; `docs/PROMISE_ARCHIVE_CONCEPT.md:560-596`.
  Acceptance criteria:
  - Frontend full gates and cap sync pass with zero unused source/dependency, lint error, console error, raw secret, or unhandled route state.
  - Keyboard, screen reader, 200% text, hardware back, safe area, and camera-denial flows retain a visible recovery action and never silently lose confirmed data.
  - Privacy/logout copy matches actual behavior and does not imply account deletion, deployment, public sharing, or telemetry support.
  QA scenarios:
  - Happy: traverse the route/state inventory on web and Android shell; save `.omo/evidence/task-33-promise-archive-mvp-coding/happy/` logs, screenshots, and inventory.
  - Failure: expire session mid-form, deny camera, force 409/429/500/offline, open archived/dead links, and show keyboard at 200%; save `failure/` artifacts.
  Commit: Y | `fix(app): complete recovery and native interaction polish`

- [ ] 34. Run rigorous visual and accessibility QA across the complete UI
  What to do:
  - During implementation, explicitly load and follow the `omo:visual-qa` skill. Add a deterministic Playwright visual suite for login/OTP, empty and seeded Home, four builder steps, active minimum/continued states, five evidence forms, Records/detail/insights, every review choice, profile, and representative error/offline states.
  - Test 360x800, 390x844, 430x932, and 1440x900 viewports; repeat critical routes at 200% text, keyboard-only, `prefers-reduced-motion`, and browser-emulated Android safe-area/keyboard conditions. Wait for both approved fonts and stable network data before captures; Todo 37 owns real-emulator confirmation.
  - Run axe on every route/state and require zero serious/critical violations; manually verify headings/landmarks, labels, error announcements, focus order/visibility/return, non-color meaning, 48 px targets, 3:1 control focus, and 4.5:1 body text.
  - Review captures for hierarchy, density, Korean wrapping, one-primary-action rule, companion restraint, scroll behavior, no clipping/overlap, token-only colors, and absence of gradients/glass/gamification. Fix findings and add regression coverage in the owning module.
  Parallelization: Wave 6 | Blocked by: 12, 19, 27, 30-33 | Blocks: 35-38
  References: Todo 5 `DESIGN.md`; Todo 33 state inventory; `omo:visual-qa` skill at implementation time.
  Acceptance criteria:
  - Visual suite is repeatable with approved baselines; all viewport/state captures are reviewed and have zero unexplained diff, clipping, horizontal overflow, or missing-font capture.
  - Axe reports zero serious/critical issues, and manual accessibility checklist has no open P0/P1 finding.
  - Browser console/page errors are zero; emulated safe-area, keyboard, camera-denial adapter, and back-navigation states have reviewed captures ready for real-emulator confirmation in Todo 37.
  QA scenarios:
  - Happy: run full visual/axe matrix and save `.omo/evidence/task-34-promise-archive-mvp-coding/happy/` report, contact sheets, emulated-native captures, and axe JSON.
  - Failure: deliberately enabled test fixture for overflow, missing label, raw color, and reduced-motion violation is detected; save `failure/` report, then remove only the fixture.
  Commit: Y | `test(ui): add visual and accessibility regression gates`

- [ ] 35. Enforce real-Chromium performance and React quality gates
  What to do:
  - Add a production-preview Playwright audit using `playwright-lighthouse` against real bundled Chromium—never the standalone Lighthouse CLI—for unauthenticated login and authenticated seeded Home in mobile and desktop presets.
  - Wire pinned `react-doctor` static JSON scanning and `react-scan/lite` pre-mount instrumentation for critical Home/start/navigation interactions. Keep react-grab/react-scan development-only, tree-shaken from production, and assert zero unnecessary-render events within documented per-route budgets.
  - Require Lighthouse performance/accessibility/best-practices/SEO scores of `100/100/100/100` for both routes and both presets. Track LCP/CLS/TBT artifacts, bundle chunks, font/image transfer, duplicate requests, long tasks, and console/network failures.
  - Fix architecture causes through route splitting, stable context/query selectors, image dimensions, font loading/subsetting, and request consolidation while preserving all approved content, interaction, accessibility, and visual fidelity. Add the audit to CI with no score waiver.
  Parallelization: Wave 6 | Blocked by: 24, 30, 32-34 | Blocks: 38
  References: `omo:frontend` perfection rules; Todo 4 frontend harness; Todo 23 single Home snapshot; Todo 34 visual baselines.
  Acceptance criteria:
  - Two consecutive real-Chromium runs produce 100 in all four Lighthouse categories on login and seeded Home for mobile and desktop.
  - `react-doctor` has zero actionable finding, `react-scan/lite` reports zero unnecessary renders in budgeted interactions, and production output contains neither tool/overlay.
  - Optimizations cause no visual baseline, accessibility, copy, state, or native-behavior regression; CI fails on any future score/render-budget drop.
  QA scenarios:
  - Happy: save Lighthouse HTML/JSON, Web Vitals, bundle report, doctor JSON, and render events in `.omo/evidence/task-35-promise-archive-mvp-coding/happy/`.
  - Failure: a test-only unstable provider/image-dimension fixture fails render/Lighthouse checks; save `failure/` reports, then remove only the fixture.
  Commit: Y | `perf(app): enforce Lighthouse and React quality gates`

- [ ] 36. Run the complete local integration, security, and time-boundary suite
  What to do:
  - Add one reproducible clean-stack command that resets local Supabase, starts Mailpit/FastAPI/production frontend, provisions isolated A/B users through real OTP, runs database/backend/frontend/P0 E2E suites, and always emits redacted diagnostics on failure.
  - Exercise anon/A/B grants, direct `Accept-Profile|Content-Profile` attempts against `public|app_private`, invoker RLS, forged/expired/wrong-audience JWTs, parallel token forwarding, owner-field mutation, hard delete, command replay/concurrency, private Storage reservation/upload/read/upsert/delete, and signed-URL expiry.
  - Exercise Asia/Seoul midnight/local weekday and `America/New_York` spring/fall DST, ISO-week alternative movement, true missed primary return, unsupported-context non-return, exact 336-hour trial boundary, Home ordering, record pagination, review reset, and archive/history preservation.
  - Scan tracked source, built assets, API/browser/server logs, traces, screenshots metadata, and evidence manifests for tokens, OTPs, keys, full test emails, notes, and private object paths; fail rather than sanitize after commit.
  - Add deterministic fixture clocks/data builders without adding a production clock override or service-role path.
  Parallelization: Wave 6 | Blocked by: 12, 19, 27-31, 33, 34 | Blocks: 37, 38
  References: Todos 8-12 security baseline; Todos 20-29 domain contracts; Todo 35 production browser gate.
  Acceptance criteria:
  - The clean-stack suite passes twice without hidden retry, leaked process, state dependence, remote credential, or production network call.
  - Every A/B/direct-schema/storage/security assertion denies as designed; all time/trial/return/move/count/review assertions reconcile to raw rows.
  - Automated secret/privacy scan reports zero finding across tracked and generated artifacts, and all retained logs are demonstrably redacted.
  QA scenarios:
  - Happy: run the complete suite twice and save `.omo/evidence/task-36-promise-archive-mvp-coding/happy/` manifests, redacted logs, and checksums.
  - Failure: enable isolated forged-JWT, B-photo, mismatched-key, DST, and fake-secret probes and save `failure/` assertions; remove only exact probes afterward.
  Commit: Y | `test(integration): lock security and time invariants`

- [ ] 37. Add reproducible Android/iOS builds and real Android smoke QA
  What to do:
  - Create `.github/workflows/native.yml` with read-only permissions, pinned actions, and a push trigger limited to `codex/promise-archive-ios-verify`. Build the production web bundle once per job, run `cap sync`, then build/lint/test Android on Ubuntu with pinned JDK/Gradle wrapper and build iOS unsigned on `macos-26` with the checked-in SwiftPM resolution and generated App scheme.
  - Before executing the iOS job, resolve an existing user-selected GitHub repository, verify the remote branch `codex/promise-archive-ios-verify` is absent, then request explicit approval to add that remote/push only the new branch and read its workflow result. Never infer a remote, force/update an existing ref, create a repository, push other refs, or reuse the approval for deployment. If the repository/approval is unavailable or the branch collides, record Todo 37 as blocked and do not claim iOS or overall completion.
  - Add only minimal consumed native test/config code. Android must run `assembleDebug`, lint, unit tests, and instrumentation smoke; iOS must run `xcodebuild` for a generic simulator/device target with `CODE_SIGNING_ALLOWED=NO`. Do not add signing secrets, provisioning, TestFlight, store metadata, remote deployment, or push entitlements.
  - On a real local Android emulator, install the debug APK configured for local `10.0.2.2` services and exercise OTP, Home, builder, start/background/kill/relaunch/resume, offline reconnect, camera permission denial/file fallback, keyboard, safe area, hardware back, evidence, Records, review, and logout.
  - Verify native manifests/plists request only network and just-in-time camera/photo capabilities actually consumed; plugin lists match App/Preferences/Haptics/Camera. Capture adb/logcat with token/email/path redaction and confirm no cleartext production endpoint.
  Parallelization: Wave 6 | Blocked by: 6, 25-27, 33, 36 | Blocks: 38
  References: Todo 6 Capacitor shell; Todo 25/26 native plugins; Todo 33 native state inventory; Capacitor 8 environment/build docs recorded in Todo 6.
  Acceptance criteria:
  - CI-equivalent Android build/lint/tests and the user-authorized `macos-26` unsigned iOS workflow pass from clean checkout with lock-only dependency installs; retain the run ID/commit SHA and logs as evidence.
  - Local Android instrumentation/manual smoke passes every listed lifecycle/input/permission scenario with no WebView/console/logcat error or state/count duplication.
  - Native projects contain no unapproved permission, plugin, signing material, live server URL, store submission artifact, or mutable unpinned dependency.
  QA scenarios:
  - Happy: save APK checksum, Android test report/video/screenshots/logcat, plugin list, and user-authorized iOS workflow run ID/commit SHA/build log in `.omo/evidence/task-37-promise-archive-mvp-coding/happy/`.
  - Failure: airplane-mode reconnect, process kill, camera denial, double back, keyboard overlap, and a test-only forbidden-permission detector save `failure/` artifacts; remove only the probe.
  Commit: Y | `ci(native): verify Android and iOS application builds`

- [ ] 38. Finish handoff documentation and the local MVP release audit
  What to do:
  - Complete `README.md` with architecture/data-flow diagram, prerequisites, pinned tool versions, environment variable table, local Supabase/Mailpit/FastAPI/frontend/native commands, SQL migration/seed order, test matrix, troubleshooting, and manual remote Supabase application instructions that require a later explicit user decision.
  - Finalize `DESIGN.md`, generated `contracts/openapi.json`, font/companion provenance, privacy/security model, RLS/Storage assumptions, OTP production SMTP prerequisite, Android-first QA status, unsigned iOS status, and current MVP exclusions.
  - Run lockfile integrity, Ruff/mypy/pytest, ESLint/Knip/Vitest/Playwright/visual/axe/Lighthouse/react-doctor/react-scan, pgTAP/DB lint, OpenAPI drift, native builds, dependency vulnerability/license review, secret scan, asset budgets, and `git diff --check` from a clean checkout.
  - Confirm exactly ten domain tables, five category templates, 23 action templates, private bucket/policies, and no service-role runtime path. Confirm no unused source/dependency/demo/temp/generation artifact; apply the Todo 33 review-folder rule only to genuinely superseded pre-existing user files.
  - Do not link/push a remote Supabase project, apply remote SQL, deploy FastAPI/web, sign binaries, submit stores, create external resources, or claim production readiness.
  Parallelization: Wave 6 | Blocked by: 33-37 | Blocks: F1-F4
  References: all prior todos; `docs/PROMISE_ARCHIVE_CONCEPT.md`; `DESIGN.md`; generated OpenAPI and SQL migrations.
  Acceptance criteria:
  - A new developer can follow README from clean checkout to real OTP, first routine, execution/evidence, Records, and review without undocumented manual code edits.
  - Every listed local gate passes; dependency/license/secret/unused audits have zero blocking finding and docs match actual commands/files/limits.
  - SQL is directly inspectable/applicable in ordered migrations, but repository and evidence prove no remote/deploy/sign/store mutation occurred.
  QA scenarios:
  - Happy: perform the clean-room README walkthrough and save `.omo/evidence/task-38-promise-archive-mvp-coding/happy/` command transcript, checksums, audit summaries, and limitation checklist.
  - Failure: run test-only missing-env, schema-drift, unlicensed-asset, unused-file, fake-secret, and remote-config detectors; save `failure/` output and remove only exact probes.
  Commit: Y | `docs(release): complete Promise Archive MVP handoff`

## Final verification wave
> Runs in parallel after ALL todos. ALL must APPROVE. Surface results and wait for the user's explicit okay before declaring complete.
- [ ] F1. Plan compliance and evidence audit
  - An independent read-only reviewer maps every Must have, Must NOT have, Todo 1-38 acceptance item, QA scenario, and named artifact to the final tree and `.omo/evidence` manifest. It runs the documented commands where evidence is absent or ambiguous; checkbox/self-report text alone never counts.
  - Verify migration/table/seed counts, routes/contracts, recovery keys, plugins, fonts/colors/assets, workflow runners, and README commands exactly match this plan. Report each gap with file/line or command output and severity.
  - Write `.omo/evidence/final/f1-plan-compliance.md` ending in `APPROVE` only with zero open P0/P1 and no unverified requirement; otherwise end `REJECT` and return findings to the owning todo for a new commit and rerun.

- [ ] F2. Code quality, data-boundary, and security review
  - Independent code/security reviewers inspect the complete diff and execute all DB/backend/frontend/contract/native static gates. Review strict typing/validation, snake_case/PascalCase conventions, component grouping, error handling, async cleanup, query/render efficiency, migration reversibility assumptions, lockfiles, licenses, and unused files/dependencies.
  - Re-audit JWT/JWKS rules, per-request bearer forwarding, CORS, logging redaction, grants/RLS/invoker functions, composite ownership FKs, idempotency/concurrency, private Storage reservation/policies, signed URLs, and absence of service-role/direct-table/secret paths.
  - Write `.omo/evidence/final/f2-code-security.md` with exact commands and findings. `APPROVE` requires no open P0/P1 security, correctness, privacy, or maintainability issue and no ignored lint/type/test warning.

- [ ] F3. Real browser and native manual QA
  - A QA reviewer uses the real local stack—not mocks or source inspection—to complete OTP, both onboarding paths, routine edit/archive/restore, scheduled/voluntary start, small/continued finish, every evidence modality, interruption/recovery, Records/insights, every review choice, and logout on Playwright Chrome and a real Android emulator.
  - Repeat key failures: invalid/expired OTP, offline/reconnect, response loss/double tap, process kill, camera denial/upload interruption, B-user access, session expiry, 200% text, reduced motion, keyboard/safe area/back. Inspect actual screenshots, traces, database rows, Storage objects, and logcat; include the unsigned iOS CI build result.
  - Write `.omo/evidence/final/f3-manual-qa.md` plus screenshots/traces. `APPROVE` requires zero open P0/P1 functional, visual, accessibility, lifecycle, or privacy defect; grep-only QA is invalid.

- [ ] F4. Product-scope and design-fidelity review
  - Compare the final product directly with `PROMISE_ARCHIVE_CONCEPT.md`, approved Warm Evidence Archive decisions, and guardrails. Confirm the app centers small starts and factual evidence, never grades the user, and implements exactly the MVP navigation/feedback/review model.
  - Inspect for scope creep and AI slop: streaks/rewards/extra settings/admin/social/offline engines, generic dashboard layout, gradients/glass, copied mascot, invented metrics/copy, placeholders, dead routes/components/assets, speculative abstractions, and undocumented remote behavior.
  - Write `.omo/evidence/final/f4-scope-fidelity.md` ending `APPROVE` only when no open P0/P1 fidelity or scope finding remains. Any fix reruns affected gates and all four final reviewers.

- The integration owner summarizes all four verdicts and links their evidence to the user. Do not mark the implementation complete until F1-F4 all say `APPROVE` and the user gives explicit final acceptance.

## Commit strategy
- Todo 1 initializes local Git on `main` only if absent; no remote is added. Preserve the concept and approved planning artifacts.
- Each implementation todo produces one narrowly scoped commit using its listed message after its own tests/evidence pass. Stage explicit files, inspect the staged diff, and never mix unrelated user changes or later-wave work.
- One integration owner alone resolves shared root manifests, migration ordering, backend router, frontend router/providers, OpenAPI, and workflow aggregation after each wave. Workers rebase/adapt to visible concurrent edits and never revert another worker.
- `.omo/evidence/`, local env files, test mail, logs, screenshots, APKs, build output, coverage, caches, and temporary image sources stay ignored and uncommitted; only deterministic source, locks, SQL, tests, approved four WebPs, and documentation are tracked.
- Never amend or squash unrelated history, force push, reset, or delete user work. If a final reviewer finds a defect, create a focused `fix(...)` commit tied to the owning todo, regenerate evidence, and rerun affected plus final gates.
- Before every commit run `git diff --check`, targeted gates, secret/unused checks, and inspect `git status --short`. Final state stays local except the exact Todo 37 verification branch when separately authorized; it is never deployed, remotely migrated, signed, or store-submitted.

## Success criteria
- From a clean checkout, the documented pinned setup starts local Supabase/Mailpit/FastAPI/React and both native sources without hidden manual code changes; ordered SQL creates exactly ten domain tables, five categories, 23 actions, API/RLS objects, and the private evidence bucket.
- A real user can complete six-digit email OTP, create a template or private action and four-step routine, see Home, start voluntarily or from schedule, complete minimum, finish small or continue, attach any evidence, recover interruptions, browse records/insights, review after 14 days, and archive/restore without data loss.
- Each execution increments the derived kept count at most once; evidence cannot reverse it; exact idempotent retries are stable; changed replays conflict; one global active execution and every state/snapshot/time/return/move/review invariant hold under concurrency and DST tests.
- Anon and user B cannot read or mutate user A rows, execution/evidence metadata, objects, or signed URLs. Only `api` is exposed, all normal mutations run as invoker, and neither frontend nor backend user path contains a service role, JWT secret, private key, or cross-request bearer leak.
- The shipped visual system uses MaruBuri/Pretendard, the approved token palette, three-tab information architecture, accessible targets/focus/contrast, and exactly four original restrained companion poses; it contains no prohibited gamification, gradient/glass effect, copied asset, or score language.
- Database lint/pgTAP, backend Ruff/format/mypy/pytest, frontend ESLint/Knip/unit/E2E/visual/axe/build, OpenAPI drift, secret/license/dependency audits, real-Chromium Lighthouse `100/100/100/100`, react-doctor/react-scan, Android build/emulator smoke, and the explicitly authorized `macos-26` unsigned iOS build all pass from clean state; without the iOS authorization/run this criterion remains unmet.
- Repository contains no unused/demo/temp artifact or undocumented dependency. README, DESIGN, OpenAPI, SQL, provenance, privacy/security notes, production SMTP prerequisite, and MVP exclusions match actual behavior.
- No remote Supabase mutation, deployment, signing, store submission, notification, full offline sync, social/admin/AI feature, or other out-of-scope action occurred.
- F1-F4 independently report `APPROVE`, their artifacts are complete and redacted, and the user explicitly accepts the final result.
