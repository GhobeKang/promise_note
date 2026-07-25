# Promise Archive Design System

## 0. Research Log

- Embedded references: shortlisted Notion, Linear, and Supabase; Task 4 selects the operational `taste-skill` discipline only as a documentation baseline because it creates no product surface. The approved Warm Evidence Archive direction in the implementation plan remains the source for Task 5.
- Lazyweb: skipped for this route-shell-only task; no product layout or visual treatment is being implemented.
- Imagen drafts: skipped for this route-shell-only task; no companion asset or visual reference is being implemented.

## 1. Atmosphere & Identity

Promise Archive is a quiet personal archive desk: warm paper supports concise factual records, ink-like typography establishes trust, and terracotta is a restrained archival mark. The signature is observational calm rather than productivity-game feedback. Task 4 intentionally renders no styled product surface; Task 5 owns the first implementation of this direction.

## 2. Color

The approved palette is reserved for Task 5 token implementation: canvas `#F7F2E8`, surface `#FFFDF8`, primary `#26221E`, secondary `#61594F`, muted `#746A5F`, terracotta `#9A4A32`, accent-soft `#F0DDD3`, decorative-ring `#D3C7B8`, control-border `#998A79`, focus `#8F3F2B`, error `#A13B39`, and error-surface `#F7E5E2`.

No color token or CSS rule is implemented by Task 4.

## 3. Typography

Task 5 will load local MaruBuri Regular/SemiBold for titles and observations and Pretendard Variable for UI, body, and numbers. Task 4 defines no font loading or type scale.

## 4. Spacing & Layout

The approved spacing base is 4 px with an 8 px rhythm. Task 5 will define the token table, responsive layout rules, safe-area behavior, and dynamic-type behavior. Task 4 adds no layout styling.

## 5. Components

### RouteShell

- **Structure**: semantic `main` containing a single route-status heading.
- **Variants**: known route and unmatched route.
- **Spacing**: none in Task 4; Task 5 must assign tokens before styling.
- **States**: route resolution only; no interactive state is implemented.
- **Accessibility**: one document-level main landmark and one heading.
- **Motion**: none.

Future primitives (controls, navigation, cards, fields, feedback) must be documented and showcased across mobile, tablet, and desktop before any product screen is composed.

## 6. Motion & Interaction

Task 4 contains no motion. Future motion must use only `transform` and `opacity`, have a reduced-motion equivalent, and support a meaningful interaction or state change.

## 7. Depth & Surface

The approved strategy is warm paper surfaces with restrained tonal separation and control borders, never gradients, glass, or clay effects. Task 4 adds no surface CSS.

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- Target WCAG 2.2 AA, with a 4.5:1 body-text contrast floor and 3:1 large-text floor.
- Every future interactive control must have visible focus, keyboard access, at least 48 px touch targets, and no color-only status.
- Future motion must respect `prefers-reduced-motion`; future layout must account for safe areas and dynamic type.

### Accepted Debt

| Item | Location | Why accepted | Owner / Exit |
| --- | --- | --- | --- |
| Visual token and primitive showcase | `frontend/` | Explicitly deferred by Task 4 scope; no styled product UI is present. | Task 5 before product screens |
