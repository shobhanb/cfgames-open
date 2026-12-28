# CF Games Open: master plan

Written 24 Dec 2026 against `main` at `81374b2`. Planning changed no application code.

**Know these five things first**

- **Next deploy:** `main` now picks each gym's certificate with a variable in `nginx/nginx.conf`. nginx then reads certificates as its own unprivileged user, which normally cannot open Let's Encrypt files. HTTPS could fail on every gym after the next deploy. Do step H-0 in section 8 first, whether or not you build the demo.
- **Hosting:** none of the six gym hostnames has a DNS record today. The droplet address used as an example in `scripts/sync-db.sh` is currently serving the sibling app, Deccan Throwdown. Gate G0 covers this.
- **Push:** Google has deprecated the FCM registration tokens that this repo's Firebase SDK uses. Workstream 3 therefore starts with a library upgrade.
- **Auto Assign:** if the source team is also sent as a target, the API loops forever. The page prevents it, but the API does not.
- **Groundwork:** one backend test fails on `main`, and the README's API client command would break the frontend. Four small P0 tickets come first.

---

## 1. How to use this plan

1. Read the gates in section 9. Each has a default, so only act on the ones you disagree with.
2. Run tickets in the order in section 8: one ticket, one model session, one branch.
3. For each ticket, paste the block from section 2, then the ticket block from section 10. The model needs nothing else.
4. Give the finished diff to a different model with the verifier prompt (10.G).
5. You do all merges, deploys, DNS, certificates and Firebase console work. Models never do.

Ticket IDs: `P0` is groundwork, `W1` to `W4` are the workstreams, and `H` is a human step.

---

## 2. Shared executor briefing (always prepend this to every lower-model prompt)

````text
SHARED BRIEFING. Applies to every ticket.

You are implementing ONE ticket in the CF Games Open repo. Do only what that ticket says.

SCOPE
- Edit only files under "May edit". Read every file under "Read first" before you edit.
- No drive-by refactors, renames, reformatting, dependency changes or restyling. If you see another problem, put it in your report.
- Do not push, merge, deploy, SSH anywhere, or open a Firebase or Cloudflare console.

WHAT THE APP IS
- A PWA for CrossFit gyms running a "Community Cup" during the Open. Each gym has a subdomain of cfgames.site.
- frontend/: Angular 22 standalone components, Ionic 9 in iOS mode, signals. Every route renders in the browser.
- backend/: FastAPI, SQLAlchemy 2 async, Pydantic 2, one SQLite file, one server process. Each feature is a folder in backend/app with models.py, schemas.py, service.py and views.py.
- Sign-in is Firebase Auth. The ID token carries crossfit_id, affiliate_id, affiliate_name, admin and super_admin. The API verifies the token and also needs a row for that uid in the firebase_user table.
- nginx serves the built frontend and proxies /api/ to the backend, dropping the /api part.
- Do not introduce another framework, database, state library or service.

TENANT RULES
- A gym is an affiliate_id. The gym list is the affiliate_tenant table (backend/app/affiliate_config/tenants.py). The frontend reads its gym from AppConfigService (affiliateId, year). Never hardcode either.
- Every query and write of gym data filters on affiliate_id, and on year where the table has one.
- Admin routes use admin_user_dependency. It compares the caller's gym with every affiliate_id in the path, query or JSON body. A route that names only another record's ID is NOT checked unless backend/app/firebase_auth/affiliate_scope.py has a branch for it. So always put affiliate_id in the request.
- Member routes use verified_user_dependency. Take crossfit_id and affiliate_id from that user, never from the request.
- Every route must be listed in backend/tests/test_authorization.py, which then tries it as every kind of caller.

BACKEND RULES
- Services call flush(), never commit(). The request commits once at the end.
- firebase_admin calls block, so wrap them in run_in_threadpool.
- Errors people should read are HTTPExceptions with a plain string detail, made with the helpers in backend/app/exceptions.py. The frontend prints `detail`, so a Pydantic error list appears as "[object Object]".
- New tables are created at startup by create_all. Existing tables are never altered. Never add, rename or remove a column on an existing table.
- Model class names become table names by splitting at capitals, so avoid acronyms (FCMThing becomes f_c_m_thing).

FRONTEND RULES
- Copy the style of the nearest existing page. New components are standalone and OnPush, with signals, input() and output(). Use ToastService for messages and AlertService for confirmation.
- frontend/src/app/api/ is generated. Never edit it by hand. Run `npm run api:generate` in frontend/ (added by ticket P0-2).
- frontend/.gitignore hides new files under frontend/public/. backend/.gitignore hides *.json, *.csv and *.db. If your ticket adds such a file on purpose, say in your report that it needs `git add -f`.

DATA SAFETY
- backend/database.db holds real members' data. Never open it, print it or write to it. The same goes for other *.db and *.csv files in backend/.
- Never read or print backend/.env, backend/firebase_service_account_key.json or frontend/.vscode/sftp.json.
- Tests use the in-memory database in backend/tests/support. To run the API by hand, use your own file: DB_URL=sqlite+aiosqlite:///qa.db
- Never run scripts/sync-db.sh, scripts/deploy.sh or scripts/init-ssl.sh.

CHECKS
- backend/:  uv run pytest -q
- backend/:  uv run ruff check <files you changed>
- frontend/: npx ngc -p tsconfig.app.json --noEmit
- frontend/: npx ng test --configuration ci --browsers=ChromeHeadless --watch=false
             (add --include='src/app/some/path/**/*.spec.ts' while working)
- frontend/: npx ng lint
State before any ticket: backend 459 pass and 1 fails (P0-1 fixes it); frontend 144 pass; ruff reports 32 findings in app/; ng lint reports 13 errors and 2 warnings. Do not fix old findings in files your ticket does not name. Do not add new ones.
Add or update tests for what you change. If you cannot, say why in your report.

STOP AND ASK, changing nothing more, if:
- the code does not match what the ticket describes;
- you need a file that is not under "May edit";
- a check fails for a reason outside your ticket;
- you would have to guess about behaviour, security or data.
Say what you found, the options, and which one you would pick.

REPORT (at most 25 lines)
1. Files changed, one line each. 2. What now behaves differently. 3. Each check you ran and its result. 4. Anything left undone, risks, and other problems you noticed.
````

---

## 3. Architecture snapshot the executors must not rediscover from scratch

### 3.1 Your known facts, checked

| # | Topic | Result |
|---|---|---|
| 1 | Tenants | Six exist: `cfmf`, `enduro`, `itcf`, `9one`, `kaali`, `blackfire`. They live in the `affiliate_tenant` table, seeded at startup from `TENANT_DEFAULTS` in `tenants.py`. The frontend has a fallback for each in `configs`. There is no `demo`. In the local database copy, only cfmf has athletes. |
| 2 | Team names | Correct. They are the distinct `Athlete.team_name` values for a gym and year. |
| 3 | Auto Assign | Correct. The backend also has no checks on target names (section 4). |
| 4 | Availability | Correct. Neither athlete nor judge answers belong to a weekend. They persist until changed, although both screens say "this weekend". |
| 5 | FCM | Correct, nothing exists here. The installed SDK (`@angular/fire` 20, `firebase` 11) offers only the deprecated tokens. |
| 6 | Auth | Correct. The API also needs a `firebase_user` row, and `super_admin` is now enforced on the server. |
| 7 | Deploy | Correct for the scripts. Live DNS does not match (section 12). |

### 3.2 Where things live

| Area | Files |
|---|---|
| Gym lookup | `backend/app/affiliate_config/tenants.py` and `views.py` (`GET /affiliate_config/by-host`), `frontend/src/app/services/app-config.service.ts` |
| Access rules | `backend/app/firebase_auth/dependencies.py`, `affiliate_scope.py`, `backend/tests/test_authorization.py` |
| Teams | `backend/app/athlete/service.py`, `frontend/src/app/pages/admin/{auto-assign,edit,rename}-teams/` |
| Athlete preferences | `backend/app/athlete_prefs/`, `frontend/src/app/pages/me/schedule/`, `pages/admin/schedule-pref/` |
| Judge availability | `backend/app/judge_availability/`, `pages/me/judge-availability/`, `pages/admin/judge-availability-override/` |
| Heats | `backend/app/heats/`, `heats_setup/`, `heat_assignments/` (rules in `rules/`), `pages/admin/heats/`, `pages/admin/manage-heats/` |
| Startup and settings | `backend/app/main.py`, `settings.py`, `database/core.py` |
| Test helpers | `backend/tests/support/`, `frontend/src/app/testing/` |

### 3.3 Behaviour you cannot see from one file

- **Guards run too early.** `userGuard`, `adminGuard` and `judgeUserGuard` check signals before Firebase has restored the session. Opening `/me/...` or `/admin/...` cold always lands on `/home`. Push links need this fixed (W3-2).
- **"NA" is not a cut-off.** The assigner skips "NA" and keeps using the choices below it. "NA" only means unavailable when it is first.
- **Omitting a slot works.** An athlete is never placed in a slot missing from their list.
- **No judge answer means available.** This is the default in `is_judge_available`.
- **Some team names never score.** `IGNORE_TEAMS` lists "Admin", "Coaches", "Other", "zz" and "Short-put Bai-kar".
- **Dashboards hide a leading number.** `TeamNamePipe` turns "1. Red" into "Red".
- **Renaming a team orphans its side scores.** `rename_db_team_names` updates athletes only. This is an existing bug and out of scope here.
- **The nightly refresh follows the tenant table.** `backend/cf_games_refresh` calls CrossFit for every gym the production API lists.
- **The backend image contains secrets.** `backend/.dockerignore` excludes only `.venv/`, so `database.db`, `.env` and the Firebase key are copied in at build time (P0-3).
- **`nginx -t` does not check certificates.** Their paths use `$ssl_cert_host`, so nginx opens them on each connection, not at startup (H-0).

### 3.4 Outdated documents

- `README.md` and `UPGRADE_NOTES.md` say public pages are prerendered. `app.routes.server.ts` now renders every route in the browser.
- The architecture analysis describes commit `592c29c`. The API key check, gym-scoped admins, the tenant lookup and backend tests have all landed since.

---

## 4. Workstream 1 — Auto Assign Teams to empty target teams

**Current behaviour**
- `AutoAssignTeamsPage` offers only existing teams (`toTeamsList`). If everyone is in one team, there is nothing to pick.
- `random_assign_db_athletes` treats a missing team as size 0, so it already fills new teams evenly.
- I ran the backend's edge cases in memory:

| Input | Result today |
|---|---|
| Source team also listed as a target | Never finishes |
| No targets | `ValueError`, returned as a 500 |
| `"red "` and `"Red"` | Two separate teams |
| Three new teams, two athletes | The third team does not exist afterwards |
| Athlete in an age category missing from the rules | Silently left in the source team |

**Target behaviour:** the admin picks a source team, types new team names, optionally adds existing teams, confirms, and sees the totals per team.

**Non-goals:** a Team table, undo, changes to the balancing algorithm, fixing rename or side scores.

**Recommended design:** new names are typed on the page and sent in the existing `assign_to_team_names` field. A team comes into existence when its first athlete is written.

| Rejected option | Why |
|---|---|
| Teams table | Rename, manual edit, side scores and leaderboards all use the text name. A second list would drift from it. An empty registered team could also be given side scores that silently vanish, because they attach to a member's score row. |
| Draft list in local storage | Adds state on one device for a one-minute task. |
| Placeholder athlete | Would pollute leaderboards, scores and CrossFit data. |

**Effect on neighbouring features:** none need changes. `GET /athlete/team_names`, rename, manual edit and score pages see the new team as soon as it has an athlete.

**Name rules**
- Trim and collapse spaces.
- Compare names as the leaderboard shows them: no leading number, any case.
- Refuse near-duplicates, the source team, blank names and names over 60 characters.
- Do not split on commas, because real team names contain them.
- Warn, but do not block, on names that never score.

**Files:** `backend/app/athlete/service.py`, new `team_names.py`, `backend/app/exceptions.py`, backend tests, and the `auto-assign-teams` folder.

**API or schema changes:** none, so the client is not regenerated. Bad names now return 400 or 409 with readable text.

**Data migration:** none.

**Security:** unchanged. `affiliate_id` is in the body, so the existing gym check applies.

**Must not change:** category-balanced random assignment, judges spread first, gym and year isolation.

**Test plan:** backend tests for every name rule and for unchanged balancing (W1-1); frontend specs for the rules and the page (W1-2, W1-3).

