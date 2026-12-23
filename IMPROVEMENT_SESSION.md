# Improvement session: heats breakdown

Started Dec 23, 2026, 16:14 IST, from `0074d27` on `main` with a clean tree. Nothing is committed, pushed or deployed.

## Status

| Slice | State |
| --- | --- |
| 0. Map and characterise | done |
| 1. Backend assignment rules | done |
| 2. Heat CRUD and generation | done |
| 3. Manage-heats page | done |
| 4. Heats setup page | done |
| 5. `rxResource` | done |
| Secondary improvements | in progress |

## Assumptions

- CFMF (`31316`) is the only default gym. Every fixture and check uses it. Other gyms stay a manual configuration task and their existing support is untouched.
- Tests never read `.env`, `database.db` or the Firebase key. Fixtures use the gym's real heat windows, preference list and judge slots with invented people.
- "Same outcomes" means the same rows, in the same insertion order, for the same random seed. Insertion order matters because the assignment list has no `ORDER BY`, so it is the order athletes appear in on screen.

## Start state

| File | Lines |
| --- | --- |
| `backend/app/heat_assignments/service.py` | 1,108 |
| `backend/app/heats/service.py` | 364 |
| `frontend/.../manage-heats/manage-heats.page.ts` | 1,384 |
| `frontend/.../manage-heats/manage-heats.page.html` | 440 |
| `frontend/.../heats/heats.page.ts` | 595 |

Checks before any change:

- The backend had no tests. `ruff check app` reported 36 findings.
- `ng build` passed. `ng lint` reported 25 errors and 2 warnings.
- `ng test` did not compile: 12 placeholder specs import `IonicModule`, which Ionic 9 removed.

## Heats map

What each large piece owned, and whether it is a rule, database work or UI.

### `heat_assignments/service.py`

| Function | Owned | Kind |
| --- | --- | --- |
| `assign_athletes_randomly` (187 lines) | Loading 5 tables, priority order, capacity, saving | mixed |
| `assign_judges_randomly` (177 lines) | Loading 4 tables, eligibility, load balancing, saving | mixed |
| `_get_time_slot_for_heat`, `_is_within_time_buffer` | "Sat 6PM" slots and the preferred-athlete window | rule |
| `_can_judge_be_assigned`, `_has_back_to_back_assignment` | Judge buffers and gaps | rule |
| `_organize_athlete_preferences`, `_filter_available_athletes` | Grouping preferences, skipping `NA` | rule |
| `_assign_preferred_athlete_to_heat`, `_assign_athlete_to_heat` | Choosing a heat, but also `db_session.add` | mixed |
| get, create, update, delete, clear | Single-row edits | database |
| `_separate_judges_and_athletes`, `PREFERRED_JUDGE_MULTIPLIER` | Nothing used them | removed |

### `heats/service.py`

| Function | Owned | Kind |
| --- | --- | --- |
| `create_heats_based_on_setup` | Day-to-date mapping and slot times, plus loading and saving | mixed |
| `toggle_heat_assignments_published`, `..._locked` | The same loop twice, one per flag | database |
| get, create, update, delete, bulk delete | Heat rows and the locked-assignment guard | database |

### `manage-heats.page.ts`

| Group | Owned | Kind |
| --- | --- | --- |
| Signals and computed views | Search, grouping, duplicates, unassigned, totals | state |
| `loadHeats` → `loadHeatAssignments` → `loadAthletePrefs` | Chained loading | API |
| `addAthlete`, `updateAthlete`, `updateJudge`, `removeAssignment` | Pickers and single-row edits | API and UI |
| `toggleLocked`, `togglePublished` × heat, group, all | Six near-identical methods | API |
| `showJudgeSummary`, `showAllAthletePrefs`, ... | Building modal data | state and UI |

### `heats.page.ts`

Setup list and its sorting, event selection, generate, add, edit and delete heats, bulk delete, setup modal.

## Rules and constants

