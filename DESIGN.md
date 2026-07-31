# Promise Archive Design System

## 0. Research Log

- Embedded references: shortlisted Notion, Linear, and Supabase; Task 4 selects the operational `taste-skill` discipline only as a documentation baseline because it creates no product surface. The approved Warm Evidence Archive direction in the implementation plan remains the source for Task 5.
- Lazyweb: skipped for this route-shell-only task; no product layout or visual treatment is being implemented.
- Imagen drafts: skipped for this route-shell-only task; no companion asset or visual reference is being implemented.

## 1. Atmosphere & Identity

Promise Archive is a quiet personal archive desk: warm paper supports concise factual records, ink-like typography establishes trust, and terracotta is a restrained archival mark. The signature is observational calm rather than productivity-game feedback. Task 4 intentionally renders no styled product surface; Task 5 owns the first implementation of this direction.

## 2. Color

The approved palette is reserved for Task 5 token implementation: canvas `#F7F2E8`, surface `#FFFDF8`, primary `#26221E`, secondary `#61594F`, muted `#746A5F`, terracotta `#9A4A32`, accent-soft `#F0DDD3`, decorative-ring `#D3C7B8`, control-border `#998A79`, focus `#8F3F2B`, error `#A13B39`, and error-surface `#F7E5E2`.

Color tokens and CSS rules are implemented in frontend/src/styles/tokens.css and global.css.

## 3. Typography

Task 5 implementation declares MaruBuri Regular/SemiBold for titles and observations and Pretendard Variable for UI, body, and numbers via fonts.css. WOFF2 binaries are checked in with source, license, retrieval date, and SHA-256 provenance in ASSET_SOURCES.md.

## 4. Spacing & Layout

The approved spacing base is 4 px with an 8 px rhythm. Task 5 defines tokens, responsive layout, safe-area variables, 100dvh, and reduced-motion behavior in frontend/src/styles.

## 5. Components

### RouteShell

- **Structure**: semantic `main` containing a single route-status heading.
- **Variants**: known route and unmatched route.
- **Spacing**: Tokenized card and control spacing is implemented with the approved 4/8 px rhythm.
- **States**: route resolution only; no interactive state is implemented.
- **Accessibility**: one document-level main landmark and one heading.
- **Motion**: none.

Button, TextField, Surface, and StatusLabel primitives are implemented and consumed by the login shell.

### ArchiveTabs

- **Structure**: semantic `nav` with two equal-width button tabs inside the existing `/archive` route.
- **States**: inactive, active via `aria-current="page"`, and keyboard focus.
- **Spacing**: uses the 4/8 px rhythm with `--space-2`, `--space-3`, and `--control-height`.
- **Surface**: warm paper surface with decorative-ring border; active state uses canvas fill and control-border.

### CategoryRoutineGroup

- **Structure**: grouped category section with a heading, state/count metadata, lifecycle action row, and routine buttons.
- **States**: active categories expose Rest and Archive; resting and archived categories expose Activate; non-archived categories expose Archive.
- **Accessibility**: category groups are labelled by their heading, lifecycle actions are buttons, and routine detail remains in the same Promises view.
- **Surface**: category groups use canvas fill with decorative-ring border to remain quieter than the outer Surface.

## 6. Motion & Interaction

The shell uses no decorative motion. Future motion must use only `transform` and `opacity`, have a reduced-motion equivalent, and support a meaningful interaction or state change.

## 7. Depth & Surface

The approved strategy is warm paper surfaces with restrained tonal separation and control borders, never gradients, glass, or clay effects. Warm paper surface CSS is implemented with tonal separation and borders; gradients/glass/clay are prohibited.

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- Target WCAG 2.2 AA, with a 4.5:1 body-text contrast floor and 3:1 large-text floor.
- Interactive controls have visible focus, keyboard access, at least 48 px touch targets, and semantic status.
- Motion respects `prefers-reduced-motion`; future layout must account for safe areas and dynamic type.

### Accepted Debt

| Item | Location | Why accepted | Owner / Exit |
| --- | --- | --- | --- |