**Manual QA (human, on a throwaway copy)**
1. In `backend/`: `cp database.db qa.db`, then `DB_URL=sqlite+aiosqlite:///qa.db uv run fastapi run app/main.py --port 8000`.
2. Run `npm start` in `frontend/`, sign in as a CFMF admin, and open Auto Assign Teams.
3. Choose "Other" as the source. Nobody is in "Independent" in the current copy.
4. Add "9. QA Red" and "10. QA Blue, Second". Assign, and expect totals of 4 and 3.
5. Try "qa red", the source name, and spaces only. Each is refused with a clear message.
6. Check that both teams appear in Rename Teams and in the side score picker. Delete `qa.db`.

**Risks and rollback:** the code reverts cleanly, but an assignment has no undo. Back up the database before using it on a live season.

| Ticket | Goal | Depends on |
|---|---|---|
| W1-1 | Backend name checks | P0-1 |
| W1-2 | Same rules as pure frontend functions | none |
| W1-3 | Page changes | W1-1, W1-2 |

**Human approval:** G1.

---

## 5. Workstream 2 — Calendar availability for athletes and judges (UI discovery first)

**Current behaviour**

| | Athletes | Judges |
|---|---|---|
| Screen | `/me/schedule`: drag to rank 8 entries | `/me/judge-availability`: 20 checkboxes |
| Values | `TIME_PREFS`: Fri, Sat, Sun, Mon × AM/PM, plus "NA" | `JUDGE_TIMESLOTS`: "Fri 7AM" to "Mon 6PM" |
| Storage | `athlete_time_pref`: person, rank, slot | `judge_availability`: judge, slot, yes/no |
| Saving | Replaces the whole list | One request per checkbox, so "Select All" sends up to 20 |
| Used by | Slot must equal the heat's `short_name`, ignoring case | Hour in which the heat starts |
| Admin screen | `/admin/schedule-override` | `/admin/judge-availability-override` |

**Findings the discovery must address** (counts from the local copy, no personal data)
- 37 of 246 athletes placed "NA" somewhere in the middle. They probably meant "nothing below this works", but the assigner ignores it.
- "Fri AM" is not in the default heat setup, yet the 2026 season had such heats. Keep it.
- A 2026 heat started at Mon 6AM, and the default setup creates Mon 9AM heats. Neither hour has a checkbox, so every judge counted as free.
- The preference API accepts any text, and a duplicate slot causes a 500.
- Heat times have no timezone and mean local gym time. Any conversion would shift them.

**Target behaviour:** a calendar-style option for both groups, decided by you after Phase A.

**Non-goals:** changes to heat assignment rules, unless you approve one in the decision memo.

**Phase A: discovery only.** It writes documents in `docs/discovery/calendar-availability/` and no application code.
- **Option A, weekend board (starting recommendation):** four day columns and AM/PM rows. Athletes tap cells in order of preference. Judges tap hours inside each cell.
- **Option B, day tabs:** one day at a time, with "Prefer / Can / Can't" per slot.
- **Option C, month calendar:** real dates across all three weekends using `ion-datetime`.

| Data model | Meaning | Recommendation |
|---|---|---|
| `KEEP_SLOTS` | Same rows as today. Dates on screen are labels only. | First release: no migration and no change to assignment |
| `PER_WEEKEND` | New override tables keyed by event, falling back to today's rows | Next step, if weekends need different answers |
| `REAL_TIMES` | Start and end times | Reject: heats are matched by name and hour |

**Phase B: implementation. BLOCKED** until `DECISION.md` says `STATUS: APPROVED`. Its tickets assume option A with `KEEP_SLOTS`. If you choose otherwise, have them rewritten first.

**Files likely to change in Phase B:** the two availability backend folders, a new `frontend/src/app/shared/weekend-board/`, and the four screens above.

**API changes in Phase B:** one-request saves for judges, and validation of the athlete preference list (W2-B1). With `KEEP_SLOTS` there is no migration.

**Security:** saving for another judge must carry `affiliate_id` in the path (see the briefing).

**Test plan and QA:** Phase B keeps every existing assignment test green, including the 88 recorded weekends. By hand, check a 360 px phone, keyboard use, a screen reader, and a device set to another timezone.

**Risks and rollback:** the main risk is people believing a dated board is date-specific. The board must say "Applies every weekend until you change it". With `KEEP_SLOTS`, rollback means restoring the old screens, since the data is unchanged.

| Ticket | Goal | Depends on |
|---|---|---|
| W2-A1 | Current-state document | none |
| W2-A2 | Three options with wireframes | W2-A1 |
| W2-A3 | Mapping, data model, decision memo | W2-A2 |
| W2-B1 to B5 | Backend save, board component, athlete, judge and admin screens | Your approval |

**Human approval:** G2.

---

## 6. Workstream 3 — Firebase Cloud Messaging for PWA push

**Current behaviour:** no push code. `ngsw-worker.js` is registered in `browserAppConfig`, in production builds only.

**Target behaviour:** a member opts in on `/me`, gets one notification per real event, and tapping it opens the right page.

**Non-goals for v1:** scheduled reminders, free-text broadcasts, badges, email.

### Identifier: installation IDs, not tokens
Google's [migration guide](https://firebase.google.com/docs/cloud-messaging/migrate/tokens-to-fids) deprecates registration tokens in favour of Firebase installation IDs. On the web this needs `firebase` 12.14 or later. The backend's `firebase-admin` 7.7 already supports it.

W3-1 upgrades to `@angular/fire` 22 and `firebase` 12.19. In a temporary copy, the app and its specs type-checked with those versions. I did not run the production build or unit tests with them.

### Service worker: keep one
The Firebase SDK looks for `firebase-messaging-sw.js` only when it is not given a worker. We always pass the Angular one.

| Option | Verdict |
|---|---|
| **Angular's worker only** | **Recommended.** It shows exactly one notification whether or not the app is open, and handles the tap itself. |
| Thin wrapper around Angular's worker | Fallback (W3-7F) if the device test fails. |
| Separate `firebase-messaging-sw.js` at its own scope (SDK default) | Rejected. While the app is open it shows no notification, and [Apple says](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) Safari then revokes permission. A tap only focuses the app without opening the page. |
| Combined Firebase and Angular worker | Rejected. The sibling app did this and had to fix triple notifications (`a2472fc`). It also shows no system notification while the app is open. |

### Notifications in v1

| Notification | Trigger | Who | Opens |
|---|---|---|---|
| Heats published | New button on Manage Heats | Athletes and judges in published heats | `/me/my-heats?ordinal=N` |
| Voting open | Prompt after enabling a form | Members who have not voted | `/me/appreciation` |
| Test | Button on `/me` | That device only | `/me` |

Publishing sends one request per heat and admins toggle it while editing, so sending automatically would spam people. An explicit button avoids that. Pressing it twice notifies only people whose times changed.

**Later:** heat reminders (need a scheduler and gym timezones), schedule preference reminders, blog posts, custom messages.

### Design
- **Tables:** `push_device` (installation ID, uid, CrossFit ID, gym, last seen) and `notification_receipt` (who was told what).
- **Routes:** `PUT` and `DELETE /notifications/devices`, `POST /notifications/test`, `/heats-published`, `/appreciation-open`.
- **Permission:** asked only after a tap on `/me`, never on first load.
- **Refresh:** the app registers again when a signed-in member opens it. The SDK contacts Google at most weekly.
- **Sign-out:** the device is removed before Firebase signs out.
- **Dead devices:** deleted when Google reports them as unregistered, and for no other error.
- **Off switch:** `NOTIFICATIONS_ENABLED`, false by default.

### Platform limits
- iPhone and iPad need iOS 16.4 or later and the app on the Home Screen. The card explains this.
- Each gym host is a separate app with its own permission.
- `ng serve` has no worker, so the card says notifications are unavailable. To test locally, run `npm run build`, then `npx serve -s www -l 4200`.
- Messaging loads only in the browser, so the server bundle is unaffected.

**Files:** `frontend/package.json`, `auth.service.ts`, `guards/`, new `push-notification.service.ts`, `me-tab`, `event-actions`, `my-heats`, new `backend/app/notifications/`, `settings.py`, `main.py`.

**Data migration:** none. Both tables are new, so they are created at startup.

**Security**
- Device rows take the user and gym from the token.
- Admin sends carry `affiliate_id`, so an admin reaches only their own gym.
- The public Web Push key is safe to commit. The private key never leaves the Firebase console.

**Test plan:** backend tests with the sender patched, so nothing contacts Google; frontend specs with a fake SDK; then the device test below, which is also the manual QA script.

**H-3.1 Console setup (human, project `cfgames-21159`)**
1. Project settings, Cloud Messaging: confirm the FCM API (V1) is enabled.
2. Web Push certificates: generate a key pair and copy only the public key into W3-5.
3. Google Cloud, APIs: confirm the FCM Registration API and Firebase Installations API are enabled.
4. If the browser API key has website or API restrictions, allow the gym hosts and those two APIs.
5. IAM: confirm the backend's service account can send messages.
6. Authentication settings: keep authorized domains in line with your live hosts.

**H-3.2 Device test (human gate).** Run it on the demo site after W4-11.

| Check | iPhone, installed | Android, installed | Desktop Chrome |
|---|---|---|---|
| App closed: one notification with the right icon | | | |
| App open: one notification | | | |
| Five in a row while open, then one while closed still arrives | | | |
| Tap with app closed, and with app open: correct page | | | |
| After sign-out: nothing arrives | | | |

All pass: continue to W3-8. Any fail: run W3-7F and repeat.

**Risks and rollback:** the upgrade touches sign-in for every gym, so W3-1 ships alone. To stop push, set `NOTIFICATIONS_ENABLED=false` and restart the backend. The new tables can stay.

| Ticket | Goal | Depends on |
|---|---|---|
| W3-1 | Upgrade AngularFire | P0-4 |
| W3-2 | Guards wait for sign-in | none |
| W3-3 | Device table and routes | P0-1 |
| W3-4 | Sender and test route | W3-3 |
| W3-5 | Frontend push service | P0-2, W3-1, W3-2, W3-4 |
| W3-6 | Card on `/me` | W3-5 |
| W3-7F | Wrapper worker, only if H-3.2 fails | H-3.2 |
| W3-8, W3-9 | Heats: backend, then button | H-3.2, W4-1 |
| W3-10, W3-11 | Voting: backend, then prompt | W3-8 |

**Human approval:** G3a to G3d.

---

## 7. Workstream 4 — Demo app at demo.cfgames.site

**Current behaviour:** an unknown subdomain gets "Unknown gym". There is no demo data or demo sign-in.