| Rule | Value | Now lives in |
| --- | --- | --- |
| Gap between a judge's own heat and one they judge | 40 min (`JUDGE_BUFFER_MINUTES`) | `rules/judge_eligibility.py` |
| Judges cannot take the heat next to their own | Always, even overnight | `rules/judge_eligibility.py` |
| Gap between two heats the same person judges | 40 min (`MIN_JUDGE_GAP_MINUTES`) | `rules/judge_eligibility.py` |
| Preferred athlete's requested time | ±15 min (`PREFERRED_ATHLETE_BUFFER_MINUTES`) | `rules/time_slots.py` |
| Time slot | The hour a heat starts in, Friday to Monday | `rules/time_slots.py` |

## Slice 0: characterise

- `backend/tests/` is new: pytest with an in-memory SQLite database per test. `pytest` is the only new dependency (dev only). Async tests use the plugin that ships with `anyio`, which was already locked. `uv.lock` was checked with the uv version the Dockerfile pins.
- `tests/support/cfmf.py` builds CFMF data, including `random_weekend(seed)`.
- Before touching `service.py`, its outcomes on 88 random weekends were recorded in `tests/heat_assignments/recorded_outcomes.py`.

## Slice 1: assignment rules

`service.py` went from 1,108 to 310 lines.

| File | Role |
| --- | --- |
| `rules/data.py` | Frozen dataclasses the rules take |
| `rules/time_slots.py` | Slot names and the preferred-time window |
| `rules/athlete_preferences.py` | Grouping, `NA`, priority groups |
| `rules/athlete_placement.py` | One athlete: capacity and choice of heat |
| `rules/athlete_assignment.py` | `assign_athletes`: the whole athlete pass |
| `rules/judge_eligibility.py` | One judge, one heat: buffer, neighbours, gap, availability |
| `rules/judge_assignment.py` | `assign_judges`: the whole judge pass |
| `service.py` | Load rows, call the pass, save |
| `crud.py` | Single-row edits, moved unchanged |

Both passes take a `random.Random`. Production creates a fresh one per request.

### Behaviour change: deleted judges no longer break "Assign Judges"

If a judge had a heat and was then removed from the judges list, "Assign Judges" raised `KeyError`, returned a 500 and assigned nobody. It now leaves that row alone and carries on. Covered by `test_rows_naming_a_deleted_judge_do_not_stop_the_pass` and `test_judges_are_assigned_after_a_judge_with_heats_was_deleted`.

### How it was verified

- **Differential run.** The original module, loaded from git, and the new one ran on identical databases with identical seeds: both passes, then both again, then the bulk deletes. Return values, log lines, errors and every saved row matched on 2,750 random weekends. For the weekends with a deleted judge, the comparison is with the original plus a one-line guard for that crash.
- **Recorded outcomes.** The same check, kept in the suite for 88 weekends.
- **Mutation check.** 29 deliberate mistakes in the rules, such as 30 instead of 40 minutes, were all caught by the tests without the recorded outcomes.
- **API contract.** The OpenAPI document is identical to the one at `0074d27`.

### Tests that lock the rules

| Rule | Tests in `backend/tests/heat_assignments/` |
| --- | --- |
| Time slots | `test_time_slots.py` |
| Judge buffer, neighbours, gap | `test_judge_needs_forty_minutes_around_their_own_heat`, `test_judge_cannot_take_the_heat_next_to_their_own_even_after_a_long_break`, `test_judge_needs_forty_minutes_between_heats_they_judge` |
| No overlapping or back-to-back judging | `test_judge_is_not_given_two_athletes_in_one_heat_or_the_next`, `test_judge_does_not_judge_their_own_heat_or_its_neighbours` |
| Fair sharing, preferred judges first | `test_heats_are_shared_evenly`, `test_preferred_judge_is_chosen_even_with_more_heats` |
| Preferred athlete at the requested time | `test_preferred_athlete_is_placed_at_their_requested_time` and the three after it |
| Priority order | `test_last_places_go_to_preferred_athletes_then_preferred_judges_then_the_rest` |
| No double booking | `test_athlete_already_in_a_heat_is_not_placed_again`, `test_nobody_is_placed_twice` |
| Locked and published rows | `test_locked_and_published_assignments_are_left_untouched` |
| Not enough judges or athletes, or no data | `test_rows_are_left_open_when_there_are_not_enough_judges`, `test_athletes_who_do_not_fit_are_left_out`, `test_no_heats_gives_an_empty_plan`, `test_no_judges_or_no_rows_gives_nothing` |

## Slice 2: heat CRUD and generation

