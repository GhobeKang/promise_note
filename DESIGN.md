# Promise Archive Design System

> Status: approved implementation contract for the Korean mobile application surface. The `AppShell`, bottom navigation, and `ChoiceCardGroup` rules below precede and govern the related frontend implementation; they are not claims that every source change has already shipped.

## 0. Research Log

- Source of truth: `.omo/plans/korean-mobile-app-ui.md` and the approved decisions in `.omo/drafts/korean-mobile-app-ui.md` (2026-08-02).
- Existing-system branch: preserve the Warm Evidence Archive palette, MaruBuri/Pretendard typography, paper surfaces, token-only CSS, and no-gradient rule.
- Direction update: the previous route-status shell and top archive tabs are superseded by one Korean mobile `AppShell` contract. No new visual research, imagery, dependency, or product source was introduced in Todo 1.

## 1. Atmosphere, Identity & 한국어 Content

Promise Archive is a quiet personal archive desk. Warm paper supports concise factual records, ink-like typography establishes trust, and terracotta is a restrained archival mark. The interface should feel calm and observational, not gamified or dashboard-like.

### Korean voice and data boundary

- All frontend-owned visible and accessible copy is natural 한국어: page metadata, headings, labels, instructions, validation, status, loading, empty, error, retry, dialog, and `aria` text.
- Use short noun labels for controls and navigation, concise declarative sentences for guidance, and actionable recovery language for errors. Avoid literal English word order, unexplained technical terms, blame, and overly cheerful achievement language.
- User-authored text and backend-provided names, reasons, actions, routine content, records, and unknown server messages remain verbatim. The display layer must not rewrite persisted data.
- Known API enums are mapped to Korean labels only at render time. Wire values such as `active`, `resting`, `archived`, `free`, `time_window`, `after_action`, `context`, `simple_confirm`, `one_line`, `photo`, `timer`, `number`, and numeric weekdays remain unchanged in requests, responses, drafts, and tests.
- Unknown enum values receive a safe Korean fallback without mutating the source value; arbitrary backend strings are never passed through a general translator.

## 2. Color

The locked base palette is implemented in `frontend/src/styles/tokens.css`: canvas `#F7F2E8`, surface `#FFFDF8`, primary `#26221E`, secondary `#61594F`, muted `#746A5F`, terracotta `#9A4A32`, accent-soft `#F0DDD3`, decorative-ring `#D3C7B8`, control-border `#998A79`, focus `#8F3F2B`, error `#A13B39`, and error-surface `#F7E5E2`.

The mobile concept reference adds a restrained archive palette without replacing the locked base values: archive-green is the evidence and primary-action color, archive-green-strong is used only for dark record panels, archive-green-soft and sage support quiet recovery states, sand-panel carries lifetime/count evidence, peach-panel carries optional or self-directed starts, and clay-action is the small action accent. These tokens must be consumed through `tokens.css`; component-local raw color values remain prohibited.

All component CSS consumes tokens. Raw component colors, gradients, glass, clay, and decorative color effects are prohibited.

## 3. Typography

Pretendard Variable is the single interface typeface for titles, observations, Korean UI, body copy, numbers, and controls. The type scale is semantic and fixed by role: caption `13px`, small/metadata `14px`, body `16px`, subtitle `18px`, section heading `24px`, and page title `32px`. Components must consume these tokens rather than define local font sizes.

Body copy uses a `1.6` line height, controls use `1.4`, and titles use `1.3`. Korean UI letter spacing is `0` for body and title roles. Korean text uses `word-break: keep-all` with `overflow-wrap: break-word`; headings use balanced wrapping and paragraphs use pretty wrapping. `overflow-wrap: anywhere`, clipping, and ellipsis are reserved for machine identifiers or URLs where preserving every character is more important than phrase integrity.

The existing font files and provenance in `frontend/src/assets/fonts/ASSET_SOURCES.md` remain authoritative. Text sizing must survive browser text enlargement and 200% zoom without horizontal page scrolling.

## 4. Spacing, AppShell & Responsive Layout

The spacing base is 4px with an 8px rhythm. Components use four semantic gap levels: compact `8px`, default `12px`, section `16px`, and page `20px`. Controls use `12px 16px` internal padding, surfaces use `20px`, and page content uses `20px`; exceptional safe-area and bottom-navigation offsets may compose the underlying spacing tokens. Existing radius, control-height, safe-area, and surface tokens remain the source of values; implementation adds an app-width token for the approved `430px` maximum before consuming it.

