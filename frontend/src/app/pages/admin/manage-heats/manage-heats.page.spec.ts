import {
  fakeAssignment,
  fakeAthlete,
  FakeHeatsApi,
  fakeHeat,
  fakeJudge,
  fakePreferences,
} from 'src/app/testing/fake-heats-api';
import { HeatPageDriver } from 'src/app/testing/heat-page-driver';
import { ManageHeatsPage } from './manage-heats.page';

describe('ManageHeatsPage', () => {
  const asha = fakeAthlete(1, 'Asha Rao');
  const ravi = fakeAthlete(2, 'Ravi Kumar');
  const meera = fakeAthlete(3, 'Meera Shah');
  const raviJudge = fakeJudge(2, 'Ravi Kumar');
  const guestJudge = fakeJudge(90, 'Guest Judge'); // Not one of the gym's athletes.
  const fri1730 = fakeHeat('Fri PM', '17:30');
  const fri1800 = fakeHeat('Fri PM', '18:00');
  const sat0600 = fakeHeat('Sat AM', '06:00');
  const nextEvent = fakeHeat('Fri PM', '19:00', { ordinal: 2, id: 'event 2' });

  let api: FakeHeatsApi;
  let page: HeatPageDriver<ManageHeatsPage>;

  beforeEach(async () => {
    api = new FakeHeatsApi();
    api.athletes = [asha, ravi, meera];
    api.judges = [raviJudge, guestJudge];
    api.preferences = fakePreferences(meera, 'Sat AM', 'Fri PM');
    api.heats = [fri1730, fri1800, sat0600, nextEvent].map((heat) => ({ ...heat }));
    api.assignments = [
      fakeAssignment(fri1730, asha, raviJudge),
      fakeAssignment(fri1800, ravi, null, { preference_nbr: 2 }),
      fakeAssignment(nextEvent, meera),
    ];
    page = await HeatPageDriver.open(ManageHeatsPage, api);
  });

  async function openEvent(): Promise<void> {
    await page.chooseEvent(1);
    api.requests.length = 0;
  }

  describe('loading', () => {
    it('shows nothing but the event picker until an event is chosen', () => {
      expect(page.text).toContain('Select Event');
      expect(page.text).not.toContain('Fri PM');
    });

    it('loads the heats, assignments and preferences for the chosen event', async () => {
      api.requests.length = 0;
      await page.chooseEvent(1);

      expect(api.requests).toEqual([
        'GET /heats/filter/2026/31316/1',
        'GET /heat_assignments/',
        'GET /athlete-prefs/all?affiliate_id=31316&year=2026',
      ]);
      expect(page.cell('Asha Rao (1)', '5:30 PM')).toBeTruthy();
      expect(page.cell('Ravi Kumar (2)', '6:00 PM')).toBeTruthy();
    });

    it('says so when the event has no heats', async () => {
      api.heats = [];
      await page.chooseEvent(1);

      expect(page.text).toContain('No heats found for this event.');
    });

    it('names the heats when everything fails to load', async () => {
      spyOn(console, 'error');
      ['GET /heats/filter', 'GET /heat_assignments/', 'GET /athlete-prefs'].forEach((request) =>
        api.failNext(request),
      );
      await page.chooseEvent(1);

      expect(page.toasts.pop()).toBe('Failed to load heats: Unknown error');
    });

    it('still shows the heats when only the preferences fail to load', async () => {
      spyOn(console, 'error');
      api.failNext('GET /athlete-prefs', 'Try later');
      await page.chooseEvent(1);

      expect(page.toasts).toEqual(['Failed to load athlete preferences: Try later']);
      expect(page.cell('Asha Rao (1)', '5:30 PM')).toBeTruthy();
    });

    it('never shows the heats of one event under another', async () => {
      spyOn(console, 'error');
      await page.chooseEvent(1);
      api.failNext('GET /heats/filter/2026/31316/2', 'Database is busy');
      await page.chooseEvent(2);

      expect(page.toasts).toEqual(['Failed to load heats: Database is busy']);
      expect(page.text).not.toContain('Asha Rao');
    });

    it('ignores the answer for an event that is no longer chosen', async () => {
      api.delays.set('GET /heats/filter/2026/31316/1', 50);
      await page.chooseEvent(1);
      await page.chooseEvent(2);
      await new Promise((resolve) => setTimeout(resolve, 80));
      await page.settle();

      expect(page.text).toContain('7:00 PM');
      expect(page.text).not.toContain('5:30 PM');
    });

    it('reports the reason when loading fails and stops the spinner', async () => {
      spyOn(console, 'error');
      api.failNext('GET /heats/filter', 'Database is busy');
      await page.chooseEvent(1);

      expect(page.toasts).toEqual(['Failed to load heats: Database is busy']);
      expect(page.text).not.toContain('Loading heats...');
    });
  });

  describe('totals and highlights', () => {
    beforeEach(openEvent);

    it('counts only the chosen event', () => {
      expect(page.text).toContain('1 Unassigned Athletes (click)');
      expect(page.text).toContain('1 Judges Assigned (click)');
      expect(page.text).toContain('1 Missing Judge Assignments');
      expect(page.text).toContain('2 Athletes Assigned');
    });

    it('marks an athlete who is in two heats of the event', async () => {
      expect(page.cell('Asha Rao (1)').classList).not.toContain('conflict-cell');

      api.assignments.push(fakeAssignment(sat0600, asha));
      await page.pullToRefresh();

      expect(page.cell('Asha Rao (1)', '5:30 PM').classList).toContain('conflict-cell');
      expect(page.cell('Asha Rao (1)', '6:00 AM').classList).toContain('conflict-cell');
    });

    it('marks both sides when someone judges the heat they compete in', async () => {
      api.assignments.push(fakeAssignment(fri1730, ravi));
      await page.pullToRefresh();

      expect(page.cell('Ravi Kumar (1)', '5:30 PM').classList).toContain('conflict-cell');
      expect(page.cell('Ravi Kumar', '5:30 PM').classList).toContain('conflict-cell');
    });

    it('highlights a person as athlete and as judge on right-click', async () => {
      page.cell('Ravi Kumar (2)').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      await page.settle();

      expect(page.cell('Ravi Kumar (2)').classList).toContain('highlighted-judge');
      expect(page.cell('Ravi Kumar', '5:30 PM').classList).toContain('highlighted-judge');
      expect(page.cell('Asha Rao (1)').classList).not.toContain('highlighted-judge');
    });

    it('shows only matching heats and rows while searching', async () => {
      await page.search('asha');

      expect(page.text).toContain('Asha Rao');
      expect(page.text).not.toContain('Ravi Kumar (2)');
      expect(page.text).not.toContain('Sat AM');
    });
  });

  describe('locking and publishing', () => {
    beforeEach(openEvent);

    it('locks one heat, which stops edits to it', async () => {
      await page.click('Lock this heat', '5:30 PM');

      expect(api.changes).toEqual(['POST /heats/toggle-locked {"heat_id":"Fri 17:30","locked":true}']);
      expect(page.toasts).toEqual(['1 assignments locked']);
      expect(page.isDisabled('Edit heat time', '5:30 PM')).toBeTrue();
      expect(page.isDisabled('Add athlete', '5:30 PM')).toBeTrue();
      expect(page.isDisabled('Remove assignment', '5:30 PM')).toBeTrue();
      expect(page.isDisabled('Add athlete', '6:00 PM')).toBeFalse();

      await page.clickCell('Asha Rao (1)', '5:30 PM');
      expect(page.toasts.pop()).toBe('Cannot edit locked heat');
      expect(page.offeredNames).toEqual([]);
    });

    it('publishes and unpublishes every heat of a group', async () => {
      await page.click('Publish all heats in group', 'Fri PM');
      expect(api.changes).toEqual([
        'POST /heats/toggle-published {"heat_id":"Fri 17:30","published":true}',
        'POST /heats/toggle-published {"heat_id":"Fri 18:00","published":true}',
      ]);
      expect(page.toasts).toEqual(['2 assignments published across 2 heats']);

      await page.click('Publish all heats in group', 'Fri PM');
      expect(api.assignments.filter((row) => row.is_published)).toEqual([]);
    });

    it('locks all heats that have assignments, then offers to unlock them', async () => {
      await page.click('Lock All');

      expect(api.changes).toEqual([
        'POST /heats/toggle-locked {"heat_id":"Fri 17:30","locked":true}',
        'POST /heats/toggle-locked {"heat_id":"Fri 18:00","locked":true}',
      ]);
      expect(page.toasts).toEqual(['All heats locked']);

      await page.click('Unlock All');
      expect(page.toasts).toEqual(['All heats locked', 'All heats unlocked']);
      expect(api.assignments.some((row) => row.is_locked)).toBeFalse();
    });
  });

  describe('assigning automatically', () => {
    beforeEach(openEvent);

    it('assigns athletes, shows the result and reloads', async () => {
      await page.click('Assign Athletes');

      expect(api.changes).toEqual([
        'POST /heat_assignments/assign-athletes {"affiliate_id":31316,"year":2026,"ordinal":1}',
      ]);
      expect(page.alerts[0].header).toBe('Random Assignment Results');
      expect(page.alerts[0].message).toContain('Athletes Assigned: 1');
      expect(page.alerts[0].message).toContain('Skipped Athletes: 1');
      expect(page.cell('Meera Shah (1)', '5:30 PM')).toBeTruthy();
    });

    it('shows the page again when assigning judges fails', async () => {
      spyOn(console, 'error');
      api.failNext('assign-judges', 'No heats found');
      await page.click('Assign Judges');

      expect(page.toasts).toEqual(['Failed to assign judges: No heats found']);
      expect(page.cell('Asha Rao (1)')).toBeTruthy();
    });

    it('deletes unlocked assignments only after confirming', async () => {
      const confirm = spyOn(window, 'confirm').and.returnValue(false);
      await page.click('Delete All Unlocked Assignments');
      expect(api.changes).toEqual([]);

      confirm.and.returnValue(true);
      await page.click('Delete All Unlocked Assignments');
      expect(page.toasts).toEqual(['Successfully deleted 3 assignments from 4 heats']);
      expect(page.text).toContain('No athletes assigned');
    });
  });

  describe('editing by hand', () => {
    beforeEach(openEvent);

    it('adds an athlete who is not in the event yet', async () => {
      page.willPick('Meera Shah');
      await page.click('Add athlete', '6:00 AM');

      // Meera is in the next event, which does not matter here. Asha and Ravi are taken.
      expect(page.offeredNames).toEqual([['None', 'Add Non-Gym Athlete', 'Meera Shah']]);
      expect(api.changes).toEqual([
        'POST /heat_assignments/ {"heat_id":"Sat 06:00","athlete_crossfit_id":3,"athlete_name":"Meera Shah"}',
      ]);
      expect(page.toasts).toEqual(['Meera Shah added successfully']);
      expect(page.cell('Meera Shah', '6:00 AM')).toBeTruthy();
    });

    it('replaces an athlete, who is still offered for their own row', async () => {
      page.willPick('Meera Shah');
      await page.clickCell('Asha Rao (1)');

      expect(page.offeredNames).toEqual([
        ['None', 'Add Non-Gym Athlete', 'Asha Rao', 'Meera Shah'],
      ]);
      expect(page.toasts).toEqual(['Meera Shah assigned to heat']);
      expect(api.assignments[0].athlete_crossfit_id).toBe(3);
    });

    it('adds someone from outside the gym', async () => {
      page.willPick('Add Non-Gym Athlete');
      page.willAnswer('Add', { name: 'Drop In', crossfit_id: '777' });
      await page.click('Add athlete', '6:00 AM');

      expect(api.changes).toEqual([
        'POST /heat_assignments/ {"heat_id":"Sat 06:00","athlete_crossfit_id":777,"athlete_name":"Drop In"}',
      ]);
    });

    it('asks again when the outside athlete has no CrossFit ID', async () => {
      page.willPick('Add Non-Gym Athlete');
      page.willAnswer('Add', { name: 'Drop In', crossfit_id: '' });
      await page.click('Add athlete', '6:00 AM');

      expect(page.toasts).toEqual(['Please fill all fields']);
      expect(api.changes).toEqual([]);
    });

    it('clears the athlete or the judge with None', async () => {
      page.willPick('None');
      await page.clickCell('Asha Rao (1)');
      await page.clickCell('Ravi Kumar', '5:30 PM');

      expect(api.changes).toEqual([
        'PATCH /heat_assignments/Fri 17:30 Asha Rao/clear-athlete',
        'PATCH /heat_assignments/Fri 17:30 Asha Rao/clear-judge',
      ]);
      expect(page.toasts).toEqual(['Athlete removed', 'Judge removed']);
      expect(page.cell('Assign Athlete').classList).toContain('missing-athlete');
    });

    it('gives a row a judge', async () => {
      page.willPick('Ravi Kumar');
      await page.clickCell('Assign Judge', '6:00 PM');

      expect(api.changes).toEqual([
        'PATCH /heat_assignments/Fri 18:00 Ravi Kumar {"judge_crossfit_id":2,"judge_name":"Ravi Kumar"}',
      ]);
      expect(page.toasts).toEqual(['Judge updated successfully']);
    });

    it('gives a row a judge who is not one of the athletes', async () => {
      // This used to look judges up among the athletes and fail with "Judge not found".
      page.willPick('Guest Judge');
      await page.clickCell('Assign Judge', '6:00 PM');

      expect(page.toasts).toEqual(['Judge updated successfully']);
      expect(page.cell('Guest Judge', '6:00 PM')).toBeTruthy();
    });

    it('does not offer judges who are already in the heat, even when a search hides them', async () => {
      api.assignments.push(fakeAssignment(fri1730, meera));
      await page.pullToRefresh();
      await page.search('meera');
      page.willPick(undefined);
      await page.clickCell('Assign Judge', '5:30 PM');

      // Ravi judges Asha in this heat. Picking him again was offered here and always failed.
      expect(page.offeredNames).toEqual([['None', 'Guest Judge']]);
    });

    it('removes a row', async () => {
      await page.click('Remove assignment', '5:30 PM');

      expect(api.changes).toEqual(['DELETE /heat_assignments/Fri 17:30 Asha Rao']);
      expect(page.toasts).toEqual(['Assignment removed']);
    });

    it('changes the time of a heat', async () => {
      page.willAnswer('Update', { startTime: '2026-02-27T17:15' });
      await page.click('Edit heat time', '5:30 PM');

      expect(page.alerts[0].inputs?.[0].value).toBe('2026-02-27T17:30');
      expect(api.changes).toEqual([
        'PATCH /heats/2026/31316/1/2026-02-27T17:30:00 {"start_time":"2026-02-27T17:15","max_athletes":10}',
      ]);
      expect(page.text).toContain('5:15 PM');
    });

    it('keeps the rows on screen while it fetches them again after an edit', async () => {
      page.willPick('Guest Judge');
      api.delays.set('GET /heat_assignments/', 50);
      await page.clickCell('Assign Judge', '6:00 PM');

      // Only the assignments are fetched again, and there is no spinner.
      expect(api.requests.filter((request) => request.startsWith('GET'))).toEqual(['GET /heat_assignments/']);
      expect(page.text).not.toContain('Loading heats...');
      expect(page.cell('Asha Rao (1)')).toBeTruthy();

      await new Promise((resolve) => setTimeout(resolve, 80));
      await page.settle();
      expect(page.cell('Guest Judge', '6:00 PM')).toBeTruthy();
    });

    it('shows both of two quick edits even if the first refresh arrives last', async () => {
      api.delays.set('GET /heat_assignments/', 80);
      page.willPick('Guest Judge');
      page.cell('Assign Judge', '6:00 PM').click();
      await new Promise((resolve) => setTimeout(resolve, 20));
      api.delays.clear();
      page.willPick('None');
      page.cell('Asha Rao (1)', '5:30 PM').click();
      await new Promise((resolve) => setTimeout(resolve, 120));
      await page.settle();

      expect(page.cell('Guest Judge', '6:00 PM')).toBeTruthy();
      expect(page.cell('Assign Athlete', '5:30 PM')).toBeTruthy();
    });

    it('keeps the old rows when fetching them again fails, and recovers on the next edit', async () => {
      spyOn(console, 'error');
      page.willPick('Guest Judge');
      api.failNext('GET /heat_assignments/', 'Database is busy');
      await page.clickCell('Assign Judge', '6:00 PM');
      expect(page.toasts).toEqual([
        'Judge updated successfully',
        'Failed to load heat assignments: Database is busy',
      ]);
      expect(page.cell('Assign Judge', '6:00 PM')).toBeTruthy();

      await page.click('Remove assignment', '5:30 PM');
      expect(page.cell('Guest Judge', '6:00 PM')).toBeTruthy();
    });

    it('keeps the row as it was when saving fails', async () => {
      spyOn(console, 'error');
      api.failNext('PATCH /heat_assignments/', 'Judge is already in this heat');
      page.willPick('Guest Judge');
      await page.clickCell('Assign Judge', '6:00 PM');

      expect(page.toasts).toEqual(['Failed to update judge: Judge is already in this heat']);
      expect(page.cell('Assign Judge', '6:00 PM')).toBeTruthy();
    });
  });
});
