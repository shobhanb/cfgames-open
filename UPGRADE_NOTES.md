# CF Games Open → Deccan Throwdown parity

## Status board

| Phase | Status | Notes |
|-------|--------|-------|
| 0 Intake | **done** | Tenants confirmed; living bug list below |
| 1 Backend + ops | **done** | FastAPI 0.162 / firebase-admin 7.7 / SQLAlchemy 2.1; Docker/compose/scripts/CORS |
| 2 Frontend stack | **done** | Angular 22.2 / Ionic 9.0; Capacitor removed; ESLint flat |
| 3 Theme foundation | **done** | `dt-*` tokens + global utilities; dark/green bug fixed; **UI Review Gate 1** |
| 4 Shell + routes | **revised** | **Kept original `ion-tabs` shell** (not DT split-pane). Pages stay under `pages/*`; `tabs/` wraps them |
| 5 Page UI slices | **in progress** | Public scores + my-scores + **appreciation voting/comments** modernized; next: heats / schedule |
| 6 SSR + PWA | **done** | Static prerender for public tab roots; ngsw kept |
| 7 Bugs + harden | **done** | README/env/toast/api helpers; backend `.env` + Firebase key |

**Last updated:** Appreciation voting + my appreciation comments modernized — ready for UI review.

---

## Locked UI decision (revised)

- **Navigation:** Original CF Games **`ion-tabs`** bottom bar (Home / Leaderboard / Teams / Scores / Me / Admin).
- **Not using:** DT `ion-split-pane` + floating `app-tab-bar` + side `app-menu` as the primary shell.
- **Still adopting from DT:** stack versions, `dt-*` design tokens, Signal Forms (auth), SSR/PWA patterns, ops/backend baselines.

---

## Phase 0 intake

- **Tenants:** `cfmf`, `enduro`, `itcf`, `9one`, `kaali`, `blackfire`.
- **Product bugs (living list):**
  - [x] Theme green / broken dark selector
  - [x] Capacitor remnants
  - [x] Empty environments / README Tailwind claim
  - [x] Backend `.env` / `ADMIN_USER_EMAIL` / Firebase key for local `fastapi dev`
  - [ ] _(Add production bugs — heats, scores, admin, multi-tenant)_

## Reference

Deccan Throwdown: `/Users/shobhanb/Documents/Development/deccan-throwdown`

---

## Phase log (delta)

### Shell revision (tabs restored)
- Reintroduced [`frontend/src/app/tabs/`](frontend/src/app/tabs/) with original tab IA + `.dt-tab-bar` styling.
- [`app.routes.ts`](frontend/src/app/app.routes.ts) loads `tabsRoutes` again; auth remains outside tabs.
- [`app.component`](frontend/src/app/app.component.html): toast + `ion-router-outlet` only (no split-pane/menu/floating bar).
- Page modules remain under `pages/public|me|admin`; tab routes lazy-load those paths.
- Continued UI polish: leaderboard/teams/scores hubs, Me + Admin hubs use `app-page-toolbar` (menu button off) + elevated lists.

### Consolidate + serve fix
- Parent repo still had Angular 20 / Ionic 8 `node_modules` after rsync (package.json already 22/9) → TS-992011 “not standalone”, missing `IonRouterLink` / `BootstrapContext` / `@angular/ssr/node`.
- Fix: `rm -rf node_modules && npm install`, rebuild `esbuild` (approve install-scripts), drop `IonRouterLink` (Ionic 9: Angular `RouterLink`), delete leftover unused `src/app/tabs/{home,me,admin,…}-tab` trees.

### Leaderboard detail (UI Review Gate) — signed off
- Route `input()`s, `rxResource`, podium/empty/skeletons, CF individual model kept.

### Team + individual scores (UI Review Gate)
- [`team-scores.page`](frontend/src/app/pages/public/team-scores/team-scores/): `rxResource`, podium, single accordion group, breakdown helper, current-team highlight.
- [`my-team.page`](frontend/src/app/pages/public/team-scores/my-team/): toolbar/header, filter + metrics grid, gender rosters, empty/error/skeleton; track by `crossfit_id`.
- [`individual-scores.page`](frontend/src/app/pages/public/individual-scores/individual-scores/): filter bar + podium + accordion breakdowns; auto-select user’s team once per load.

### My Scores (UI Review Gate)
- [`my-scores.page`](frontend/src/app/pages/me/my-scores/): `rxResource` on `/score/me`; primary score row + secondary rank/points.

### Appreciation (me) — UI Review Gate
- [`appreciation.page`](frontend/src/app/pages/me/appreciation/): votes list + open/closed chips, FAB for open events, `rxResource` + athlete roster preload.
- [`edit-appreciation`](frontend/src/app/pages/me/appreciation/edit-appreciation/): route `input()`s, form lists, clearer helper copy.
- [`my-appreciation-text`](frontend/src/app/pages/me/my-appreciation-text/): received comments by event, empty/skeleton.

### Next
- **UI review:** `/me/appreciation`, `/me/appreciation/:year/:ordinal`, `/me/appreciation-text`.
- Next slice: my-heats / all-heats / schedule.
- Product bug list from you.