### AppShell contract

- Every login and authenticated archive surface uses the same centered phone shell on all web widths. Its inline size is `min(100%, 430px)` at 375px, 768px, 1280px, and wider viewports; desktop must not expand into a sidebar or dashboard.
- The shell uses `min-height: 100dvh`. The canvas outside a wide-screen shell remains neutral warm canvas, while the shell retains the app surface and clear containment.
- The shell has three anatomical regions: a safe-area-aware header, one independently scrollable main-content region, and an authenticated bottom tab region. The main region owns vertical overflow; the document must not gain horizontal overflow.
- Top, right, bottom, and left insets consume `--safe-top`, `--safe-right`, `--safe-bottom`, and `--safe-left`, which map to `env(safe-area-inset-*)`.
- Content padding accounts for both the bottom-tab height and `--safe-bottom`. If the tab bar is sticky or fixed within the shell, the scroll region reserves the same space so the final control, error, and dialog trigger can scroll fully above it.
- At narrow widths, padding may compress through existing spacing tokens, but content, focus outlines, cards, and Korean labels cannot clip. At 200% zoom, a single-column reading and task order is preserved.

### 하단 navigation

- Authenticated archive navigation has exactly one two-item 하단 tab bar: `약속` and `새 약속`. It replaces the former top section tabs; top and bottom copies must never coexist.
- The tab bar remains inside the 430px shell, sits above the bottom safe area, and uses semantic navigation with the current destination exposed through `aria-current="page"`.
- Each tab has a minimum 48px target, visible focus, selected and unselected states, a Korean accessible name, and no icon-only meaning. Existing Phosphor icons may support labels but never replace them.
- Login uses the same shell geometry and safe areas but does not expose authenticated archive tabs.

## 5. Components & Semantics

### AppShell

- **Structure:** application container with optional semantic header, one `main` scroll region, and optional 하단 navigation.
- **States:** unauthenticated login, authentication/profile loading, recoverable authentication/profile error, authenticated archive, and unmatched-route error.
- **Behavior:** preserves route guards, retries, OTP/session state, logout and draft confirmation, 접근-friendly focus order, and user-entered values after failures.

### BottomAppTabs

- **Structure:** one semantic `nav` containing two destination controls for `약속` and `새 약속`.
- **States:** unselected, selected/current, hover where a pointer exists, focus-visible, active/pressed, and disabled only while navigation is genuinely unavailable.
- **Behavior:** changes archive section without duplicating navigation or obscuring scroll content.

### ArchiveEvidenceSummary

- **Purpose:** compact, read-only overview at the top of the archive view. It translates the concept reference's count card, small rhythm cards, and dark observation panel into live app data.
- **Structure:** one labelled summary section containing a sand evidence card, three status metrics, and one archive-green observation. It must not become navigation or mutation UI.
- **States:** loading/empty data still renders stable zero counts without blocking the real loading, empty, error, and retry states below it.
- **Color use:** sand-panel carries total evidence, archive-green-soft carries active routines, peach-panel carries resting routines, sage carries archived routines, and archive-green-strong carries the short observation.

### ChoiceCardGroup

- **Purpose:** reusable single-choice input for opportunity type, weekday, record method, and explicit yes/no alternative-opportunity selection. It is not a generic clickable card.
- **Semantics:** use `fieldset` and `legend` with native radio inputs whenever possible. Testing and assistive technology must discover the group by Korean legend and each option by `radio` role and Korean name.
- **Option anatomy:** radio control, label, optional description, and optional approved icon. The full card activates its radio while preserving native form value and change behavior.
- **States:** default, hover where applicable, focus-visible, active/pressed, selected/checked, disabled, group error, and long-Korean-label wrapping. Selected state cannot rely on color alone; disabled options cannot change the value.
- **Keyboard and error behavior:** Tab enters/leaves the group; Arrow keys move within the radio set; Space selects according to native behavior. Group help and error text are programmatically associated with `aria-describedby`; invalid state is exposed on the group without hiding the legend.
- **Sizing:** every option is at least `--control-height` (`48px`) in both regular and compact weekday layouts. Labels wrap rather than shrink below readable size or overflow the shell.

### Choice cards versus command cards

