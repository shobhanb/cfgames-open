# CF Games Open: architecture and improvement analysis

Dec 20, 2026 · @Maulik

## Summary

CF Games Open is a sound small-scale design whose largest weaknesses are in access control and tenant handling, not in its structure. This report is an analysis only: no code was changed, the application was not run, and the live site was not probed. Every finding comes from reading the `main` branch of [shobhanb/cfgames-open](https://github.com/shobhanb/cfgames-open) at commit `592c29c`.

The system is a multi-tenant web app that runs CrossFit Open “Community Cup” competitions for six gyms on `*.cfgames.site`. It has an Ionic Angular PWA frontend (about 537 source files), a FastAPI backend (19 feature modules, about 8,400 lines of Python) on a single SQLite file, and nginx in front, all on one DigitalOcean droplet under Docker Compose.

The five findings that matter most:

1. **The admin API key is never enforced.** Nine maintenance routes in eight modules accept any key value.
2. **Gym admins are not limited to their own gym.** An admin of one affiliate can change another affiliate’s data.
3. **Four of the six tenants are not configured in the frontend** and fall back to the default gym’s data.
4. **There is no automated safety net.** The backend has no tests, the frontend has placeholder tests only, and there is no CI.
5. **Data handling is fragile.** There are no schema migrations, and backups copy a live SQLite file.

Severity labels used below: **Critical** means exploitable now with no credentials, **High** means a real fault with limited reach or needing an account, **Medium** means a reliability or maintenance cost, **Low** means housekeeping.

## Current architecture

Everything runs on one server: nginx terminates TLS and serves the prebuilt frontend, the FastAPI container handles `/api/`, and a single SQLite file holds all six gyms’ data.

*Diagram: One server, one SQLite file, and two unguarded paths into the API (current architecture · 7 components, findings in red)*

Requests normally enter through nginx on port 443, but the backend’s port 8000 is also published, so the API can be reached directly. Firebase handles sign-in; the backend verifies each ID token and reads the user’s gym and admin flag from its custom claims.

| Component | Technology | Role |
| --- | --- | --- |
| Frontend | Ionic 9, Angular 22, standalone components, signals, PWA with static prerender | Public leaderboards and scores; member pages for heats, appreciation votes and judging; admin pages for teams, heats, judges and scores |
| API client | `ng-openapi-gen` output in `frontend/src/app/api/` | Typed calls generated from the backend’s OpenAPI schema |
| Backend | FastAPI, SQLAlchemy 2 async, Pydantic, `uv` | 19 feature modules, each with models, schemas, service and views |
| Database | SQLite through `aiosqlite` | One file, bind-mounted into the container |
| Identity | Firebase Auth with custom claims (`affiliate_id`, `crossfit_id`, `admin`, `super_admin`) | Sign-in in the browser; token verification in the backend |
| External data | CrossFit Games leaderboard API | Source of athletes and scores, pulled per affiliate and division |
| Edge | nginx with Let’s Encrypt certificates | TLS, static files, reverse proxy, per-gym PWA manifest and icons |
| Operations | Docker Compose, shell scripts, host cron | Deploy from a laptop, daily backup and refresh, weekly certificate renewal |

## Security

Access control is the area with the most to gain: one Critical and three High findings, all in the backend’s authorisation layer.

| # | Finding | Severity | Where |
| --- | --- | --- | --- |
| S1 | API key check has no effect | Critical | `backend/app/apikey_auth/dependencies.py` |
| S2 | Admin rights are global, not per gym | High | `backend/app/firebase_auth/dependencies.py` |
| S3 | Signup does not prove who the athlete is | High | `backend/app/firebase_auth/views.py` |
| S4 | Backend port is published to the internet | High | `docker-compose.yaml` |
| S5 | Personal data readable without login | Medium | judges, judge availability, athlete routes |
| S6 | Weak defaults and missing headers | Medium | `backend/app/settings.py`, `nginx/nginx.conf` |

### S1. API key check has no effect

`verify_admin_api_key` returns `True` or `False` instead of raising an error, and every route that depends on it discards the result (`_: api_key_admin_dependency`). FastAPI only rejects a request when the `X-API-KEY` header is absent, so any value passes.

Routes left open by this:

- `POST /fireauth/refresh_all`, which deletes every row in the user table and rebuilds it from Firebase.
- `POST /cfgames/apikey-manual-refresh`, which accepts athlete and score data supplied in the request body.
- `POST /cfgames/apikey-refresh`, which triggers a full pull from the CrossFit leaderboard API.
- The init routes for events, judges, heats setup, preferred athletes, athlete preferences and affiliate config.

Improvement: raise `401` on mismatch, compare with `secrets.compare_digest`, and fail startup outside dev when `ADMIN_API_KEY` is still the default `"secret"`. Hiding the OpenAPI schema in production, as `main.py` does, does not protect these routes.

### S2. Admin rights are global, not per gym

`get_admin_user` checks only that the token carries `admin` and a verified email. Admin routes then take `affiliate_id` from the query string or body. Only one route in the codebase (`DELETE` on appreciation) uses the caller’s own `affiliate_id`.

An admin at one gym can therefore edit scores, teams, heats, judges and blog posts at any other gym, delete any user, and grant or remove admin rights for anyone. The `super_admin` claim is set at signup but the backend never reads it.

Improvement: add a dependency that compares the caller’s `affiliate_id` claim to the target affiliate and allows a mismatch only for `super_admin`. Restrict `change-admin` and user deletion to the same rule.

### S3. Signup does not prove who the athlete is

`POST /fireauth/signup` needs no authentication and trusts the `crossfit_id`, `affiliate_id` and `affiliate_name` in the request. Anyone can claim any athlete who has not yet signed up, then verify their own email and become a verified member of that gym as that athlete. The route also has no rate limit.

Improvement options, from lightest to strongest: check that the `crossfit_id` exists in the `athlete` table for that affiliate and year; require an admin to approve new accounts; or issue per-athlete invite codes. Add request rate limiting at nginx for this route.

### S4. Backend port is published to the internet

`docker-compose.yaml` maps `8000:8000` on the host. The API is reachable directly over plain HTTP, bypassing TLS and anything nginx adds later, such as rate limits. Combined with S1 this is the shortest path to the maintenance routes.

Improvement: replace `ports` with `expose`, or bind to `127.0.0.1:8000` if the cron script must reach it from the host.

### S5. Personal data readable without login

The judge list, a judge by CrossFit ID, all judge availability records, and athlete detail by CrossFit ID have no auth dependency. Leaderboards are public by design, but judge rosters and availability are not obviously meant to be.

Improvement: decide per route whether it is public, then require `verified_user_dependency` on the rest. A short table of route visibility in the README would keep this deliberate.

### S6. Weak defaults and missing headers

- `admin_api_key` defaults to `"secret"` and `admin_user_email` to `user@example.com`; a missing `.env` silently runs with these.
- nginx sends no `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` or content security policy headers.
- CORS allows `localhost` origins and credentials in production, and only one `frontend_url`, although six subdomains are served. Same-origin calls work today, so this is latent.
- The containers run as root and the deploy user is `root`.

## Multi-tenancy

The list of gyms is maintained by hand in five places that have drifted apart, so four of the six subdomains do not serve their own gym.

| Where the tenant list lives | cfmf | enduro | itcf | 9one | kaali | blackfire |
| --- | --- | --- | --- | --- | --- | --- |
| nginx server blocks (`nginx/nginx.conf`) | yes | yes | yes | yes | yes | yes |
| Frontend config (`frontend/src/app/config/app.config.ts`) | yes | yes | no | no | no | no |
| PWA manifest (`frontend/public/*.manifest.webmanifest`) | yes | yes | no | no | no | no |
| Tenant icons (`frontend/public/icons/`) | yes | yes | yes | no | no | no |
| Scheduled score refresh (`backend/cf_games_refresh`) | yes | no | no | no | no | no |

### M1. Four tenants fall back to the default gym (High)

`AppConfigService` picks the tenant from the subdomain and falls back to `cfmf` when the subdomain is not in the config map. Visitors to `itcf`, `9one`, `kaali` and `blackfire` therefore get CFMF’s affiliate ID, name and leaderboards. On those hosts nginx also returns 404 for `/manifest.webmanifest`, so the app cannot be installed as a PWA.

Improvement: make the backend the single source. An `affiliate_config` module and table already exist; a public `GET /affiliate_config/by-host` could return affiliate ID, name, year and branding, and the frontend, cron job and manifest could all read from it.

### M2. Prerendered pages always show the default gym (Medium)

The home, leaderboard, team scores and individual scores pages are prerendered at build time for `cfmf` only (`app.routes.server.ts`). Every other subdomain is served that HTML first, then corrects itself once the browser code runs. That means a flash of the wrong gym and wrong content for search engines and link previews.

Improvement: either prerender only a tenant-neutral shell, or build one prerendered set per tenant and have nginx pick the directory by host.

### M3. Competition year is hardcoded (Medium)

`year: 2026` is fixed in the frontend config and in `cf_games_refresh`. Each season needs a code change, a rebuild and a redeploy, and past seasons cannot be browsed.

Improvement: store the active year per affiliate in the backend and let the frontend offer a year switcher for archives.

### M4. Scheduled refresh covers one gym (Medium)

`cf_games_refresh` has five of the six affiliate IDs commented out, so only CFMF’s scores refresh automatically. The script also reads `ADMIN_API_KEY` from the environment, which cron does not provide, and the crontab runs it once a day at midnight alongside the backup and certificate renewal.

Improvement: loop over all configured affiliates, load the key from the `.env` file, and stagger the three midnight jobs. During the Open, scores change by the hour, so a more frequent refresh window on competition days would keep leaderboards current.

### M5. nginx repeats one block six times (Low)

The six `server` blocks differ only in hostname. A single block with `server_name *.cfgames.site`, a wildcard certificate, and a `map $host $tenant` would cut about 250 lines to about 50 and make adding a gym a one-line change.

## Data and operations

All competition data for six gyms lives in one SQLite file on one server, and the processes around that file are the weakest part of operations.

| # | Finding | Severity | Where |
| --- | --- | --- | --- |
| D1 | No schema migrations | High | `backend/app/main.py`, loose `.sql` files |
| D2 | Backups can be inconsistent and never leave the server | High | `scripts/backup-db.sh` |
| D3 | Every deploy takes the site down | Medium | `scripts/deploy.sh` |
| D4 | No health checks, monitoring or log handling | Medium | `docker-compose.yaml` |
| D5 | Database sync can overwrite production | Medium | `scripts/sync-db.sh` |
| D6 | Single server, single file | Low | whole deployment |

### D1. No schema migrations

Tables are created with `Base.metadata.create_all` at startup. That creates missing tables but never alters existing ones, so any column change needs manual SQL on the production file. The repository carries one-off files such as `update_scores_2025.sql` and `update_teams_2024.sql` as evidence of this. A `RESET_DB` constant in `main.py` drops every table when set to `True`.

Improvement: adopt Alembic with autogenerate, run `alembic upgrade head` as a deploy step, and remove `RESET_DB` from application code.

### D2. Backups can be inconsistent and never leave the server

`backup-db.sh` runs `cp` on the live database file. If a write is in progress the copy can be corrupt. Backups go to `/root/backups` on the same droplet with no rotation, so they grow without limit and are lost with the server.

Improvement: use `sqlite3 database.db ".backup ..."` or Litestream for continuous replication, keep a fixed number of daily copies, and push them to object storage. Test a restore once per season.

### D3. Every deploy takes the site down

`deploy.sh` runs `docker compose down`, then `build`, then `up`. The site is offline for the whole image build. The frontend is built on the developer’s laptop and copied with `rsync`, so what ships depends on that machine’s Node version and working tree, not on a commit.

Improvement: build first and then run `docker compose up -d --build`, which swaps containers only once the image is ready. Longer term, build both images in CI, tag them with the commit, and have the server pull them.

### D4. No health checks, monitoring or log handling

The backend exposes `/health`, but Compose defines no `healthcheck`, and the endpoint does not touch the database. Nothing alerts when the site is down, when the daily refresh fails, or when the certificate renewal fails. Container logs have no size limit.

Improvement: add a Compose `healthcheck`, make `/health` run `SELECT 1`, set log rotation options, and point a free uptime monitor at each subdomain. Have cron jobs report failure by email or webhook.

### D5. Database sync can overwrite production

`sync-db.sh push` replaces the production database with a local copy. It does take a backup and asks for confirmation, but it copies the file while the backend is running, and `-y` skips the prompt. The script’s help text also contains the droplet’s public IP address.

Improvement: stop the backend during a push, require typing the hostname to confirm, and move the IP to an untracked config file.

### D6. Single server, single file

SQLite on one droplet is a reasonable choice at this scale: six gyms and read-heavy traffic. The improvements that keep it safe are enabling WAL mode and a busy timeout, running a single backend worker, and having the tested off-server backup from D2. A move to PostgreSQL is only worth planning if the number of gyms grows by an order of magnitude or concurrent admin writes become a problem.

## Backend code

The backend is consistently organised, with each of the 19 modules split into `models`, `schemas`, `service` and `views`; the improvements are about runtime behaviour and two oversized modules.

| # | Finding | Severity | Where |
| --- | --- | --- | --- |
| B1 | Blocking Firebase calls inside async handlers | Medium | `firebase_auth/dependencies.py`, `firebase_auth/views.py` |
| B2 | Score sync runs one query per athlete and per score | Medium | `cf_games/service.py` |
| B3 | Errors are swallowed or mislogged | Medium | `cf_games/views.py` |
| B4 | Heat assignment logic is one 1,108-line module | Medium | `heat_assignments/service.py` |
| B5 | Transaction boundaries are scattered | Low | 68 `commit()` calls across services |
| B6 | Configuration and API consistency | Low | `settings.py`, `main.py`, various views |

### B1. Blocking Firebase calls inside async handlers

`verify_id_token`, `create_user`, `get_user`, `set_custom_user_claims` and `list_users` are synchronous network calls made directly inside `async def` functions. Each one stalls the event loop, so every other request waits. Token verification runs on every authenticated request. `GET /fireauth/all` and `POST /fireauth/refresh_all` page through the entire Firebase user list this way.

Improvement: wrap these in `run_in_threadpool`, or declare the dependencies as plain `def` so FastAPI runs them in its thread pool.

### B2. Score sync runs one query per athlete and per score

`process_cf_data` loops over every entrant, issues a `SELECT` for the athlete, then loops over that entrant’s scores. The download step is already concurrent across divisions and rate limited. The database step is where the time goes, and it runs inside the request, so a browser or proxy timeout can cut it off part-way.

Improvement: load existing athletes and scores for the affiliate and year in two queries, diff in memory, and write with bulk upserts. Move the refresh to a background task that records its status, so the admin screen can poll for completion.

### B3. Errors are swallowed or mislogged

The three refresh routes catch every exception and return a generic `500`. Two of them log nothing, and the third calls `log.exception("Error processing CF data: %s")` with no argument for the placeholder. A failed nightly refresh therefore leaves no trace of its cause.

Improvement: register one global exception handler that logs with a request ID, and let routes raise. Switch to structured JSON logs so failures can be searched.

### B4. Heat assignment logic is one 1,108-line module

`heat_assignments/service.py` mixes database queries with the scheduling rules: time-slot preferences, judge time buffers, back-to-back checks and preferred-athlete pairing. `assign_athletes_randomly` and `assign_judges_randomly` are each close to 200 lines. This is the most intricate logic in the system and has no tests.

Improvement: separate the rules into pure functions that take athletes, judges and heats and return assignments. Pure functions can be unit tested with small fixtures and without a database.

### B5. Transaction boundaries are scattered

Service functions and model helpers such as `Base.update` and `Base.delete` commit on their own. A route that makes several changes can end up half applied if a later step fails. The `apply` routes, which recompute attendance, individual and team scores in three calls, are the clearest case.

Improvement: commit once per request in the session dependency and have services only `flush`.

### B6. Configuration and API consistency

- Timestamps use naive `DateTime` columns filled with timezone-aware values; `DateTime(timezone=True)` avoids ambiguity.
- The Firebase key path is hardcoded and loaded at import time, which makes the app impossible to import in a test without the real key file.
- `fastapi[all]` installs many unused extras; `fastapi[standard]` is enough.
- Two `GET` routes return `202 Accepted`, and many routes take write parameters in the query string where a body schema would validate better.
- No list route is paginated, including `GET /cfgames/data/all` and the athlete lists.
- Only two modules declare foreign keys (heat assignments and judge availability). Elsewhere, relationships are by `crossfit_id` and `year` values with no declared foreign keys, so the database cannot stop orphaned rows.

## Frontend

The frontend is on a current stack (Angular 22, Ionic 9, standalone components, signals, strict TypeScript) and is midway through a UI modernisation; the improvements are about finishing that migration and trimming a few oversized pages.

| # | Finding | Severity | Where |
| --- | --- | --- | --- |
| F1 | A few very large page components | Medium | `pages/admin/manage-heats`, `pages/admin/heats`, `pages/admin/judges` |
| F2 | Two data-loading styles coexist | Medium | 7 files use `rxResource`; pages hold 98 manual `subscribe()` calls |
| F3 | Admin check has an operator-precedence slip | Low | `services/auth.service.ts` |
| F4 | No offline data and unhandled token errors | Low | `ngsw-config.json`, `services/auth.service.ts` |
| F5 | Tooling and housekeeping | Low | lint config, test runner, generated client |

### F1. A few very large page components

`manage-heats.page.ts` is 1,384 lines, `heats.page.ts` is 595 and `judges.page.ts` is 420. The manage-heats page holds state, API calls, assignment logic and the coordination of four modals in one class. It is the admin screen used under time pressure on competition day, so it is the one where regressions cost most.

Improvement: move state and API calls into a feature-level store service, and split the template into presentational child components (heat card, athlete row, judge slot).

### F2. Two data-loading styles coexist

Newer pages use `rxResource`, which gives loading, error and empty states for free. Older pages subscribe manually and manage their own flags. `UPGRADE_NOTES.md` lists heats and schedule pages as the next slice of this migration.

Improvement: finish the migration, then add a lint rule against bare `subscribe()` in page components so the old pattern does not return.

### F3. Admin check has an operator-precedence slip

`adminUser` is computed as `(verifiedUser && admin) || super_admin || false`. A super admin passes even when their email is unverified or they belong to another affiliate. The backend is the real gate, so this is cosmetic today. It should be made deliberate when S2 gives `super_admin` meaning on the server.

### F4. No offline data and unhandled token errors

The service worker caches the app shell and images but defines no `dataGroups`, so leaderboards and heat schedules show nothing without a connection. Separately, `getIdTokenResult(...).then(...)` in `AuthService` has no `catch`, so a failed token refresh leaves the user signed in without claims and with no message.

Improvement: add a `freshness` data group with a short timeout for scores and heats, and handle the token error by signing out with a toast.

### F5. Tooling and housekeeping

- Both `.eslintrc.json` and `eslint.config.js` exist; ESLint 9 reads only the flat config.
- `@angular/fire` is on major version 20 while Angular is on 22; confirm the peer range or upgrade.
- Karma is deprecated by the Angular team; Vitest or Jest is the supported path.
- The generated API client (about 215 files under `src/app/api/`) is committed and regenerated by hand against a running backend. A CI step that regenerates and fails on a diff would catch drift.
- `environment.prod.ts` hardcodes `cfmf.cfgames.site` as `siteUrl`.
- `frontend/.github/copilot-instructions.md` points to paths under `src/app/tabs/me-tab/` that no longer exist.
- 18 uses of `any` remain outside generated code.

## Testing and CI

Nothing in the repository verifies behaviour automatically, which is why issues such as S1 and M1 could ship unnoticed.

| Area | Current state | Improvement |
| --- | --- | --- |
| Backend tests | None. No `tests/` directory and no pytest dependency. | Add pytest with an in-memory SQLite fixture and a fake Firebase verifier. |
| Frontend tests | 75 spec files; 74 contain only a “should be created” check. | Replace stubs with tests for guards, `AppConfigService` tenant resolution and score filters. |
| End-to-end | None. | One Playwright smoke test per tenant: home loads, leaderboard shows the right gym name. |
| CI | No workflow at the repository root. | GitHub Actions: `ruff`, `ty`, pytest, `ng lint`, `ng build` on every pull request. |
| Dependency updates | Manual. | Dependabot or Renovate for `uv.lock` and `package-lock.json`. |
| Secrets scanning | Not configured in the repository. | Enable GitHub secret scanning and push protection. |

The first tests to write, in order of value:

1. **Authorisation matrix.** For every route, assert the response for no token, a member, an admin of another gym, and an admin of the same gym. This one table-driven test would have caught S1, S2 and S5.
2. **Score calculation.** `apply_total_individual_score` and `apply_total_team_score` decide the competition result; test them with small fixed inputs.
3. **Heat and judge assignment.** After the refactor in B4, test each rule: time buffers, back-to-back limits and preferences.
4. **CrossFit data parsing.** Feed `process_cf_data` a recorded leaderboard response through the existing `entrant_list` and `scores_list` parameters.

## Proposed target architecture

The recommended design keeps the single-server, SQLite footprint and changes how requests are checked, where tenant settings come from, and how builds and backups are produced.

*Diagram: Target design: the same footprint with one guarded path into the API (target architecture · changes in green)*

The only new external pieces are a CI pipeline, which replaces laptop builds, and an object storage bucket for backups. Nothing here requires more servers, a different database or a rewrite of either application.

## How to make it truly multi-tenant

The goal is that adding a gym becomes one admin action with no code change, no rebuild and no deploy, and that one gym’s users can never read or change another gym’s private data. Today a gym is a hardcoded CrossFit affiliate ID repeated across nginx, the frontend bundle, static files and shell scripts, and the client tells the server which gym it is acting on.

| Aspect | Today | Target |
| --- | --- | --- |
| Tenant identity | `affiliate_id` integer, hardcoded in 5 places | A `tenant` row in the database, resolved from the hostname |
| Who decides the tenant | The browser sends `affiliate_id` on each call | The server derives it from the `Host` header and the token |
| Data isolation | By convention; 6 of 19 model files have no `affiliate_id` column | A `tenant_id` on every tenant-owned table, filtered automatically |
| Roles | One global `admin` flag in the Firebase token | Roles per tenant, plus a platform-level super admin |
| Onboarding a gym | Edit nginx, frontend config, manifest, icons, cron; rebuild; deploy | Create tenant in an admin screen; live in minutes |
| Hostnames | Six named `server` blocks and six certificates | Wildcard DNS and certificate; optional custom domains |

### Step 1. Create a tenant registry

Add a `tenant` table that is the single source of truth for which gyms exist.

- Columns: `id` (UUID), `slug` (the subdomain, unique), `crossfit_affiliate_id`, `name`, `status` (active, suspended, archived), `active_year`, `timezone`, `created_at`.
- Add a `tenant_domain` table (`hostname` unique, `tenant_id`, `is_primary`) so one gym can have both `cfmf.cfgames.site` and a custom domain.
- Keep the existing `affiliate_config` table for per-year rules, and link it to `tenant_id`.
- Seed six rows for the current gyms in the first Alembic migration.

### Step 2. Resolve the tenant on the server from the hostname

Add a FastAPI dependency, `current_tenant`, that every route uses.

1. Read the hostname from the `Host` header. nginx already forwards it with `proxy_set_header Host $host`.
2. Look it up in `tenant_domain`, with a short in-memory cache.
3. Return `404` for an unknown hostname and `403` for a suspended tenant.
4. Attach the tenant to `request.state` so logging and rate limiting can use it.

Unknown subdomains currently fall back to CFMF in the frontend. After this step they return a real `404`.

### Step 3. Stop accepting the tenant from the client

Remove `affiliate_id` from query strings, paths and request bodies across the API. Each route uses `current_tenant` instead.

- Public routes such as leaderboards read data for the tenant of the hostname.
- Authenticated routes also check that the token’s tenant matches the hostname’s tenant, and reject a mismatch with `403`.
- This removes finding S2 structurally: an admin of gym A calling gym B’s hostname is rejected before any handler runs.
- Regenerate the frontend API client; many generated functions lose a parameter.

### Step 4. Put a tenant key on every tenant-owned table

Add `tenant_id` as a non-null foreign key and include it in unique constraints.

- Six model files have no `affiliate_id` today and rely on `crossfit_id` and `year` to imply the gym: `athlete_prefs`, `attendance`, `heat_assignments`, `judge_availability`, `score` and `events`.
- `events` holds the CrossFit Open workouts, which are the same for every gym. Keep it global and mark it clearly as shared reference data.
- Change uniqueness from `(crossfit_id, year)` to `(tenant_id, crossfit_id, year)` on `athlete` and `score`, so an athlete who moves gyms between seasons does not collide.
- Backfill `tenant_id` from the existing `affiliate_id` values in the same migration.

### Step 5. Enforce isolation in one place, not in every query

Relying on each developer to add `.where(tenant_id == ...)` to every query will eventually miss one.

- Add a `TenantScoped` mixin to tenant-owned models.
- Register a SQLAlchemy `do_orm_execute` listener that applies `with_loader_criteria(TenantScoped, tenant_id == current)` to every `SELECT`.
- Set `tenant_id` automatically on insert from the request’s tenant.
- Provide one explicit escape hatch, `unscoped_session()`, for platform admin and background jobs, and log each use.

If the project later moves to PostgreSQL, row-level security policies can enforce the same rule inside the database.

### Step 6. Make roles tenant-scoped

Replace the single `admin` claim with a membership model.

- Add a `membership` table: `user_uid`, `tenant_id`, `role` (member, judge, admin, owner), `crossfit_id`.
- Keep `tenant_id` and `role` in Firebase custom claims for fast checks, but treat the table as the source of truth and re-sync claims when it changes.
- Give `super_admin` a real meaning on the server: platform staff who can act on any tenant, with every such action written to an audit log.
- An admin can grant or remove roles only inside their own tenant, and cannot remove the last owner.
- Optional: Google Cloud Identity Platform offers per-tenant user pools if gyms ever need separate sign-in methods. Confirm pricing and limits before choosing it.

### Step 7. Serve tenant settings to the frontend at startup

Add a public `GET /api/tenant/current` that returns the tenant’s name, slug, CrossFit affiliate ID, active year, branding and feature flags.

- Load it in an Angular app initializer before the first render, on the server and in the browser.
- Delete the `configs` map in `frontend/src/app/config/app.config.ts` and the hostname parsing in `AppConfigService`.
- Make the API base URL the relative path `/api`, so one build works on any hostname.
- Remove `siteUrl` and `prerenderApiBaseUrl` from `environment.prod.ts`.

### Step 8. Make the edge tenant-agnostic

- DNS: one wildcard record, `*.cfgames.site`.
- TLS: one wildcard certificate from Let’s Encrypt using a DNS-01 challenge. `scripts/sync-db.sh` mentions Cloudflare-proxied records, so the certbot Cloudflare DNS plugin is the likely fit.
- nginx: one `server` block with `server_name *.cfgames.site`. Unknown hosts still reach the backend, which returns `404`.
- Manifest and icons: serve `/manifest.webmanifest` and `/icons/*` from the backend per tenant instead of from static files chosen by nginx `location` rules.
- Custom domains, when needed: either Cloudflare for SaaS or a proxy with on-demand certificates such as Caddy, with the backend confirming the hostname is registered before a certificate is issued.

### Step 9. Build tenant onboarding and lifecycle

Replace the seven `init_*` shell scripts in `backend/` with one provisioning service.

1. A super admin enters the gym name, slug and CrossFit affiliate ID.
2. The service creates the tenant, its primary domain, the current year’s rules from a template, default heat setup and judges list.
3. It runs the first CrossFit leaderboard sync as a background job and shows progress.
4. It emails an invite link that makes the first user the tenant owner.

Also define suspend, archive, data export and delete, so a gym that leaves can take its data and be removed cleanly.

### Step 10. Make background work tenant-aware

- The scheduler loops over active tenants instead of one hardcoded affiliate ID.
- Record per tenant: last successful sync time, duration and error. The `cf_games_data` table already stores a timestamp per affiliate and year and can be extended.
- Stagger syncs and apply a per-tenant lock so one slow gym does not block the rest or trip the CrossFit API rate limit.
- Apply request rate limits per tenant so one busy gym cannot degrade the others.

### Step 11. Handle seasons per tenant

- Read the active year from the tenant, not from the build.
- Put the year in public URLs, for example `/2026/leaderboard`, with `/leaderboard` redirecting to the active year. Past seasons then stay browsable and linkable.
- Add a “start new season” action that copies last year’s rules and team names as a starting point.

### Step 12. Prove isolation with tests

Add a test suite that creates two tenants and asserts, for every route, that a member and an admin of tenant A receive `403` or `404` for tenant B’s data. Run it in CI. This is the acceptance test for the whole section.

### Suggested order and effort

| Stage | Steps | Effort (one developer) | Result |
| --- | --- | --- | --- |
| A | 1, 2, 7 | About 1 week | All six gyms load their own data from one build |
| B | 3, 6, 12 | About 2 weeks | Server-enforced isolation and per-tenant roles |
| C | 4, 5 | About 1 to 2 weeks | Isolation guaranteed at the data layer |
| D | 8, 9, 10, 11 | About 2 weeks | Self-service onboarding; no deploy to add a gym |

Stages A and B depend on Alembic migrations (finding D1) being in place first. Effort figures are rough estimates.

## How to make it customisable per tenant

The goal is that a gym admin can change how their site looks, which features it has and how points are awarded from a settings screen, without a developer. The foundation exists: `affiliate_config` already stores nine scoring weights and two feature switches per gym and year. It has no write route for admins, only one gym is seeded, and it holds nothing about branding or content.

| Layer | Examples | Today | Target storage |
| --- | --- | --- | --- |
| Branding | Name, logo, colours, hero image, font | One navy and gold theme for all; two static manifests | `tenant_branding` row, applied as CSS variables |
| Features | Scheduling, appreciation, judges, blog | Two flags, checked in the frontend only | Flags per tenant, enforced by the backend |
| Rules | Point weights, age categories, side-score types | Weights per gym and year; the rest hardcoded | `affiliate_config`, extended, per year |
| Content | Home posts, rules page, sponsors, labels | Home blog posts only | Markdown pages and a label map per tenant |
| Locale | Timezone, date format, language | Not modelled | Columns on `tenant` |

### Step 1. Separate the four kinds of setting

Keep them in separate tables or JSON columns because they change at different rates and are edited by different people.

- **Branding and locale** are per tenant and rarely change.
- **Features** are per tenant and may be switched per season.
- **Rules** are per tenant and year, and must not change silently once a season has scores.
- **Content** is per tenant and edited often.

Define each as a Pydantic schema with defaults, so a new tenant works with no settings at all and new options can be added without a migration for every gym.

### Step 2. Add admin read and write routes

- `GET` and `PATCH /api/tenant/settings/{branding|features|rules|content}`, restricted to the tenant’s admins.
- The `AffiliateConfigUpdate` schema already exists in the backend but no route uses it; wire it to the rules `PATCH`.
- Remove the `AFFILIATE_CONFIG_DEFAULTS` list in `affiliate_config/constants.py`, which hardcodes one gym’s values in source code, and replace it with a neutral template used at onboarding.
- Write every change to an audit table: who, when, old value, new value.

### Step 3. Make branding data-driven

The theme is already built on CSS custom properties (`--dt-brand-navy`, `--dt-brand-gold`, `--ion-color-primary` and their shade, tint and RGB variants in `frontend/src/theme/variables.scss`), so no restyling is needed.

1. Store per tenant: display name, short name, primary, secondary and accent colours, logo, hero image, optional display font, social links and contact details.
2. On startup, set the CSS variables on the document root from the tenant settings. Compute shade, tint and RGB values from each base colour in one helper.
3. Do this during server rendering as an inline `<style>` in the page head, so the first paint already has the right colours and there is no flash of the default theme.
4. Set `<meta name="theme-color">`, which is fixed to `#2b4c6f` in `index.html`, from the same values.
5. On save, check text contrast against WCAG AA (4.5 to 1) for light and dark mode, and reject or warn on failing combinations.

### Step 4. Generate the PWA manifest and icons per tenant

- Serve `/manifest.webmanifest` from the backend, built from the tenant’s name, short name, colours and icons. This replaces `cfmf.manifest.webmanifest` and `enduro.manifest.webmanifest`.
- Give each tenant a distinct manifest `id` so installed apps for two gyms do not collide on one phone.
- Accept one square logo upload and generate the 192 and 512 pixel icons and a favicon from it. Use PNG, and produce a separate maskable version with safe-zone padding; the current manifests declare one JPEG as both maskable and any, so logos can be cropped on Android.

### Step 5. Add managed asset storage

Logos, hero images and blog images need a home. `home_blog.image_link` currently accepts any URL.

- Add an upload route that validates type and size, resizes, and stores files under a per-tenant prefix in object storage or a mounted volume.
- Serve them with long cache lifetimes and content-hashed names.
- Restrict image links to this storage so a tenant cannot embed arbitrary third-party content.

### Step 6. Turn features into real switches

Today `use_scheduling` and `use_appreciation` only hide parts of the UI; the API routes stay available.

1. List the modules that a gym may not want: heat scheduling, judge management, appreciation voting, attendance points, side challenges, individual side scores, home blog, teams.
2. Add one flag per module and a signup mode (open, admin approval, invite only).
3. Add a backend dependency, `require_feature("appreciation")`, on each module’s router, returning `404` when the feature is off.
4. Build the frontend tab bar, Me menu and Admin menu from the flags returned by `/api/tenant/current`, and add a route guard so deep links to a disabled feature redirect home.

### Step 7. Move hardcoded rules into configuration

Several rules are constants in code and apply to every gym:

- Age category cutoffs (`MASTERS_AGE_CUTOFF = 55`, `OPEN_AGE_CUTOFF = 35`, `U18_AGE_CUTOFF = 17` in `affiliate_config/constants.py`).
- Side-score types, fixed to `side_challenge`, `spirit` and `social_media` in the route signature.
- Division labels (`RX`, `Scaled`) and the age category list in the athlete route.
- Judge time buffers and back-to-back limits inside the heat assignment service.

Move each into the per-year rules schema with the current values as defaults. For side scores, replace the three fixed columns with a list of named categories, each with a point value, so a gym can add its own.

### Step 8. Protect scores when rules change

Changing a point weight mid-season changes the leaderboard.

- Lock rules once the first event has scores, and require an explicit unlock with a confirmation that totals will be recalculated.
- Recalculate in a background job and show before and after totals to the admin before publishing.
- Keep each year’s rules immutable after the season is archived, so past results always reproduce.

### Step 9. Make wording and content editable

- Add a label map per tenant for terms that differ by gym: the competition name (the app says “Community Cup”), “team”, “appreciation”, event names.
- Add simple Markdown pages per tenant: rules, schedule, sponsors, FAQ. Render them with a sanitising renderer.
- Keep the existing home blog, and add publish dates and draft status.
- If gyms outside one language are expected, introduce Angular’s i18n or a runtime translation library before the label map grows.

### Step 10. Add timezone and locale

Heat times and appreciation windows are time-sensitive, and the repository’s crontab comments show the operator working in IST while the server runs in UTC.

- Store an IANA timezone per tenant.
- Store all timestamps in UTC with timezone-aware columns (finding B6), and convert at the edge for display and for “is voting open” checks.

### Step 11. Build the settings screen

Add a “Gym settings” area under Admin with one tab per layer.

- Branding tab with a live preview of the home page and the leaderboard card.
- Features tab with a switch per module and a short note on what each hides.
- Rules tab per year, showing the lock state from step 8.
- Content tab for pages and labels.

### Suggested order and effort

| Stage | Steps | Effort (one developer) | Result |
| --- | --- | --- | --- |
| A | 1, 2 | 2 to 3 days | Settings model and admin routes |
| B | 3, 4, 5 | About 1 week | Each gym has its own look and installable app |
| C | 6 | 3 to 4 days | Features that are really off when switched off |
| D | 7, 8 | About 1 week | Rules owned by the gym, with safe recalculation |
| E | 9, 10, 11 | About 1 to 2 weeks | Full self-service settings screen |

This section depends on steps 1, 2 and 7 of the multi-tenancy section. Effort figures are rough estimates.

## How to make it SEO optimised

The goal is that each gym’s public pages are indexed under that gym’s own name with current content, and that links shared in chat apps show the right title and image. Today every page on every subdomain has the title “CF Games”, no description, and HTML that was generated for one gym at build time.

| Area | Today | Effect |
| --- | --- | --- |
| Page title | Static `<title>CF Games</title>` in `index.html`; no route titles | Every page and gym looks identical in results |
| Description, Open Graph, canonical | None | No snippet control; bare links when shared |
| `robots.txt`, `sitemap.xml` | None in `frontend/public/` | Crawlers get no guidance; admin and auth URLs are crawlable |
| Rendering | Four routes prerendered at build time for `cfmf` only | Other gyms serve CFMF’s HTML; scores in HTML are as old as the last build |
| Unknown subdomains | Fall back to CFMF content | Duplicate content across hostnames |
| Unknown paths | Client-rendered catch-all returns `200` | Soft 404s |
| Structured data | None | No rich results for events or organisation |
| Mobile and accessibility | Viewport sets `maximum-scale=1.0, user-scalable=no` | Fails accessibility audits |
| Transport | nginx has no compression, HTTP/2 or asset caching rules | Slower first load than necessary |

### Step 1. Decide what should be indexed

- **Index:** home, leaderboards, team scores, individual scores, each event’s results page, blog posts and public content pages.
- **Do not index:** `/auth/**`, `/me/**`, `/admin/**` and `/api/**`.
- **Privacy decision needed:** individual scores publish athletes’ names and results to search engines. Offer a per-tenant setting, and consider a per-athlete opt-out that removes them from indexed pages.

### Step 2. Render public pages per tenant and per request

Build-time prerendering cannot serve many tenants with changing scores. Two workable options:

| Option | How | Trade-off |
| --- | --- | --- |
| A. Server rendering with a short cache (recommended) | Switch `outputMode` from `static` to `server`, run the existing `frontend/src/server.ts` Express handler in a small Node container, and let nginx cache its HTML per host and path for 1 to 5 minutes | Adds one container; always correct for every tenant |
| B. Per-tenant prerender after each sync | Rebuild static HTML for every tenant when scores refresh, into one directory per host | No Node runtime; build time grows with each gym and page |

For option A:

1. Inject the incoming request in the server-side app and read its hostname. `AppConfigService` currently forces the default tenant on the server.
2. Fetch `/api/tenant/current` and page data over the internal Docker network, not the public URL.
3. Mark public routes as `RenderMode.Server` in `app.routes.server.ts` and keep auth, me and admin as `RenderMode.Client`.
4. Add `withEventReplay()` to the existing `provideClientHydration()` so taps made before hydration are not lost.
5. Cache in nginx with `proxy_cache`, keyed on host and URI, and purge a tenant’s cache when its scores sync.

### Step 3. Give every page its own title and description

- Add a `title` to each public route and a custom `TitleStrategy` that appends the gym and season, for example “Leaderboard, 26.1 | CrossFit Enduro Community Cup 2026”.
- Set a meta description per page from real data, such as the number of athletes and the current leaders.
- Keep titles under about 60 characters and descriptions under about 155.
- Set `<html lang>` from the tenant’s locale.

### Step 4. Add canonical and social tags

- `<link rel="canonical">` using the tenant’s primary hostname. When a gym has a custom domain, redirect the subdomain to it with `301`.
- Open Graph and Twitter card tags: `og:title`, `og:description`, `og:url`, `og:site_name`, `og:image`.
- Use the tenant’s hero image or logo as the default share image at 1200 by 630 pixels. A generated image per leaderboard, showing the top three, is a worthwhile later addition because results are mostly shared in chat groups.

### Step 5. Make URLs stable and meaningful

- The app already has `leaderboard/:year/:ordinal` style routes. Put the season first, for example `/2026/leaderboard/1`, so each season forms a clean archive.
- Give teams a slug-based page (`/2026/teams/red-rhinos`) instead of a query-driven view.
- Serve real content at `/` or redirect it to `/home` with a server-side `301`; today the redirect happens in the browser.
- Keep past seasons online and linked from an archive page, so links earned in earlier years keep their value.

### Step 6. Return correct status codes

- Unknown paths return `404` from the server, with a helpful page.
- Unknown or suspended subdomains return `404`, not another gym’s content.
- Private routes send `X-Robots-Tag: noindex` from nginx as a second line of defence.

### Step 7. Generate `robots.txt` and `sitemap.xml` per hostname

- Serve both from the backend so they reflect each tenant.
- `robots.txt` disallows `/auth/`, `/me/`, `/admin/` and `/api/`, and points to the sitemap.
- `sitemap.xml` lists the home page, each season’s leaderboard and score pages, team pages and blog posts.
- Use the last score sync time, already stored in `cf_games_data.timestamp`, as `lastmod`.

### Step 8. Add structured data

Emit JSON-LD in the server-rendered HTML:

- `SportsOrganization` or `ExerciseGym` on the home page, with name, logo, URL, address and social profiles.
- `SportsEvent` for the season and for each weekly event, with dates, location and organiser.
- `BreadcrumbList` on nested pages.
- `Article` on blog posts.

This needs the address, city and social links added to tenant branding in the customisation section. Validate with Google’s Rich Results Test.

### Step 9. Improve load performance

Search ranking uses Core Web Vitals, and most visitors are on phones.

- nginx: enable HTTP/2, gzip or Brotli, and `Cache-Control: public, max-age=31536000, immutable` for hashed JS, CSS and image files. Keep `no-cache` for HTML only; today it is applied to everything under `/`.
- Fonts: self-host Bebas Neue and preload it, removing the render-blocking request to Google Fonts.
- Images: serve logos and hero images as WebP or AVIF with explicit width and height, through `NgOptimizedImage`, and mark the hero as priority.
- JavaScript: the initial bundle budget warns at 2 MB. Lower it step by step, and load Firebase Auth only when a visitor opens a sign-in or member page.
- Set a Lighthouse CI budget so regressions fail the build.

### Step 10. Fix mobile and accessibility signals

- Remove `maximum-scale=1.0, user-scalable=no` from the viewport tag.
- Make sure each public page has exactly one `<h1>` with the page subject; Ionic’s `ion-title` does not produce a heading element.
- Give every image alt text. The templates have 7 image tags and 3 `alt` attributes.
- Check colour contrast for each tenant’s palette, as in customisation step 3.

### Step 11. Keep the service worker out of the crawler’s way

- Crawlers do not run service workers, so server-rendered HTML is what they index. No change is needed for them.
- For returning visitors, confirm the service worker serves fresh HTML for public pages and does not pin an old shell with stale titles. The `ngsw-config.json` prefetch list includes `index.html` and `index.csr.html`; revisit it once rendering moves to the server.

### Step 12. Add local search signals

A gym’s audience is local, so local signals matter more than broad keywords.

- Show the gym’s name, city and address in the home page text and in structured data.
- Ask each gym to link to its competition site from its main website and Google Business Profile.
- Use the gym’s real name in titles, not only its abbreviation.

### Step 13. Measure

- Add `cfgames.site` as a domain property in Google Search Console, which covers every subdomain, and submit each sitemap.
- Track impressions, clicks and indexing coverage per hostname.
- Add privacy-friendly analytics with the tenant as a dimension, so each gym can see its own traffic.

### Suggested order and effort

| Stage | Steps | Effort (one developer) | Result |
| --- | --- | --- | --- |
| A | 3, 4, 10 | 2 to 3 days | Correct titles and share previews once HTML is per tenant |
| B | 2, 6 | About 1 week | Every gym serves its own current HTML with correct status codes |
| C | 5, 7, 8 | About 1 week | Clean URLs, sitemaps and rich results |
| D | 9, 11 | 3 to 5 days | Faster first load |
| E | 12, 13 | 1 to 2 days, then ongoing | Local visibility and measurement |

Stage B depends on the tenant settings endpoint in multi-tenancy step 7. Stage A can be built first but only pays off after stage B, because titles set in the browser are less reliably picked up by link previews. Effort figures are rough estimates.

## Prioritised roadmap

The order below closes the exploitable gaps first, then makes every gym work, then adds the safety net that lets larger refactors proceed. Effort figures are rough estimates for one developer familiar with the code: S is under a day, M is one to three days, L is about a week.

| Phase | Improvement | Findings | Effort | Why now |
| --- | --- | --- | --- | --- |
| 1. Close the gaps | Enforce the API key; fail startup on default secrets | S1, S6 | S | Removes unauthenticated access to destructive routes |
| 1. Close the gaps | Stop publishing port 8000 | S4 | S | One-line change; removes the plain-HTTP path |
| 1. Close the gaps | Scope admin routes to the caller’s affiliate | S2 | M | Isolates the six gyms from each other |
| 1. Close the gaps | Validate signup against the athlete table; rate-limit it | S3 | M | Stops impersonation of unclaimed athletes |
| 2. Make every gym work | Serve tenant config from the backend by hostname | M1, M3 | M | Brings the four unconfigured gyms online |
| 2. Make every gym work | Refresh all affiliates on a schedule; fix cron environment | M4 | S | Keeps every leaderboard current |
| 2. Make every gym work | Tenant-neutral prerender or per-tenant builds | M2 | M | Ends the flash of the wrong gym |
| 3. Protect the data | Safe SQLite backups, rotation, off-server copy | D2 | S | Protects a season’s results |
| 3. Protect the data | Alembic migrations; remove `RESET_DB` | D1 | M | Needed before any schema change |
| 3. Protect the data | Build-then-swap deploys, health checks, uptime alerts | D3, D4 | S | Ends deploy downtime and silent failures |
| 4. Add the safety net | CI with lint, type-check and build | Testing | S | Cheap; catches breakage on every pull request |
| 4. Add the safety net | Authorisation matrix and score calculation tests | Testing | M | Locks in phases 1 and 2 |
| 5. Improve the code | Threadpool Firebase calls; global error handler | B1, B3 | S | Removes request stalls and blind failures |
| 5. Improve the code | Bulk upserts and background job for score sync | B2 | M | Faster, timeout-proof refresh |
| 5. Improve the code | Split heat assignment rules into tested pure functions | B4 | L | Makes the hardest logic safe to change |
| 5. Improve the code | Break up `manage-heats`; finish `rxResource` migration | F1, F2 | L | Lowers the cost of every later UI change |
| 6. Polish | Single nginx server block, security headers, offline data, tooling cleanup | M5, S6, F4, F5, B6 | M | Housekeeping once the above is stable |

Phases 1 and 3 are independent and can run in parallel. Phase 4 should land before phase 5, because the refactors in phase 5 are only safe with tests in place.

## Scope and limits of this analysis

- Source: static reading of the `main` branch at commit `592c29c`. Nothing was executed, deployed or changed.
- Not verified: behaviour of the live site, Firebase project settings, server firewall rules, and whether a firewall already blocks port 8000.
- Not reviewed line by line: the generated API client, page templates and styles, and the full body of every service module. Findings in those areas come from structure, size and targeted searches.