| File | Role |
| --- | --- |
| `heats/generation.py` | New. `plan_heats`: day names to dates, slot times, default limit. No database |
| `heats/service.py` | 364 to 246 lines. Loads the setup, checks for conflicts, saves the plan |

- The three copies of the locked-assignment guard are now `_refuse_if_locked`, and the two flag loops are `_set_assignment_flag`.
- `get_all_heats`, `get_heats_by_affiliate` and `get_heats_by_year` had no callers and were removed.
- The logic was moved, not changed. The tests in `tests/heats/test_service.py` and `test_routes.py` were written and passed against the old file first. The old and new services also matched on 3,000 random setups, including their errors, and the OpenAPI document is still identical.

## Slice 3: manage-heats page

`manage-heats.page.ts` went from 1,384 to 90 lines and its template from 440 to 100. No child needs the page class or the store.

| File in `pages/admin/manage-heats/` | Role |
| --- | --- |
| `manage-heats.page.*` | Layout and wiring |
| `manage-heats.store.ts` | Loading, and every view derived from the data: groups, search, duplicates, unassigned, totals |
| `heat-views.ts` | Pure functions behind those views |
| `heat-actions.service.ts` | Assign, delete unlocked, lock and publish for a heat, a group or all |
| `assignment-editor.service.ts` | Add, change and remove athletes and judges; change a heat's time |
| `heat-reports.service.ts` | Opens the four modals |
| `event-picker/`, `event-actions/`, `assignment-summary/`, `heat-group/`, `heat-card/`, `assignment-row/` | Presentational children with `input()` and `output()` |

The page used to filter every assignment of every event about 15 times per heat on each render. It now derives the whole view once per change.

**Modals.** They now take real signal inputs. `componentProps` used to overwrite those inputs, because Ionic only calls `setInput` when `useSetInputAPI` is on. That setting is global, so `shared/modal-inputs.spec.ts` opens every modal in the app that is given data and checks that it arrives. The settings are in `config/ionic.config.ts`, which the tests share.

## Slice 4: heats setup page

`heats.page.ts` went from 595 to 65 lines.

| File in `pages/admin/heats/` | Role |
| --- | --- |
| `heats.store.ts` | The setup and the event's heats |
| `heats-editor.service.ts` | Generate, add, edit, delete, bulk delete, edit the setup |
| `heat-sessions.ts` | Pure: weekend order and grouping |
| `heat-setup-card/`, `event-heats-card/`, `heat-group-card/` | Presentational children |

The page had its own `getTargetDate`, which nothing called. The server maps day names to dates, and that is tested in Slice 2, so the unused copy was removed.

## Slice 5: `rxResource`

Both stores load with `rxResource`. Two things differ from the simpler pages, on purpose:

- A failed request becomes an outcome (`services/load-outcome.util.ts`), so the last good rows stay on screen as they did before.
- After an edit, assignments are fetched again through the resource's stream, not `reload()`. Angular ignores `reload()` while a load is running, so two quick edits could have left old rows on screen.

Heats, assignments and preferences now load at the same time, not one after another.

## Behaviour changes in the frontend

Everything else is the same. Each of these has a test in `manage-heats.page.spec.ts`.

| Before | Now |
| --- | --- |
| Picking a judge who is not one of this year's athletes, such as one added with "Add Non-Gym Judge", always failed with "Judge not found" | It works |
| While searching, the judge picker offered judges who were already in the heat but hidden by the search. Picking one always failed | They are not offered |
| If another event failed to load, or answers arrived out of order, the page showed one event's heats while another was selected | It never does |
| After an edit, assignments and preferences were both fetched again | Only assignments, since edits cannot change preferences |
| The clickable totals could not be reached by keyboard | They can |

## How the frontend was verified

- **Side-by-side runs in Chrome.** The original pages, from git, and the new ones were given the same random weekend and the same random clicks, at desktop and phone widths, with some requests failing. After every action the DOM, each element's position and computed style, every change sent to the server, and all toasts, alerts, pickers and modals were compared. Manage-heats: 160 sessions, 3,077 snapshots. Setup page: 70 sessions, 1,190 snapshots. No differences beyond the table above.
- **Specs.** `ng test` did not compile at the start. It now runs 144 tests, all passing. Twelve placeholders were repaired along the way.