- A choice card answers “which value applies?” and participates in one radio group. Selecting it changes local form state only; it does not submit, navigate, delete, activate, archive, start, retry, or invoke a mutation.
- A command card or action-result card answers “what should happen?” and remains a semantic `button` (or a link for real navigation) with a verb label, focus-visible state, in-flight feedback, and duplicate-trigger protection.
- Lifecycle and destructive actions remain buttons. Email, OTP, search, free-text, numeric, and time values remain true inputs. Visual similarity must never erase these semantic distinctions.

### Existing primitives

`Button`, `TextField`, `Surface`, and `StatusLabel` remain the foundational primitives. `ChoiceCardGroup` joins them only after its semantic states and token-only styles are implemented and verified.

## 6. State Inventory, Feedback & Motion

Every affected surface must explicitly cover applicable states instead of collapsing them into a generic message:

| Surface | Required states and recovery |
| --- | --- |
| Authentication/profile | idle, email submitting, OTP submitting/countdown, verify success, loading, disabled, recoverable error, retry, preserved entered value |
| Archive and catalog | loading, populated, empty, error, retry, search no-results, selection, in-flight command |
| Routine builder | pristine, editing, selected choice, validation error, disabled/submitting, review-required, save success, save failure with draft preserved, discard dialog open/closed |
| Routine manager/detail | loading, empty, populated, active/resting/archived display, lifecycle in flight, execution blocked, conflict/review-required, mutation success/error, retry |
| Global shell | route loading, authenticated/unauthenticated, unmatched route, bottom-tab selected/focus state, confirmation dialog open/closed |

Status and error copy must explain what happened and the next available action. Retrying must not clear valid user input or cause duplicate mutations. Dialogs require a labelled title, clear confirm/cancel actions, initial focus, focus containment where applicable, Escape behavior, and focus restoration.

No decorative motion is added. Motion may use only `transform`, `opacity`, or `filter`, must communicate a real state change, and must have a `prefers-reduced-motion` alternative that preserves all information and completion cues.

## 7. Depth & Surface

Warm paper surfaces use restrained tonal separation, the existing border tokens, and the existing surface shadow. Cards form a clear hierarchy: shell surface, content surface, evidence panels, choice/command cards, then controls. Archive-green is reserved for primary actions, selected states, and short evidence emphasis so form-heavy surfaces remain readable. The product must not use gradients, glass, clay effects, flat decorative geometry, or depth that obscures focus and selected states.

## 8. Accessibility Constraints, Inclusive Stress Contexts & Debt

### Constraints

- Target WCAG 2.2 AA: 4.5:1 for body text, 3:1 for large text and meaningful control boundaries, visible focus, semantic landmarks, and screen-reader-readable status and error relationships.
- Every interactive target is at least 48px. Primary CTAs retain the existing 52px minimum.
- One-handed use: primary navigation and frequent actions stay in reachable lower regions; destructive actions are separated and clearly named.
- Temporary low vision: selected/error/focus states use more than color, text enlargement and 200% zoom preserve order and operation, and no essential label is truncated.
- Narrow viewport: at 375px and below, the shell has no horizontal overflow and all controls, dialogs, and long Korean labels wrap inside available width.
- Long Korean content: cards and status messages grow vertically, preserve natural word breaking, and do not overlap icons, counts, or actions.
- Cognitive load: one primary action per step, stable labels and navigation placement, explicit progress/status, recoverable errors, and preserved form values reduce memory demands.
- Adaptive preferences: honor reduced motion, browser text sizing, keyboard-only use, screen readers, safe areas, and pointer/hover differences.

### Accepted debt

No accessibility debt is accepted for this contract. Unverified implementation work remains open rather than silently accepted:

| ID | Severity | Location / issue | Affected users | Required exit | Status |
| --- | --- | --- | --- | --- | --- |
| KMA-001 | Minor | Real-device safe-area behavior is not yet evidenced for the new AppShell and bottom tabs. | Users on notched iOS/Android devices | Todo 8 screenshots and obscured-content checks at 375/768/1280, plus safe-area inspection | Open; not accepted |
| KMA-002 | Minor | 200% zoom, temporary low-vision, and long-Korean-label behavior is specified but not yet exercised on implemented cards/dialogs. | Low-vision users and users with enlarged text | Todo 8 browser/axe evidence and Lane C persona walkthrough | Open; not accepted |

Any future deferral must name the affected users, exact location, severity, fix, owner, evidence, and explicit user acknowledgement. Critical or Major accessibility/persona failures block completion and cannot be converted into ordinary debt.