**Target behaviour:** a visitor to [demo.cfgames.site](https://demo.cfgames.site) taps "Explore as an athlete" or "Explore as an admin" and uses the real app with invented people.

**Non-goals:** private sandboxes per visitor, demo sign-up, real CrossFit data.

### Recommended: a separate stack behind the same nginx

| | Separate container, database and Firebase project (recommended) | Seventh tenant in the gym stack (rejected) |
|---|---|---|
| Gym data | The demo cannot open the gym database | A public login could read other gyms' judges and availability, because those member routes are not limited by gym |
| Reset | Empty and refill the demo's own file | Delete by ID range from live tables, several of which have no gym column |
| CrossFit refresh | Not in the gym tenant table | The nightly job would call CrossFit with a made-up gym ID |
| Cost | One more small container and a free Firebase project | Less setup |

- **Gym ID:** `99000001`. People start at `99000100`; the highest real CrossFit ID in the local copy is about 3 million.
- **Database:** `demo/data/demo.db` on the server. The app refuses demo mode if the file name does not start with `demo`.
- **Compose:** a separate project in `docker-compose.demo.yaml`, so production commands never touch it.
- **nginx:** the demo has its own server block and is looked up on each request. If it is down, the gym sites still start.
- **Branding:** the manifest name comes from the demo tenant row. Icons use the existing `common` fallback.

### Sign-in
`POST /demo/session` creates or repairs one of two fixed Firebase users and returns a Firebase custom token. From there everything is normal: real tokens, real claims, the same API checks.

Why no published password: any signed-in visitor could change it or delete the account. Repairing the user on each sign-in fixes such tampering.

Security boundaries:
- The route returns 404 unless `DEMO_MODE` is on.
- It can only issue the two fixed users. Neither is a super admin.
- Their tokens belong to the demo Firebase project, so the gym API rejects them.

### Seed
Dates are relative to today, so there is always a current weekend.
- 96 athletes this season and 60 last season: four teams, plus 24 unassigned so Auto Assign can be shown.
- Three events: two scored, and one this week with Friday and Saturday heats published.
- Judges and availability, preferences, attendance, side scores, votes and comments, three blog posts, about 40 users.
- The demo athlete is also a judge. The demo admin is also an athlete, because the app expects one.

### Safety rails
- Sign-up, admin rights, user deletion and all maintenance routes are refused in demo mode.
- CrossFit is never called. The refresh button recalculates scores from existing data.
- Blog links must stay on the same site.
- Push goes only to the device asking for a test. Admin sends are simulated.
- Home page stickers are photos of real members, so they are hidden.

### Reset
Data returns to the seed after 20 minutes without changes, or at most 2 hours after the last reset. The operator can also run one command. Visitors cannot reset it.

### Route inventory

| Routes | Status |
|---|---|
| `/home`, `/leaderboard`, `/leaderboard/:year/:ordinal`, `/team-scores`, `/team-scores/:year/:ordinal`, `/team-scores/team-info`, `/individual-scores`, `/individual-scores/:year/:ordinal` | Ready |
| `/me`, `/me/my-scores`, `/me/appreciation`, `/me/appreciation/:year/:ordinal`, `/me/appreciation-text`, `/me/schedule`, `/me/my-heats`, `/me/all-heats`, `/me/judge-availability` | Ready |
| `/admin`, `/admin/edit-teams`, `/admin/rename-teams`, `/admin/judges`, `/admin/judge-availability-override`, `/admin/heats`, `/admin/manage-heats`, `/admin/preferred-athletes`, `/admin/schedule-override` | Ready |
| `/admin/appreciation-status`, `/admin/appreciation-results`, `/admin/appreciation-results/:year/:ordinal`, `/admin/appreciation-results/:year/:ordinal/:crossfitId`, `/admin/individual-side-scores`, `/admin/attendance`, `/admin/side-scores` | Ready |
| `/admin/auto-assign-teams` | Ready; new empty teams need W1 |
| `/admin/cf-events` | Limited: saving needs a super admin, as on gym sites |
| `/admin/cfdata-refresh` | Limited: simulated |
| `/admin/users` | Limited: changing or deleting users is refused |
| `/admin/blog` | Limited: same-site links only |
| `/auth/login` | Ready: two buttons replace the form |
| `/auth/signup`, `/auth/forgot-password` | Off: they create accounts and send real email |

**Files:** new `backend/app/demo/`, `main.py`, `settings.py`, `tenants.py`, `firebase_auth/`, `cf_games/`, `home_blog/views.py`, frontend config, login and toolbar, `nginx/nginx.conf`, new `docker-compose.demo.yaml`, `scripts/deploy.sh`.

**API changes:** new `POST /demo/session`, and `is_demo` in the by-host response. No column changes.

**Test plan:** backend tests cover the guard, seed, reset checks and session route. W4-12 is the manual QA script.

### Human steps

**H-4.1 Firebase**
1. Create a project such as `cfgames-demo`.
2. Authentication: enable Email/Password. Under Settings, User actions, turn off sign-up and user-initiated delete.
3. Add `demo.cfgames.site` as an authorized domain.
4. Add a web app and paste its config into W4-7.
5. Generate a service account key. Save it only as `demo/firebase_service_account_key.json`, locally and on the server.
6. Generate a Web Push key pair for W4-11.

**H-4.2 Go live** (after W4-10 merges, G0 is settled and H-0 is done)
1. On the server, in the repo folder, run `git pull --ff-only origin main`. Running containers keep using the old files.
2. Test the new config before anything loads it: `docker compose run --rm --no-deps nginx nginx -t`. If it fails, run `git checkout ORIG_HEAD -- nginx/nginx.conf` and stop.
3. Deploy as usual, then run `docker compose restart nginx`. A deploy that does not rebuild the frontend keeps the old config.
4. Open every live gym site over HTTPS before continuing.
5. Create `demo/.env` from `demo/.env.example` and add the Firebase key file.
6. Run `docker compose -f docker-compose.demo.yaml up -d`.
7. In Cloudflare, add an A record for `demo`, proxied like the gym hosts.
8. Issue the certificate with nginx running: `docker compose run --rm certbot certonly --webroot --webroot-path /var/www/certbot -d demo.cfgames.site`. If validation fails, make the record DNS-only until it succeeds.
9. Repeat H-0 for `demo.cfgames.site`, so nginx can read the new key.
10. **Never use `scripts/init-ssl.sh` for this.** It stops every site and leaves nginx on its HTTP-only setup config.
11. Run W4-12.

**Stages:** first the demo with today's features, then W1, then push, then the calendar.

**Risks and rollback:** visitors can post text others will see until the next reset. To remove the demo, run `docker compose -f docker-compose.demo.yaml down` and delete the DNS record.

| Ticket | Goal | Depends on |
|---|---|---|
| W4-1 | Demo settings and tenant | P0-1 |
| W4-2 | Block outside effects | W4-1 |
| W4-3, W4-4 | Seed: scores, then weekend | W4-2 |
| W4-5 | Reset | W4-4 |
| W4-6 | Session route | W4-5 |
| W4-7 | Frontend demo config | P0-2, P0-4, W4-6, H-4.1 |
| W4-8 | Demo sign-in screen | W3-2, W4-7 |
| W4-9 | Demo chip, no stickers | W4-8 |
| W4-10 | Server files and runbook | P0-3, W4-5 |
| W4-11 | Push key for the demo | W3-6, H-4.2 |
| W4-12 | Route-by-route check | H-4.2 |

**Human approval:** G4a to G4d.

---

## 8. Cross-workstream sequencing, parallelism, and conflict rules

### H-0 Let nginx read the certificates (human, before the next deploy of `main`)

Until 21 Dec, each gym had fixed certificate paths, which nginx opens as root at startup. `main` now uses a variable path, which nginx opens later as its unprivileged user. Let's Encrypt normally lets only root read those files. I confirmed this from nginx reports with the same setup, not by running it on your server.

1. On the server, in the repo folder:

   ```bash
   docker compose run --rm --no-deps --user nginx --entrypoint cat nginx \
     /etc/letsencrypt/live/cfmf.cfgames.site/privkey.pem > /dev/null && echo readable
   ```

2. If it does not print `readable`, give nginx's group (101 in the official image) read access:

   ```bash
   chgrp 101 certbot/conf/live certbot/conf/archive certbot/conf/archive/*/privkey*.pem
   chmod 750 certbot/conf/live certbot/conf/archive
   chmod 640 certbot/conf/archive/*/privkey*.pem
   ```

3. Run step 1 again for each gym host. Repeat it after issuing or renewing a certificate, because new files may not keep these permissions.
4. After the deploy, open every live gym site over HTTPS.

### Order

| Wave | Work | In parallel? |
|---|---|---|
| 0 | P0-1, then P0-2, P0-3, P0-4. H-0 before any deploy. | Last three tickets, yes |
| 1 | W1-1 to W1-3; W2-A1 to A3; W3-1; W3-2; W4-1 to W4-2 | Five lanes |
| 2 | W3-3 to W3-4; W4-3 to W4-6 | Two lanes, merged one at a time |
| 3 | W3-5 to W3-6; W4-7 to W4-9; W4-10 | Three lanes |
| 4 | H-4.2 go live, then W4-12 | No |
| 5 | W4-11, then H-3.2 device test | No |
| 6 | W3-8 to W3-11 | No |
| 7 | W2-B1 to B5, once approved | No |
| 8 | Turn on push for gyms (G3d) | No |

### Files several tickets touch: never have two of these open at once

| File | Tickets |
|---|---|
| `backend/tests/test_authorization.py` | P0-1, W2-B1, W3-3, W3-4, W3-8, W3-10, W4-6 |
| `backend/app/main.py` | W3-3, W4-1, W4-2, W4-5, W4-6 |
| `backend/app/settings.py` | W3-4, W4-1 |
| `backend/app/firebase_auth/views.py` | W3-3, W4-2 |
| `frontend/src/app/services/auth.service.ts` | W3-2, W3-5, W4-8 |
| `frontend/src/app/config/firebase.config.ts` | P0-4, W3-5, W4-7, W4-11 |
| `frontend/src/app/api/**` | P0-2, W2-B4, W3-5, W3-9, W3-11, W4-7 |

### Rules
- Merge one ticket at a time, and rebase the other lane before continuing.
- For conflicts in `frontend/src/app/api/`, take `main`'s version and run `npm run api:generate`.
- `nginx/nginx.conf` changes only in W4-10.
- No ticket reads or writes `backend/database.db`.
- If a ticket touches sign-in (W3-1, W3-2, W4-8), test a real sign-in before merging anything after it.

---

## 9. Human decision gates

| Gate | Question | Default | Needed before |
|---|---|---|---|
| **G0** | Where will CF Games Open run? Both apps use ports 80 and 443 and both name their image `backend`, so they cannot share a droplet as they stand. | Its own droplet | H-4.2 |
| **G1** | New teams as typed names, with a warning (not a block) for unscored names? | Yes | W1-3 |
| **G2** | Calendar option, data model, what "NA" in the middle means, whether unranked means "can't attend" | Option A, `KEEP_SLOTS`, unranked means can't attend. For existing mid-list "NA", keep today's behaviour until the athlete saves again. | W2-B1 |
| **G3a** | Upgrade AngularFire first, or build on deprecated tokens and migrate later? | Upgrade first | W3-1 |
| **G3b** | One service worker? | Yes, if H-3.2 passes | W3-8 |
| **G3c** | v1 notifications | Heats published, voting open, test | W3-8 |
| **G3d** | Turn push on for gyms | Off until the device test and one gym trial | Production |
| **G4a** | Separate demo stack? | Yes | W4-1 |
| **G4b** | Separate Firebase project? | Yes. If you prefer `cfgames-21159`, ask for one extra ticket first: `POST /fireauth/refresh_all` would otherwise import demo users into the gym database, and the demo server would hold the gym key. | W4-7 |
| **G4c** | Shared sandbox with the reset timing above? | Yes | W4-5 |
| **G4d** | Go live | After W4-10 is verified | H-4.2 |

---

## 10. Ready-to-paste lower-model prompts

### 10.A Shared briefing

Paste the whole block from section 2 above every prompt below.

### 10.B0 Groundwork

````text
TICKET P0-1: Make the route-coverage test work again. Implement this ticket only; the shared briefing applies.

GOAL
test_every_route_is_listed fails on main. FastAPI 0.162 keeps included routers as wrapper objects, so app.routes no longer lists their routes and the test sees only GET /health. This test forces every new route to have an access rule, so it must work before other tickets add routes.

MAY EDIT: backend/tests/test_authorization.py
READ FIRST: that file; backend/app/main.py
DO NOT TOUCH: backend/app/**, pyproject.toml, uv.lock

STEPS
1. Import: from fastapi.routing import APIRoute, iter_route_contexts
2. In test_every_route_is_listed build `routes` like this and keep both asserts:
   routes = {
       f"{method} {context.path}"
       for context in iter_route_contexts(app.routes)
       if isinstance(context.original_route, APIRoute)
       for method in context.methods
   }

DONE WHEN
- uv run pytest -q reports 460 passed.
- Removing one entry from PUBLIC makes the test fail. Put the entry back.
````

````text
TICKET P0-2: Make API client regeneration safe and repeatable. Implement this ticket only; the shared briefing applies.

GOAL
The README says to run `npx ng-openapi-gen`. Version 1.x changed its defaults, so today that command deletes src/app/api/services and gives 409 type errors. Pin the version and options, and generate without a running server.

MAY EDIT: backend/export_openapi.py (new), frontend/ng-openapi-gen.json, frontend/package.json (scripts only), README.md (the "Regenerate OpenAPI client" part only), frontend/src/app/api/** (generator output only)
READ FIRST: those files; backend/tests/conftest.py
DO NOT TOUCH: backend/app/**, package-lock.json, any page or service

STEPS
1. backend/export_openapi.py:
   """Write the API's OpenAPI schema to a file. Needs no server, Firebase key or database."""
   import json, os, sys
   from pathlib import Path
   os.environ.update(ENVIRONMENT="test", DB_URL="sqlite+aiosqlite:///:memory:", ADMIN_API_KEY="unused", ADMIN_USER_EMAIL="admin@example.com")
   from app.main import app  # noqa: E402
   output = Path(sys.argv[1])
   output.parent.mkdir(parents=True, exist_ok=True)
   output.write_text(json.dumps(app.openapi()))
   Tidy the imports to match ruff. os.environ must be set before app is imported.
2. frontend/ng-openapi-gen.json:
   { "input": "node_modules/.cache/openapi.json", "output": "src/app/api", "excludeTags": ["apikey", "health"], "servicePrefix": "api", "modelPrefix": "api", "services": true, "promises": false, "module": "ApiModule", "apiService": false, "functionIndex": false }
3. Add this script to frontend/package.json:
   "api:generate": "cd ../backend && uv run python export_openapi.py ../frontend/node_modules/.cache/openapi.json && cd ../frontend && npx --yes ng-openapi-gen@1.1.0"
4. Run it. Expected: small formatting changes; new models for tenant config and branding; two new affiliate-config functions; fn/teams, fn/home, fn/appreciation-open and fn/appreciation-score removed as stale; one renamed method (reapplyAffiliateAgeCategories...) that no page uses.
5. Replace the README instructions with `npm run api:generate`.

DONE WHEN
- src/app/api/services still exists, and running the script again changes nothing.
- ngc exits 0 and all 144 frontend tests pass.
````

````text
TICKET P0-3: Keep databases and secrets out of the backend image. Implement this ticket only; the shared briefing applies.

GOAL
backend/Dockerfile does `COPY . /app`, and backend/.dockerignore excludes only .venv/. On the server that copies the live database, .env and the Firebase key into the image. The demo will reuse this image, so they must not be in it. docker-compose.yaml mounts the real files at run time, so production does not change.

MAY EDIT: backend/.dockerignore
READ FIRST: that file; backend/Dockerfile; docker-compose.yaml; backend/app/athlete_prefs/service.py (imports athlete_prefs_2025)
DO NOT TOUCH: Dockerfile, docker-compose.yaml

STEPS
1. Exclude: .venv/, .env, .env.*, *.db, *.db-*, *.csv, *.sql, firebase_service_account_key.json, **/__pycache__/, .pytest_cache/, .ruff_cache/, **/.DS_Store, .vscode/, .continue/, tests/
2. Do not exclude athlete_prefs_2025.py. The app imports it.

DONE WHEN
- If Docker is running: docker build -t backend-check backend, then docker run --rm backend-check ls -a /app shows no .env, *.db or key file and does show athlete_prefs_2025.py. If Docker is not running, say so and give the operator these commands.
- Your report reminds the operator that images already on the server still contain the old copies and should be pruned after the next deploy.
````

````text
TICKET P0-4: Move the Firebase web config into its own file. Implement this ticket only; the shared briefing applies.

GOAL
Later tickets add a push key and a second Firebase project for the demo. Prepare one place that picks settings by hostname. Behaviour does not change.

MAY EDIT: frontend/src/app/config/firebase.config.ts (new), frontend/src/app/config/firebase.config.spec.ts (new), frontend/src/app/app.config.ts
READ FIRST: app.config.ts; config/app.config.ts
DO NOT TOUCH: auth.service.ts, package.json

STEPS
1. In firebase.config.ts export:
   - interface FirebaseSettings { options: FirebaseOptions; vapidKey: string } with a comment: the Web Push public key is safe to commit; empty means push is unavailable.
   - productionFirebase, with the existing config object moved over character for character and vapidKey: ''.
   - const settingsByHost: Record<string, FirebaseSettings> = {}
   - firebaseSettingsFor(hostname: string) returning settingsByHost[hostname] ?? productionFirebase
2. In app.config.ts use initializeApp(firebaseSettingsFor(window.location.hostname).options). It is inside browserAppConfig, so window exists.
3. Spec: 'cfmf.cfgames.site', 'localhost' and an unknown host all return productionFirebase, whose projectId is 'cfgames-21159'.

DONE WHEN: ngc exits 0, all tests pass, `npm run build` succeeds, and git diff shows the config values unchanged.
````

### 10.B Workstream 1

````text
TICKET W1-1: Check target team names in the backend. Implement this ticket only; the shared briefing applies.

GOAL
Admins will be able to assign into teams that do not exist yet. The algorithm already fills empty teams. What is missing is checking names: listing the source team as a target loops forever, no targets gives a 500, and "red " and "Red" become two teams.

MAY EDIT
- backend/app/athlete/team_names.py (new)
- backend/app/athlete/service.py (imports, and new lines at the very start of random_assign_db_athletes)
- backend/app/exceptions.py (one new helper)
- backend/tests/athletes/test_team_names.py (new), backend/tests/athletes/test_team_assignment.py
READ FIRST: those files; backend/app/athlete/views.py and schemas.py; backend/tests/support/cfmf.py and api.py; the "POST /athlete/team/random_assign" entry in backend/tests/test_authorization.py; frontend/src/app/pipes/team-name.pipe.ts
DO NOT TOUCH: schemas.py, views.py, _smallest_team, the while loop, get_db_team_names, rename_db_team_names, any model

STEPS
1. exceptions.py: add bad_request_exception(detail) returning a 400, in the style of its neighbours.
2. team_names.py:
   import re
   from collections.abc import Collection, Sequence
   from app.exceptions import bad_request_exception, conflict_exception

   MAX_TEAM_NAME_LENGTH = 60
   # The same pattern as the frontend's TeamNamePipe, which hides a leading "1. ".
   _LEADING_NUMBER = re.compile(r"^\s*\d+\.?\s*")

   def clean_team_name(name: str) -> str:
       return " ".join(name.split())

   def team_name_key(name: str) -> str:
       """The name as the leaderboard shows it, ignoring case. Two names with one key look the same."""
       return _LEADING_NUMBER.sub("", clean_team_name(name)).casefold()

   def resolve_target_teams(requested: Sequence[str], source: str, existing: Collection[str]) -> list[str]:
       """Return the teams to fill. A name that is not a team yet is a new team."""
       existing_by_key = {team_name_key(name): name for name in existing}
       new_by_key: dict[str, str] = {}
       targets: list[str] = []
       for raw in requested:
           name = raw if raw in existing else clean_team_name(raw)
           if name in targets:
               continue
           if name == source:
               raise bad_request_exception("The team you assign from cannot also be a team you assign to.")
           if name not in existing:
               key = team_name_key(name)
               if not key:
                   raise bad_request_exception("A team name needs more than a number or spaces.")
               if len(name) > MAX_TEAM_NAME_LENGTH:
                   raise bad_request_exception(f"Team names can have at most {MAX_TEAM_NAME_LENGTH} characters.")
               if key in existing_by_key:
                   raise conflict_exception(f'"{name}" looks the same as the team "{existing_by_key[key]}". Choose that team instead.')
               if key in new_by_key:
                   raise bad_request_exception(f'"{name}" and "{new_by_key[key]}" would look the same on the leaderboard.')
               new_by_key[key] = name
           targets.append(name)
       if not targets:
           raise bad_request_exception("Choose at least one team to assign to.")
       return targets
3. First lines of random_assign_db_athletes:
   existing = {row["team_name"] for row in await get_db_team_names(db_session, affiliate_id, year)}
   assign_to_team_names = resolve_target_teams(assign_to_team_names, assign_from_team_name, existing)
4. Keep this: a source team with no athletes returns an empty list, not an error. test_authorization relies on it.
5. Tests: new team names appear in get_db_team_names after assignment; source as target is a 400 and moves nobody; no targets is a 400; "  Red   Team " is stored as "Red Team"; new "red" when "1. Red" exists is a 409; two near-identical new names are a 400; "7" and "  " are refused; "1. Peg, Legs and Co" stays one name; two existing teams "1. Red" and "2. Red" can both be chosen; a name used by another gym or year does not count as existing. One test through api_client as "cfmf-admin" checks that `detail` is a string.

DONE WHEN: all backend tests pass, including every existing one in test_team_assignment.py unchanged.
````

````text
TICKET W1-2: Team name rules for the Auto Assign page, as pure functions. Implement this ticket only; the shared briefing applies.

GOAL: Give the page instant feedback that matches backend/app/athlete/team_names.py.

MAY EDIT: frontend/src/app/pages/admin/auto-assign-teams/new-team-names.ts (new) and new-team-names.spec.ts (new)
READ FIRST: backend/app/athlete/team_names.py; backend/app/cf_games/constants.py (IGNORE_TEAMS); pipes/team-name.pipe.ts; pages/admin/heats/heat-sessions.ts (style example)
DO NOT TOUCH: the page itself, the pipe

STEPS
1. Export:
   - cleanTeamName(name) and teamNameKey(name), the same as the backend
   - newTeamNameProblem(name, existing: string[], added: string[]): string | null. Returns a sentence to show, or null when fine. Use the backend's wording. `existing` includes the source team.
   - isLeftOutOfScoring(name): true for the names in IGNORE_TEAMS, with a comment saying the backend list is the source
   - countByTeam(results: apiAutoTeamAssignmentOutput[], targets: string[]): { team: string; count: number }[], in target order, including zeros
2. Do not split names on commas. Real team names contain them.

DONE WHEN: specs cover every rule and a zero count, and ngc exits 0.
````

````text
TICKET W1-3: Let admins assign into new, empty teams. Implement this ticket only; the shared briefing applies.

GOAL: On /admin/auto-assign-teams an admin picks a source team, types new team names, optionally adds existing teams, confirms, and sees totals per team.

MAY EDIT: auto-assign-teams.page.ts, .html, .scss and .spec.ts in frontend/src/app/pages/admin/auto-assign-teams/
READ FIRST: those files; new-team-names.ts beside them; services/athlete-data.service.ts, alert.service.ts, toast.service.ts, api-call.util.ts; testing/fake-heats-api.ts (fakeAthlete)
DO NOT TOUCH: athlete-data.service.ts, other pages, src/app/api

STEPS
1. State: newTeams = signal<string[]>([]), newTeamDraft = signal(''), nameProblem = signal<string | null>(null), assigning = signal(false), targets = computed(() => [...selectedToTeams(), ...newTeams()]).
2. Add a "Add new teams" section after the existing-teams picker: an ion-input labelled "New team name" with an Add button. Enter also adds. Validate with newTeamNameProblem and show the problem under the input, keeping what was typed. List added teams with a "New" note and a remove button that has an aria-label. For isLeftOutOfScoring names, show "Athletes in this team do not score points."
3. Hide the existing-teams picker when toTeamsList() is empty and show: "There are no other teams yet. Add new team names below." Remove the "need at least two teams" text and the instruction to create teams on another page first.
4. Bind [value] on both ion-selects to their signals. Today the picker keeps showing old choices after the source changes. Changing the source clears existing choices and keeps new names.
5. Before assigning, confirm with AlertService.showConfirm, naming the number of athletes, the source and the number of teams. Disable the button while assigning.
6. Send targets() in assign_to_team_names. The request shape does not change.
7. In the results modal, show totals first using countByTeam. A new team with 0 says "No athletes, so it was not created". After reloading, if athletes remain in the source, say how many and that their age category is not in this year's rules.
8. If nothing was assigned, show a warning toast instead of the modal. On success clear both target lists. Show errors with apiFailureMessage and the 'danger' colour. Use 'warning' for the "please select" toast, which is green today.
9. Specs with HttpTestingController (AthleteDataService also loads once by itself, so flush every GET /athlete/detail/all): only one team exists; add, trim, refuse and remove names; a name with a comma; the source is never offered as a target; the posted body; cancelling posts nothing; pressing twice posts once; totals including "not created"; a server error message is shown.

DONE WHEN: ngc exits 0, all frontend tests pass, and lint shows nothing new for these files.
````

### 10.C Workstream 2, Phase A (discovery only)

````text
TICKET W2-A1: Document how availability works today. DISCOVERY ONLY. Implement this ticket only; the shared briefing applies.

You must not write or change application code, tests or styles. If you start designing a calendar, stop.

MAY EDIT: docs/discovery/calendar-availability/01-current-state.md (new)
READ FIRST: backend/app/athlete_prefs/, judge_availability/, judges/service.py (init_judge_availability), heats_setup/constants.py, heats/generation.py, heat_assignments/rules/; frontend/src/app/pages/me/schedule/, me/judge-availability/, admin/schedule-pref/, admin/judge-availability-override/, admin/heats/, admin/manage-heats/judge-availability-modal/ and athlete-prefs-modal/

WRITE, with a file and function name for every claim:
1. A step-by-step description of each of the four screens as a user meets them, including loading, empty, error and saving. Add screenshots only if you can take them with invented people. Never include real names.
2. How each stored value reaches the assigner. Confirm or correct these:
   - an athlete's slot must equal the heat's short_name, ignoring case
   - "NA" matters only in first place; choices below a later "NA" are still used
   - a slot missing from the list is never used
   - a judge with no answer for an hour counts as available
   - a judge's hour is the hour the heat starts in; Thursday heats have no slot
   - answers are not tied to a weekend or year
3. A table of slots against reality: TIME_PREFS, JUDGE_TIMESLOTS, the default heat setup, and which hours have no judge checkbox.
4. Problems a calendar must not repeat: 20 requests for Select All, the availability toggle doing nothing when "NA" is missing, "this weekend" wording on permanent data, no server validation of slots, duplicates causing a 500.
5. Constraints: naive local times, events starting on Thursday (Events.start_date), heats Friday to Monday, custom heats added by hand.

DONE WHEN: only that file changed and every claim has a source. List anything above that turned out to be wrong.
````

````text
TICKET W2-A2: Propose three calendar designs. DISCOVERY ONLY. Implement this ticket only; the shared briefing applies.

No application code. Documents only.

MAY EDIT: docs/discovery/calendar-availability/02-options.md (new)
READ FIRST: 01-current-state.md; frontend/src/global.scss and theme/variables.scss (existing look); shared/empty-state/

OPTIONS TO DEVELOP
A. Weekend board: columns Fri, Sat, Sun, Mon; rows AM and PM. Athletes tap cells in order of preference and see 1, 2, 3. Judges tap hours inside each half-day.
B. Day tabs: ion-segment by day. Athletes choose Prefer, Can or Can't for each slot. Judges see that day's hours.
C. Month calendar: ion-datetime with the Open weekends highlighted, then a sheet to choose times.

FOR EACH OPTION, WRITE
1. Text wireframes at 360 px wide for athlete, judge and admin override.
2. Every interaction: choose, reorder, remove, "I can't make it", select a whole day, save, cancel, unsaved changes.
3. States: loading, nothing saved yet, no event scheduled, saved, save failed, heats already published.
4. How it says which weekend it applies to, given that today's data applies to every weekend.
5. Accessibility: 44 px targets, keyboard order, what a screen reader announces, meaning not carried by colour alone.
6. What it cannot express with today's data, and its cost: screens, endpoints, tables.
End with a comparison table and one recommendation with reasons. The starting suggestion is A; disagree if the evidence says so.

DONE WHEN: only that file changed and each option covers all six points.
````

````text
TICKET W2-A3: Data mapping and decision memo. DISCOVERY ONLY. Implement this ticket only; the shared briefing applies.

No application code. Documents only. You must not mark anything approved.

MAY EDIT: docs/discovery/calendar-availability/03-mapping.md (new) and DECISION.md (new)
READ FIRST: 01-current-state.md; 02-options.md; backend/app/heat_assignments/rules/athlete_preferences.py, athlete_placement.py, judge_eligibility.py; backend/app/database/bootstrap.py

03-mapping.md
1. For each option, exactly which rows are written for: ranked slots, unranked slots, unavailable this weekend, one judge hour off, a whole day off. Include worked examples.
2. How existing rows open in each design, including lists with "NA" in the middle (37 of 246 athletes in a local copy).
3. Three data models: KEEP_SLOTS (same rows), PER_WEEKEND (new override tables with affiliate, year and ordinal, falling back to today's rows), REAL_TIMES. For each: assignment impact, migration, rollback. Existing tables are never altered in this project.
4. Admin overrides: whether they share the same component, and how an override is told apart from the person's own answer.
5. Dates: derive them from Events.start_date the way session_date() in backend/app/heats/generation.py does. Never convert timezones.

DECISION.md starts with exactly:
   STATUS: PENDING
   CHOSEN_OPTION:
   DATA_MODEL:
   NA_IN_THE_MIDDLE: (IGNORE_AS_TODAY or CUT_OFF)
   UNRANKED_SLOT_MEANS: (CANNOT_ATTEND or LAST_RESORT)
   JUDGE_HOURS_COME_FROM: (FIXED_LIST or ACTUAL_HEATS)
   APPROVED_BY:
   DATE:
Then, on one page: the recommendation for each line, why, what changes for athletes, judges and admins, and what would make you change your mind.

DONE WHEN: only those two files changed and STATUS is PENDING.
````

### 10.D Workstream 2, Phase B (BLOCKED until you approve a design)

Paste this gate above every ticket in this group, after the shared briefing.

````text
GATE. Open docs/discovery/calendar-availability/DECISION.md before anything else.
- If it is missing or its first line is not "STATUS: APPROVED", reply "BLOCKED: no approved design" and stop.
- If CHOSEN_OPTION is not A or DATA_MODEL is not KEEP_SLOTS, reply "BLOCKED: ticket written for option A with KEEP_SLOTS" and stop.
- If UNRANKED_SLOT_MEANS is not CANNOT_ATTEND, or NA_IN_THE_MIDDLE is not IGNORE_AS_TODAY, reply "BLOCKED: assignment rules would change" and stop.
````

````text
TICKET W2-B1 (BLOCKED: run the GATE first): Save availability safely in one request. Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/judge_availability/{schemas,service,views}.py, backend/app/athlete_prefs/service.py, backend/tests/test_authorization.py, backend/tests/availability/ (new)
READ FIRST: those files; DECISION.md; backend/app/firebase_auth/affiliate_scope.py; backend/app/heat_assignments/rules/
DO NOT TOUCH: heat_assignments/, any model, TIME_PREFS, JUDGE_TIMESLOTS

STEPS
1. PUT /judge-availability/me with a list of {time_slot, available}. Accept only names in JUDGE_TIMESLOTS and refuse duplicates. Update or insert that judge's rows and return all of them.
2. PUT /judge-availability/affiliate/{affiliate_id}/judge/{judge_id} for admins, same body. affiliate_id is in the path so the gym check applies. Return 404 if the judge belongs to another gym.
3. In update_db_user_prefs, before deleting anything: each preference is in TIME_PREFS, there are no duplicates, ranks are 0..n-1, and "NA" is present. Otherwise a 400 with a readable string.
4. Register both routes in test_authorization.py.
5. Tests: a refused save changes nothing; the full list the current screens send is still accepted; another gym's admin gets 403.

DONE WHEN: all backend tests pass, including the recorded heat outcomes, unchanged.
````

````text
TICKET W2-B2 (BLOCKED: run the GATE first): The weekend board component. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/shared/weekend-board/** (new)
READ FIRST: DECISION.md; 02-options.md; 03-mapping.md; pages/admin/heats/heat-setup-card/ (style of a presentational component); services/date-time.util.ts
DO NOT TOUCH: any page or service

STEPS
1. weekend-days.ts: a pure function from an event's start_date text to the dates of Fri, Sat, Sun and Mon, matching session_date() in backend/app/heats/generation.py. Read the date from the text. Never use toISOString(), which moves the day in India.
2. athlete-board.ts and judge-board.ts: pure functions from stored rows to cells and back, following 03-mapping.md. "NA" is always kept in the saved list.
3. The component: presentational, OnPush, input() and output(), no HTTP. Include the text "Applies every weekend until you change it".
4. Accessibility as approved in 02-options.md.
5. Specs: round trips lose nothing, old lists with "NA" in the middle open correctly, dates are right when the browser timezone is behind and ahead of UTC, and the board works from the keyboard.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W2-B3 (BLOCKED: run the GATE first): Use the board on /me/schedule. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/pages/me/schedule/**
READ FIRST: that folder; shared/weekend-board/; services/event.service.ts; DECISION.md
DO NOT TOUCH: the board component, the backend, other pages

STEPS
1. Show the board with explicit Save and Cancel. Keep "I am not available this weekend", which puts "NA" first.
2. Keep the note that preferences are not a guarantee.
3. If saving fails, keep the person's choices on screen and show the reason.
4. Without an upcoming event, show day names without dates.
5. Specs: load, choose, reorder, save body, failed save, unavailable toggle, list with "NA" missing.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W2-B4 (BLOCKED: run the GATE first): Use the board on /me/judge-availability. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/pages/me/judge-availability/**, frontend/src/app/services/judge-data.service.ts and its spec, frontend/src/app/api/** (generator output only)
READ FIRST: those files; shared/weekend-board/; DECISION.md
DO NOT TOUCH: the board component, admin pages, the backend

STEPS
1. Run npm run api:generate.
2. Show hours inside each half-day, with "All" and "None" per half-day. Save once with PUT /judge-availability/me.
3. Hours without a stored answer show as available, which is how the assigner treats them.
4. Keep JudgeDataService methods other pages use.
5. Specs: load, toggle, half-day buttons, one request on save, failed save.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W2-B5 (BLOCKED: run the GATE first): Use the board on both admin override pages. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/pages/admin/schedule-pref/**, frontend/src/app/pages/admin/judge-availability-override/**
READ FIRST: both folders; shared/weekend-board/; services/athlete-name-modal.service.ts; DECISION.md
DO NOT TOUCH: the board component, the backend, the manage-heats modals

STEPS
1. Keep choosing a person first. Then show the same board with that person's name in the heading.
2. Judges save with the gym-scoped PUT from W2-B1. Athletes keep POST /athlete-prefs/{crossfit_id}.
3. Specs: choosing another person replaces the board, unsaved changes ask before switching, the save goes to the chosen person.

DONE WHEN: ngc exits 0 and all tests pass.
````

### 10.E Workstream 3

````text
TICKET W3-1: Upgrade AngularFire to match Angular 22. Implement this ticket only; the shared briefing applies.

GOAL
The app runs Angular 22 with @angular/fire 20 and firebase 11. Push needs firebase 12.14 or later, because the older token API is deprecated. This ticket changes versions only.

MAY EDIT: frontend/package.json, frontend/package-lock.json. If, and only if, a type error requires it: the file named in the error.
READ FIRST: package.json; .npmrc; app.config.ts; services/auth.service.ts; pages/auth/**; testing/signed-out-auth.ts
DO NOT TOUCH: any other dependency. Add no push code.

STEPS
1. In frontend/: npm install @angular/fire@22.0.0 firebase@12.19.0
2. Update the allowScripts entries for @firebase/util and protobufjs to the installed versions (npm ls @firebase/util protobufjs).
3. Check there is one copy of @firebase/app: npm ls @firebase/app

DONE WHEN
- ngc -p tsconfig.app.json and -p tsconfig.spec.json exit 0; all tests pass; npm run build succeeds. Report the initial bundle size before and after.
- Your report gives the operator this check before merging: sign in, reload while signed in, sign out, sign up with a test address, resend verification, forgot password, open an admin page.
````

````text
TICKET W3-2: Make guards wait for the saved sign-in. Implement this ticket only; the shared briefing applies.

GOAL
Opening /me/... or /admin/... directly always redirects to /home, because the guards read signals before Firebase has restored the session. Notification links need this to work.

MAY EDIT: frontend/src/app/services/auth.service.ts and its spec; frontend/src/app/guards/*.ts and specs; frontend/src/app/guards/auth-settled.ts (new)
READ FIRST: those files; pages/auth/login/login.page.ts; pages/me/me-tab.page.ts and my-heats.page.ts (both read athlete()?.judge once, when created)
DO NOT TOUCH: routes, pages, interceptors

STEPS
1. In AuthService turn getCustomClaims into `private async loadSession(user, forceRefresh = false): Promise<void>`: set the claims, then if the email is verified and the athlete is missing (or forceRefresh), await getMyAthleteInfo() and ignore its error. Update its callers; none may leave an unhandled rejection.
2. Add `readonly ready: Promise<void>`. It resolves once: when Firebase is not provided, when the first auth state is "nobody", or when loadSession for the first user has finished or failed.
3. Add public `reloadSession(): Promise<void>` that awaits loadSession(currentUser, true), or does nothing when signed out.
4. auth-settled.ts: authSettled(auth) resolves on auth.ready or after 5 seconds.
5. Guards become async: inject first, then await authSettled, then apply today's condition. After an await, inject() no longer works.
6. Specs with a stub AuthService: waits then allows; waits then redirects; a non-judge is refused by judgeUserGuard; a never-settling session redirects after 5 seconds.

DONE WHEN: ngc exits 0, all tests pass, and the conditions for access are otherwise unchanged.
````

````text
TICKET W3-3: Store which devices want notifications. Implement this ticket only; the shared briefing applies.

GOAL: A signed-in member can add or remove their device. Nothing is sent yet.

MAY EDIT: backend/app/notifications/{__init__,models,schemas,service,views}.py (new), backend/app/main.py (router), backend/app/firebase_auth/views.py (delete_user only), backend/tests/support/database.py (model import), backend/tests/test_authorization.py, backend/tests/notifications/ (new)
READ FIRST: those files; backend/app/firebase_auth/dependencies.py; backend/app/preferred_athletes/ (style)
DO NOT TOUCH: existing models, affiliate_scope.py

STEPS
1. Model PushDevice (table push_device): installation_id (String, unique), firebase_uid (String, index), crossfit_id (Integer, index), affiliate_id (Integer, index), user_agent (String, nullable), last_seen_at (DateTime). An installation ID is Firebase's ID for one browser on one device.
2. PUT /notifications/devices, body {installation_id (1 to 200 characters), user_agent (optional, cut to 300)}, 204. Insert or update by installation_id. Always take uid, crossfit_id and affiliate_id from verified_user_dependency. If the ID belonged to someone else, it now belongs to the caller: a shared phone follows whoever signed in last.
3. DELETE /notifications/devices, body {installation_id}, 204. Delete only if it belongs to the caller. Otherwise still return 204 and change nothing.
4. In delete_user, also delete that uid's devices.
5. List both routes under MEMBER in test_authorization.py.
6. Tests: insert, update, take over, delete own, cannot delete another's, user and gym values in the request are ignored.

DONE WHEN: all backend tests pass.
````

````text
TICKET W3-4: Send notifications, and let a member test their own device. Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/settings.py, backend/app/notifications/{sender.py (new),schemas,views}.py, backend/.env.example, backend/tests/test_authorization.py, backend/tests/notifications/
READ FIRST: those files; backend/app/firebase_auth/views.py (run_in_threadpool pattern)
DO NOT TOUCH: main.py, other modules

STEPS
1. settings.py: NotificationSettings with notifications_enabled: bool = False. Document it in .env.example.
2. sender.py:
   - frozen dataclass Push: title, body, path (must start with "/"), tag
   - build_message(installation_id, push) returns messaging.Message(fid=installation_id, webpush=messaging.WebpushConfig(headers={"TTL": "86400", "Urgency": "high"}, notification=messaging.WebpushNotification(title=..., body=..., icon="/icons/logo_192.jpg", tag=..., renotify=True, data={"onActionClick": {"default": {"operation": "navigateLastFocusedOrOpen", "url": path}}})))
     Angular's service worker reads exactly this shape. Use fid=, not token=, which is deprecated.
   - async send(db_session, [(PushDevice, Push), ...]) returns counts sent and failed, and which devices succeeded. When notifications are disabled it sends nothing and says so. Send at most 500 at a time with messaging.send_each inside run_in_threadpool.
   - Delete a device only for messaging.UnregisteredError. Never for other errors: a badly formed message would otherwise delete everyone.
3. POST /notifications/test, body {installation_id}: sends one message to that device if it belongs to the caller (404 otherwise), with path "/me". Returns {enabled, sent}.
4. List the route under MEMBER.
5. Tests with send_each patched: message shape, disabled sends nothing, an unregistered device is deleted, another error keeps the device, batches over 500, one member cannot test another's device.

DONE WHEN: all backend tests pass, and none contacts Google.
````

````text
TICKET W3-5: The frontend push service. Implement this ticket only; the shared briefing applies.

PUBLIC WEB PUSH KEY FOR PRODUCTION: <operator pastes the public key here, or leaves this empty>

MAY EDIT: frontend/src/app/services/push-notification.service.ts and spec (new), services/auth.service.ts and spec, config/firebase.config.ts (vapidKey only), app.component.ts, frontend/src/app/api/** (generator output only)
READ FIRST: those files; services/app-install.service.ts; app.config.ts; node_modules/@angular/fire/messaging type definitions
DO NOT TOUCH: app.config.ts, ngsw-config.json, guards, pages. Do not create firebase-messaging-sw.js.

STEPS
1. Run npm run api:generate. Put the key in productionFirebase.vapidKey.
2. AuthService: add onSignOut(task: () => Promise<void>). logout() runs all tasks before signOut, each with its own catch, for at most 3 seconds in total. A failing task never blocks signing out.
3. PushNotificationService (providedIn root), with state = signal<'checking' | 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'on'>('checking').
   - MESSAGING_SDK: an InjectionToken whose factory returns () => import('@angular/fire/messaging'), so tests can replace it.
   - refresh(): 'unsupported' if not a browser, SwPush is missing or disabled, or vapidKey is empty; then 'needs-install' on iPhone or iPad when not in standalone display mode; then 'unsupported' if sdk.isSupported() is false; then 'blocked' if permission is denied; then 'on' if permission is granted and the local flag 'cfg-push-on' is set, which also registers again; otherwise 'off'. It loads the SDK here, so turnOn() does not have to wait for it.
   - turnOn(): call Notification.requestPermission() before any other await. Safari only allows it directly after a tap. If granted, register, set the flag, state 'on'.
   - register (private), in this order: sdk.getMessaging(firebaseApp); sdk.onRegistered(messaging, id => save it with PUT /notifications/devices); await navigator.serviceWorker.ready; sdk.register(messaging, { vapidKey, serviceWorkerRegistration }). register() throws if onRegistered was not set first. Without serviceWorkerRegistration the SDK looks for a file we do not have.
   - turnOff(): DELETE /notifications/devices while still signed in, then sdk.unregister(messaging), clear the flag, state 'off'.
   - sendTest(): POST /notifications/test for this device.
   - Register turnOff with authService.onSignOut, only acting when the flag is set.
   - When a verified user is present and the flag is set, call refresh() once.
4. AppComponent injects the service so sign-out cleanup exists even if /me was never opened. The constructor must not load the SDK or ask for permission.
5. Do not show a toast for incoming messages. The worker already shows one notification.
6. Specs with a fake SDK for every state, the order of calls, permission refused, sign-out cleanup, and a failing server call.

TRAPS: navigator.serviceWorker.ready never resolves when no worker is registered (ng serve), so check SwPush.isEnabled first. Do not use getToken or deleteToken.

DONE WHEN: ngc exits 0, all tests pass, npm run build succeeds, and loading the app asks for nothing.
````

````text
TICKET W3-6: Notification card on the Me page. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/shared/notification-settings/** (new), frontend/src/app/pages/me/me-tab.page.ts, .html and .spec.ts
READ FIRST: push-notification.service.ts; me-tab files; services/app-install.service.ts; shared/empty-state/ (style)
DO NOT TOUCH: the push service, other pages

STEPS
1. A card at the bottom of /me titled "Notifications". It calls refresh() when created.
2. One message per state:
   - checking: a skeleton line
   - unsupported: "Notifications are not available in this browser."
   - needs-install: "On iPhone and iPad, add this app to your Home Screen first. Then turn on notifications here." with a "Show me how" button that calls AppInstallService.showInstallModal()
   - blocked: "Notifications are blocked for this site. Allow them in your browser or phone settings, then come back."
   - off: a toggle, "Get told when your heat is published and when voting opens."
   - on: the toggle on, and "Send me a test"
3. The toggle always ends up matching the real state, even if permission is refused.
4. Specs for each state, a refused permission, and the test button.

DONE WHEN: ngc exits 0, all tests pass, and no permission prompt appears without a tap.
````

````text
TICKET W3-7F: Wrapper service worker. RUN ONLY IF the operator says the device test failed. Implement this ticket only; the shared briefing applies.

WHAT FAILED: <operator describes the device, the steps and the result>

MAY EDIT: frontend/public/push-worker.js (new), frontend/src/app/app.config.ts (the provideServiceWorker file name), backend/app/notifications/sender.py, backend/tests/notifications/
READ FIRST: those files; node_modules/@angular/service-worker/ngsw-worker.js (handlePush, handleClick)
DO NOT TOUCH: anything else. Do not import the Firebase SDK into the worker.

STEPS
1. push-worker.js: importScripts('./ngsw-worker.js'), then a push listener that reads event.data.json().data and always shows one notification with title, body, icon, tag and data.path; and a notificationclick listener that closes it, navigates and focuses an open window, or opens one at data.path.
2. Send data only: Message(fid=..., webpush=WebpushConfig(headers=..., data={"title", "body", "path", "tag"})). There must be no `notification` block, or Angular's worker shows a second one.
3. Register 'push-worker.js' in place of 'ngsw-worker.js'.
4. The new file is ignored by git. Say in your report that it needs `git add -f`.

DONE WHEN: backend tests pass, npm run build puts push-worker.js in www/, and the operator is asked to repeat the whole device test.
````

````text
TICKET W3-8: Tell people their heats are published (backend). Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/notifications/{models,schemas,service,views}.py, backend/app/notifications/heat_notices.py (new), backend/tests/test_authorization.py, backend/tests/notifications/
READ FIRST: those files and sender.py; backend/app/heat_assignments/models.py; backend/app/heats/models.py; backend/app/events/models.py; backend/app/settings.py (demo_settings); backend/tests/support/cfmf.py
DO NOT TOUCH: heats/, heat_assignments/. Publishing itself must not send anything.

STEPS
1. Model NotificationReceipt (table notification_receipt): kind, affiliate_id, year, ordinal, crossfit_id, fingerprint. Unique on all but fingerprint.
2. heat_notices.py, pure: from published rows and the event name, build one Push per person.
   - Athlete: title "26.1 heat: Fri 27 Feb, 6:30 PM", body "Tap to see your heat." If they also judge, add how many heats and when the first is.
   - Judge only: title "26.1: you are judging 3 heats", body with the first time.
   - path "/me/my-heats?ordinal=N", tag "heats-YEAR-N". The fingerprint is their own heat time plus sorted judging times.
   - Heat times are local gym times. Format them as stored and convert nothing.
3. POST /notifications/heats-published, body {affiliate_id, year, ordinal}, admin only. Load rows with is_published for that gym and event. Skip people whose receipt has the same fingerprint. Send to their devices in that gym. Save a receipt only when at least one of their devices succeeded.
4. Return {enabled, simulated, people, notified, unchanged, without_device, failed}. In demo mode send nothing, save nothing, and set simulated to true.
5. List the route under ADMIN with a body.
6. Tests: one message per person; unpublished rows ignored; a second call sends nothing; a changed time sends again; another gym's rows, devices and admins are excluded; demo mode sends nothing; the wording for athlete, judge and both.

DONE WHEN: all backend tests pass.
````

````text
TICKET W3-9: Notify button on Manage Heats, and links that open the right event. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/pages/admin/manage-heats/{manage-heats.page.html,manage-heats.page.spec.ts,heat-actions.service.ts}, manage-heats/event-actions/**, pages/me/my-heats/{my-heats.page.ts,my-heats.page.spec.ts}, testing/fake-heats-api.ts, src/app/api/** (generator output only)
READ FIRST: those files; pages/me/all-heats/all-heats.page.ts (it already reads ?ordinal=)
DO NOT TOUCH: the store, the publish and lock actions, other pages

STEPS
1. Run npm run api:generate.
2. event-actions: a "Notify Athletes and Judges" button and a notifyPublished output, disabled while loading or without assignments.
3. HeatActionsService.notifyPublished(): confirm, call the endpoint, then a toast such as "Told 42 people. 110 have not turned on notifications. 6 had already been told." Say so when notifications are off, when it was simulated, or when no heat is published.
4. My Heats: if ?ordinal= is a valid number, select that event and load it, as all-heats does.
5. Specs: cancel sends nothing, the request body, each toast, and opening My Heats with and without ?ordinal=.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W3-10: Tell members voting is open (backend). Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/notifications/{schemas,service,views}.py, backend/tests/test_authorization.py, backend/tests/notifications/
READ FIRST: those files; backend/app/appreciation/models.py; backend/app/appreciation_status/models.py
DO NOT TOUCH: appreciation/, appreciation_status/

STEPS
1. POST /notifications/appreciation-open, body {affiliate_id, year, ordinal}, admin only. Return 409 if that form is not open.
2. Recipients: people in that gym with a device who have not voted for that event. Receipt kind "appreciation-open", fingerprint "open", so each person is told once.
3. Title "Voting is open for 26.1", body "Vote for the people who showed the spirit of the Open.", path "/me/appreciation".
4. Same response shape and demo behaviour as heats-published. Share the code.
5. List the route under ADMIN.
6. Tests: closed form, already voted, already told, other gym, demo mode.

DONE WHEN: all backend tests pass.
````

````text
TICKET W3-11: Offer to notify after opening a form. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/pages/admin/appreciation-status/**, frontend/src/app/api/** (generator output only)
READ FIRST: that folder; services/alert.service.ts; heat-actions.service.ts (toast wording from W3-9)
DO NOT TOUCH: other pages

STEPS
1. Run npm run api:generate.
2. After a form is enabled successfully, ask "Tell members that voting for 26.1 is open?" with Send and Not now. Send calls the endpoint and shows the result.
3. Disabling a form asks nothing.
4. Specs: Send, Not now, failed enable asks nothing, failed send shows the reason and leaves the form enabled.

DONE WHEN: ngc exits 0 and all tests pass.
````

### 10.F Workstream 4

````text
TICKET W4-1: Demo mode settings and the demo gym. Implement this ticket only; the shared briefing applies.

GOAL: With DEMO_MODE on, the backend serves one gym called "demo". With it off, nothing changes.

MAY EDIT: backend/app/settings.py, backend/app/demo/{__init__,constants}.py (new), backend/app/affiliate_config/{tenants,schemas,views}.py, backend/app/firebase_auth/core.py, backend/app/main.py (lifespan only), backend/.env.example, backend/tests/demo/ (new)
READ FIRST: those files; backend/cf_games_refresh
DO NOT TOUCH: TENANT_DEFAULTS. The nightly CrossFit refresh calls every gym listed there, so the demo must never be in it.

STEPS
1. settings.py: DemoSettings(demo_mode=False, demo_idle_minutes=20, demo_max_minutes=120) as demo_settings; FirebaseSettings(firebase_key_file="firebase_service_account_key.json"), used in core.py.
2. constants.py: DEMO_SUBDOMAIN "demo", DEMO_AFFILIATE_ID 99_000_001, DEMO_AFFILIATE_NAME "CrossFit Demo", FIRST_DEMO_CROSSFIT_ID 99_000_100, four team names such as "1. Red Rhinos", and the tenant row (manifest name "CF Games Demo", id "demo-cfgames-open").
3. tenants.py: seed_demo_tenant(session), which inserts that row if missing.
4. lifespan: in demo mode seed only the demo tenant; otherwise call seed_affiliate_tenants as today.
5. TenantConfig gains is_demo: bool = False, set from demo_settings in tenant_config().
6. Tests (monkeypatch demo_settings.demo_mode): by-host with Host "demo.cfgames.site" returns the demo gym and is_demo true; "demo" is not in TENANT_DEFAULTS; with demo mode off, is_demo is false and the six gyms are seeded.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-2: Demo mode has no outside effects. Implement this ticket only; the shared briefing applies.

GOAL: In demo mode nobody can create, change or delete Firebase users, call CrossFit, or link to other sites.

MAY EDIT: backend/app/demo/guard.py (new), backend/app/demo/users.py (new), backend/app/main.py, backend/app/exceptions.py, backend/app/cf_games/{service,views}.py, backend/app/firebase_auth/views.py (get_all_users only), backend/app/home_blog/views.py, backend/tests/demo/
READ FIRST: those files; backend/tests/test_authorization.py; backend/tests/support/api.py
DO NOT TOUCH: affiliate_scope.py, dependencies.py

STEPS
1. guard.py: async def refuse_in_demo(request: Request). It returns at once when demo mode is off. Otherwise it looks up (request.method, request.scope["route"].path) in BLOCKED_ROUTES and raises a 403, "This is turned off in the demo." Register it for the whole app with FastAPI(dependencies=[Depends(refuse_in_demo)]). It runs before sign-in checks and does not change the API schema.
   BLOCKED_ROUTES: POST /fireauth/signup, POST /fireauth/change-admin/{uid}, GET and DELETE /fireauth/user/{uid}, and every route listed under API_KEY in test_authorization.py. Copy those entries into guard.py, and add a test that fails if API_KEY gains a route the guard does not block.
2. The guard also records the time of each allowed request that is not GET, HEAD or OPTIONS. W4-5 uses it to decide when to reset.
3. get_cf_data: raise RuntimeError in demo mode. admin_refresh_cf_games_data: in demo mode do not download. Call update_affiliate_scores on existing rows, update the CfGamesData timestamp, and return the current counts.
4. get_all_users: in demo mode return records built from firebase_user and athlete rows (users.py). Never call Firebase.
5. Blog create and update: in demo mode image_link and action_link must be empty or start with a single "/". Otherwise a 400.
6. Tests in demo mode with Firebase and httpx patched to fail if called: every blocked route is a 403, even for the demo admin; the refresh succeeds offline; the user list works; an external link is refused. With demo mode off, one blocked route behaves as before.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-3: Demo seed, part 1: gym, events, athletes, teams and scores. Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/demo/people.py (new), backend/app/demo/seed_scores.py (new), backend/tests/demo/
READ FIRST: backend/app/demo/constants.py; backend/app/cf_games/{schemas,service}.py; backend/app/affiliate_config/{constants,models}.py; backend/app/events/models.py; backend/app/attendance/, sidescore/, individual_side_scores/ (models and apply functions)
DO NOT TOUCH: those modules. Never read database.db, the CSV files or athlete_prefs_2025.py for names.

STEPS
1. people.py: 96 invented people, the same on every run (random.Random with a fixed seed). Combine short lists of made-up first and last names. No duplicates. About 48 women and 48 men across Open, U18 and the three Masters groups, using division IDs from AGE_CATEGORY_RULES_2026_PLUS.
   Fixed: Riley Demo, ID 99_000_100, a woman in Open. Casey Coach, ID 99_000_101, a man in Masters 35-45 with team_role 1.
2. seed_scores.py: async def seed_scores(session, today: date).
   - Year = today.year. AffiliateConfig for this and last year, with scheduling and appreciation on.
   - Event 3 is the current one. Its Thursday: take today + 1 day, then go back to the latest Thursday on or before that. Event 2 starts one week before event 3, and event 1 two weeks before. Event names use the two-digit year, for example "27.1" to "27.3". Last year gets three events too.
   - Build CrossFit-shaped entrant and score dictionaries and call process_cf_data(session, DEMO_AFFILIATE_ID, year, entrant_list, scores_list), so ranks and points come from the real code.
   - Last year: 60 of the same people, all three events. This year: 72 people in four teams of 18, with full scores for events 1 and 2 and about 40 percent for event 3. The other 24 stay in "Independent" with no scores.
   - score_display must agree with score: a higher score is always better.
   - Attendance for about 70 percent in events 1 and 2; team side scores of all three types; two appreciation scores per event and one rookie score. Then call the same apply functions the routes use.
3. Tests with a fixed today: counts, four scoring teams, 24 unassigned, every ID at or above 99_000_100, two runs give identical data, and for each weekday the current event satisfies -1 <= (today - start).days <= 5.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-4: Demo seed, part 2: the weekend, votes, blog and users. Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/demo/seed_weekend.py (new), backend/tests/demo/
READ FIRST: backend/app/demo/**; backend/app/{judges,judge_availability,athlete_prefs,preferred_athletes,heats_setup,heats,heat_assignments,appreciation,appreciation_status,home_blog,firebase_auth}/ models and services
DO NOT TOUCH: those modules

STEPS: async def seed_weekend(session, today), run after seed_scores.
1. 12 judges including Riley, 4 preferred, some not athletes. Availability for every JUDGE_TIMESLOTS entry, about 70 percent available.
2. Preferences for all 96 athletes: every TIME_PREFS value in a varied order. A few have "NA" first. Riley's first choice is "Sat AM".
3. Three preferred athletes, including Riley at "Sat 7AM".
4. HeatsSetup from HEATS_SETUP with the demo gym's ID. Then, for each event this year: create_heats_based_on_setup, assign_athletes_randomly and assign_judges_randomly with a fixed random.Random.
5. Events 1 and 2: all published and locked. Event 3: Friday and Saturday published, Sunday and Monday not. Riley must have a published heat and at least one published judging slot in event 3; assign one directly if the rules did not.
6. About 40 votes with short comments for events 1 and 2, several for Riley. Only event 2's form is open, and Riley has not voted in it.
7. Three blog posts with same-site links.
8. firebase_user rows: uid "demo-athlete" (Riley), "demo-admin" (Casey), and about 40 others with uid "demo-user-<id>" and unique example.com addresses. Do not use a .invalid or .test address; validation rejects them.
9. Tests: every table the app shows has demo rows, each statement about Riley and Casey, all rows belong to the demo gym or demo IDs, and running again on an empty database gives identical data.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-5: Reset the demo, and make it impossible to reset a real gym. Implement this ticket only; the shared briefing applies.

THIS TICKET DELETES EVERY ROW IN A DATABASE. The checks matter more than the reset.

MAY EDIT: backend/app/demo/reset.py (new), backend/app/main.py (lifespan only), backend/tests/demo/
READ FIRST: backend/app/demo/**; backend/app/database/core.py; backend/app/main.py
DO NOT TOUCH: database/, any model

STEPS
1. assert_demo_database(): raise RuntimeError unless demo_mode is on AND the file name in db_settings.db_url (sqlalchemy.engine.make_url) starts with "demo" or the database is ":memory:". Call it as the FIRST line of lifespan in demo mode, before connecting.
2. assert_only_demo_gym(session): raise if any Athlete, FirebaseUser, Judges, Heats or AffiliateTenant row has an affiliate_id other than the demo's.
3. reset_demo(session, today): run both checks, delete from every table in reversed(Base.metadata.sorted_tables), expunge the session, then seed the tenant, scores and weekend. Do not commit inside it.
4. should_reset(now, last_reset, last_write, idle_minutes, max_minutes), pure. last_write is None when nothing changed since the last reset.
   - Something changed: reset when idle for idle_minutes, or when last_reset is max_minutes old.
   - Nothing changed: reset only when the date is different, because the seed's dates follow today.
5. lifespan in demo mode: seed if the database is empty, then start one task that checks should_reset every minute, resets in one transaction, logs it, survives errors, and is cancelled on shutdown.
6. `python -m app.demo.reset` runs one reset with the same checks.
7. Tests: wrong file name refuses; demo mode off refuses; one real-gym row refuses and deletes nothing; a changed demo returns exactly to the seed; every branch of should_reset; an error during seeding leaves the old data in place.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-6: One-tap demo sign-in (backend). Implement this ticket only; the shared briefing applies.

MAY EDIT: backend/app/demo/{session,schemas,views}.py (new), backend/app/main.py (router), backend/tests/test_authorization.py, backend/tests/demo/
READ FIRST: backend/app/demo/**; backend/app/firebase_auth/{views,schemas}.py
DO NOT TOUCH: firebase_auth/

STEPS
1. POST /demo/session, body {role: "athlete" | "admin"}, returns {custom_token}. 404 when demo mode is off.
2. In run_in_threadpool: get the fixed user; create it if missing, otherwise update it. Set email, display name, email_verified=True and disabled=False. Set claims with FirebaseCustomClaims: crossfit_id, affiliate_id = the demo gym, affiliate_name, admin only for the admin role, super_admin always False. Then fireauth.create_custom_token(uid).decode().
   Repeat this on every call. A visitor could have changed or deleted the account.
3. Accept nothing except the role. Never log the token.
4. List the route under PUBLIC.
5. Tests with Firebase patched: 404 when off; both roles; missing user is created; a changed user is repaired; claims never include super_admin or another gym; an unknown role is a 422.

DONE WHEN: all backend tests pass.
````

````text
TICKET W4-7: The frontend recognises the demo. Implement this ticket only; the shared briefing applies.

DEMO FIREBASE WEB CONFIG: <operator pastes the public web app config here>

MAY EDIT: frontend/src/app/config/{app.config.ts,firebase.config.ts,firebase.config.spec.ts}, services/app-config.service.ts and spec, src/app/api/** (generator output only)
READ FIRST: those files; backend/app/affiliate_config/tenants.py (subdomain_from_host)
DO NOT TOUCH: pages, auth.service.ts, src/app/app.config.ts

STEPS
1. Run npm run api:generate.
2. firebase.config.ts: demoFirebase, with settingsByHost entries for 'demo.cfgames.site' and 'demo.localhost'. Every other host keeps productionFirebase. Leave its vapidKey empty.
3. config/app.config.ts: a `demo` fallback with affiliateId 99000001 and affiliateName 'CrossFit Demo'.
4. AppConfigService: treat a host ending in '.localhost' as local, with that subdomain and apiBaseUrl `http://${hostname}:8000`. Plain localhost stays cfmf. Add get isDemo(), true when the by-host answer has is_demo true or the subdomain is 'demo'.
5. Specs: each gym host and localhost use production Firebase; both demo hosts use the demo project; isDemo for gym, demo and unreachable backend. Make the hostname injectable for the test.

DONE WHEN: ngc exits 0, all tests pass, npm run build succeeds.
Report this local recipe: in backend/, DEMO_MODE=true DB_URL=sqlite+aiosqlite:///demo.db FRONTEND_URL=http://demo.localhost:4200 FIREBASE_KEY_FILE=../demo/firebase_service_account_key.json uv run fastapi run app/main.py --port 8000. Then npm start and open http://demo.localhost:4200 in Chrome.
````

````text
TICKET W4-8: Demo sign-in screen. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/services/demo-session.service.ts and spec (new), services/auth.service.ts and spec, pages/auth/login/**, pages/auth/auth.routes.ts, guards/not-in-demo.guard.ts and spec (new)
READ FIRST: those files; services/app-config.service.ts; services/loading.service.ts; pages/auth/signup and forgot-password
DO NOT TOUCH: the signup and forgot-password pages, other guards

STEPS
1. AuthService: clearSession() sets the claims and athlete to null.
2. DemoSessionService.signInAs(role): POST /demo/session; sign out quietly if someone is signed in; clearSession(); signInWithCustomToken; await authService.reloadSession(); go to '/me' or '/admin'. Without clearSession the previous athlete stays loaded. Show failures as a toast.
3. Login page when config.isDemo: replace the form and its links with "Explore as an athlete" and "Explore as an admin", and the text "This is a shared demo with made-up people. Changes are wiped regularly." On other hosts the page is unchanged.
4. notInDemoGuard sends /auth/signup and /auth/forgot-password to /auth/login in demo mode. Those pages create accounts and send real email.
5. Specs: both roles, switching roles, failure, normal hosts still show the form, the guard.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W4-9: Demo chip, and no member photos in the demo. Implement this ticket only; the shared briefing applies.

MAY EDIT: frontend/src/app/shared/toolbar-buttons/demo-chip/** (new), shared/toolbar-buttons/toolbar-buttons.component.{ts,html}, pages/public/home/home-tab.page.{ts,html,spec.ts}
READ FIRST: those files; services/demo-session.service.ts
DO NOT TOUCH: auth-state, theme, tabs, other pages

STEPS
1. A small "DEMO" chip in the toolbar, only when config.isDemo. Tapping it opens an action sheet: the current role, "Switch to athlete" or "Switch to admin", and "Changes are wiped regularly".
2. Home page when isDemo and signed out: a card with the same two sign-in buttons as the login page.
3. setRandomSticker(): never set a sticker in demo mode. The stickers are photos of real members.
4. Specs: the chip is absent on gym hosts, switching calls the service, no sticker in demo even when Math.random favours one.

DONE WHEN: ngc exits 0 and all tests pass.
````

````text
TICKET W4-10: Server files for the demo. Implement this ticket only; the shared briefing applies.

A MISTAKE HERE CAN TAKE EVERY GYM OFFLINE. nginx must start normally when the demo is missing, stopped or has no certificate.

MAY EDIT: docker-compose.demo.yaml (new), demo/.env.example (new), .gitignore, nginx/nginx.conf, scripts/deploy.sh, docs/demo-runbook.md (new)
READ FIRST: those files; docker-compose.yaml; scripts/init-ssl.sh and renew-ssl.sh; backend/Dockerfile; MASTER_PLAN.md (only H-0 in section 8 and H-4.2 in section 7)
DO NOT TOUCH: docker-compose.yaml, the existing server blocks, backend/database.db. Do not add a depends_on for the demo.

STEPS
1. .gitignore: demo/.env, demo/*.json, demo/data/. Nothing ignores these today.
2. docker-compose.demo.yaml, its own project so production commands never touch it:
   name: cfgames-demo
   services:
     backend-demo:
       image: backend
       pull_policy: never
       restart: unless-stopped
       env_file: ./demo/.env
       volumes:
         - ./demo/data:/data
         - ./demo/firebase_service_account_key.json:/app/firebase_service_account_key.json:ro
       networks: [gyms]
   networks:
     gyms:
       external: true
       name: cfgames-open_default
3. demo/.env.example: ENVIRONMENT=demo, DEMO_MODE=true, DB_URL=sqlite+aiosqlite:////data/demo.db, ADMIN_API_KEY= (openssl rand -hex 32), ADMIN_USER_EMAIL=nobody@example.com, FRONTEND_URL=https://demo.cfgames.site, NOTIFICATIONS_ENABLED=false.
4. nginx.conf: add `demo.cfgames.site demo.cfgames.site;` to the $ssl_cert_host map, a limit_req_zone "demo_session" at 20r/m, and one new server block for demo.cfgames.site on 443:
   - ssl_certificate and ssl_certificate_key use $ssl_cert_host exactly as the existing block does. A fixed path to a missing file stops nginx.
   - resolver 127.0.0.11 valid=30s; set $demo_backend backend-demo:8000;
   - location /api/ { rewrite ^/api/(.*)$ /$1 break; proxy_pass http://$demo_backend; plus the usual proxy headers }. A fixed upstream name stops nginx when the demo is down. With a variable, proxy_pass must have no path, which is why the rewrite is needed.
   - location = /api/demo/session: the same, plus limit_req zone=demo_session burst=10 nodelay.
   - location = /manifest.webmanifest: proxy_pass http://$demo_backend; the two icon locations and location / as in the existing block.
   - add_header X-Robots-Tag "noindex, nofollow" always; inside EVERY location that has its own add_header, because nginx does not inherit them.
5. deploy.sh: a --with-demo option. After the gym containers are replaced, and only if demo/.env exists on the server, run docker compose -f docker-compose.demo.yaml up -d. If that fails, log it and still finish the deploy successfully. Without the option, nothing changes.
6. docs/demo-runbook.md, following H-4.2 in its exact order (test the config BEFORE deploying it): first start, DNS, certificate with `docker compose run --rm certbot certonly --webroot --webroot-path /var/www/certbot -d demo.cfgames.site`, the H-0 check that nginx's own user can read the new key, "never use init-ssl.sh on a live server" and why, manual reset (docker compose -f docker-compose.demo.yaml exec backend-demo python -m app.demo.reset), logs, removal, and checking the network name with docker network ls.

DONE WHEN
- git diff shows no removed lines in nginx.conf's existing blocks.
- bash -n scripts/deploy.sh passes, and a --dry-run with and without --with-demo prints what you expect.
- If Docker is running: nginx -t passes in an nginx container with a resolvable `backend` and NO backend-demo. nginx -t does not open certificates here, because their paths contain a variable. If Docker is not running, give the operator the exact commands.
````

````text
TICKET W4-11: Push notifications in the demo. Implement this ticket only; the shared briefing applies.

DEMO PUBLIC WEB PUSH KEY: <operator pastes the public key here>

MAY EDIT: frontend/src/app/config/firebase.config.ts and spec, demo/.env.example, docs/demo-runbook.md, backend/tests/demo/
READ FIRST: those files; backend/app/notifications/**
DO NOT TOUCH: productionFirebase, notification code

STEPS
1. Put the key in demoFirebase.vapidKey only.
2. .env.example: NOTIFICATIONS_ENABLED=true, with a comment: in the demo, only the device that asks gets a message.
3. A backend test in demo mode: the test route reaches only the caller's chosen device, even when another device has the same demo user. If heats-published exists, assert that it sends nothing.
4. Runbook: a reset removes devices, and they register again the next time the app is opened.

DONE WHEN: all tests pass and productionFirebase is unchanged.
````

````text
TICKET W4-12: Check every demo route. VERIFICATION ONLY; the shared briefing applies. Change no files.

SITE: <https://demo.cfgames.site or http://demo.localhost:4200>
You need a browser tool. If you have none, stop and say so.

DO, as athlete and then as admin, at phone width (390 px):
1. Visit every route in the section 7 inventory, which the operator pastes below this prompt. Record: loads with data, console errors, failed requests, and whether it matches the listed status.
2. One real change per area: reorder preferences, toggle a judge hour, vote, assign teams, publish a heat, record attendance, add a side score, post to the blog.
3. Refusals show a readable message: sign up, forgot password, make admin, delete user, an external blog link.
4. Reload on /me/my-heats and /admin/manage-heats. You stay there.
5. No stickers, no real member names, no request to crossfit.com, no request to a gym host.
6. Read-only, on a gym site if one is live: /home loads over HTTPS, and `demo` is not in its /api/affiliate_config/tenants.

REPORT: a table of route, role, result and notes; then failures with steps to repeat them.
````

### 10.G Verifier prompt (use a different model from the one that wrote the code)

````text
You are reviewing one finished ticket in the CF Games Open repo. You did not write it. Do not fix anything.

You are given: the shared briefing, the ticket, the executor's report, and the branch. Read the diff against main yourself. Do not rely on the report.

CHECK IN THIS ORDER
1. Scope: every changed file is under "May edit". No unrelated refactor, restyle, dependency or formatting change. frontend/src/app/api/ was generated, not hand-edited: running npm run api:generate changes nothing.
2. Goal: go through each step and each "Done when" line. For each: met, not met, or cannot tell, with a file and line.
3. Tests: run the briefing's checks. Would the new tests fail if the change were removed? Try it for the most important one, then restore it.
4. Tenant isolation: every new query filters by affiliate_id and year where the table has them. New admin routes carry affiliate_id in the request. Member routes take identity from the token.
5. Access: new routes are in test_authorization.py in the right group. Nothing became public by accident.
6. Regressions: existing behaviour named under "Do not touch" is unchanged. For sign-in changes, trace first load, reload, sign-in, switching user and sign-out.
7. Safety: no secrets, real names or database files in the diff. No path reaches production data. For demo tickets: with DEMO_MODE off, is anything different?
8. Honesty: does the report match the diff? Are ignored files that need `git add -f` mentioned?

ANSWER
- Verdict: MERGE, MERGE AFTER FIXES, or REJECT.
- Problems, worst first: file and line, what goes wrong and for whom, and how to show it.
- What you could not check, and why.
Do not list style preferences.
````

### 10.H "Stop and ask" fragment

````text
STOP. Do not guess and do not work around this. Leave the branch as it is and reply with:
1. The ticket ID and the step you were on.
2. What the ticket says, and what you found instead (file and line).
3. Two or three options, with what each would change and risk.
4. The one you recommend, and why.
5. What you have already changed, and whether the checks still pass.
Then wait. Continue only after an answer that names an option.
````

---

## 11. Acceptance checklist

**Before any deploy**
- [ ] H-0 prints `readable` for every gym host
- [ ] Every live gym site opens over HTTPS after the deploy

**Groundwork**
- [ ] 460 backend tests pass, and a missing route entry makes them fail
- [ ] `npm run api:generate` run twice changes nothing
- [ ] The backend image contains no database, `.env` or key file

**Workstream 1**
- [ ] From a single team, an admin can fill two or more new teams in one go
- [ ] Totals differ by at most one when all targets start empty
- [ ] The source team as a target is refused immediately
- [ ] Near-duplicate and blank names are refused with a readable message
- [ ] Other gyms and years are untouched, and existing assignment tests are unchanged

**Workstream 2**
- [ ] Phase A changed only files under `docs/`
- [ ] `DECISION.md` was approved by a person before any B ticket ran
- [ ] Recorded heat outcomes still pass
- [ ] The screen says how long an answer applies, and dates are right in any timezone

**Workstream 3**
- [ ] Sign-in works on every gym after the upgrade
- [ ] No permission prompt without a tap
- [ ] The device test passes on iPhone, Android and desktop
- [ ] Exactly one notification per message, whether the app is open or closed
- [ ] Pressing Notify twice does not message anyone twice
- [ ] After sign-out, the device receives nothing

**Workstream 4**
- [ ] Both roles sign in with one tap and see the pages listed as Ready
- [ ] The demo container has no mount of `backend/database.db` and no gym Firebase key
- [ ] A demo token is rejected by a gym API
- [ ] With the demo stopped, nginx restarts and gym sites load
- [ ] A vandalised demo returns to the seed without help
- [ ] No real person's name or photo appears

---

## 12. Open questions / assumptions

**Seen from outside on 24 Dec 2026**
- `cfmf`, `enduro`, `itcf`, `9one`, `kaali`, `blackfire` and `demo` under `cfgames.site` do not resolve. If the gym site is meant to be live, that needs attention first.
- `dt.cfgames.site` resolves to the example address in this repo's `scripts/sync-db.sh`, and serves Deccan Throwdown.
- **Not part of this plan, but urgent:** the certificate for `dt.cfgames.site` expires on 28 Dec 2026 at 08:59 UTC. Certbot normally renews 30 days ahead, so its renewal is probably failing.

**Checked by running code**
- The backend and frontend baselines and the P0-1 fix.
- The broken README command and its working replacement.
- The Auto Assign edge cases.
- "NA" handling and judge hours.
- Seeding through `process_cf_data`.
- The demo guard's approach.

**Not checked**
- Whether the certificate problem in H-0 happens on your server.
- The server, Cloudflare and Firebase console settings, and the Compose network name `cfgames-open_default`.
- Any Docker build or nginx config, because Docker was not running. W4-10 and H-4.2 test these before anything live changes.
- The production build and unit tests after the AngularFire upgrade.
- What CrossFit's API returns for a made-up gym ID. The demo never calls it.
- That FCM passes the tap instructions through to Angular's worker. Google's reference allows notification options there, but only H-3.2 proves it.

**Assumptions**
- Gyms want notifications in English and use one local timezone each.
- The backend stays a single process. The demo's reset timer depends on that.
- Demo visitors sharing one sandbox is acceptable between resets.

**Questions for you**
1. Is the gym site offline on purpose for the off-season? (G0)
2. Which gym should trial push first? (G3d)
3. Do athletes need different availability for each of the three weekends? If yes, choose `PER_WEEKEND` at G2.
