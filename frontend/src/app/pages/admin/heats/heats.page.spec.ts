import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { apiHeatsSetupModel } from 'src/app/api/models';
import { FakeHeatsApi, fakeHeat } from 'src/app/testing/fake-heats-api';
import { HeatPageDriver } from 'src/app/testing/heat-page-driver';
import { HeatsPage } from './heats.page';

function setup(short_name: string, start_time: string): apiHeatsSetupModel {
  return {
    id: short_name,
    affiliate_id: 31316,
    short_name,
    start_time,
    end_time: '20:00',
    interval: 30,
    max_athletes: 10,
  };
}

describe('HeatsPage', () => {
  let api: FakeHeatsApi;
  let page: HeatPageDriver<HeatsPage>;

  beforeEach(() => {
    api = new FakeHeatsApi();
    api.heatsSetup = [setup('Sat AM', '06:00'), setup('Fri PM', '17:30')];
  });

  async function openFirstEvent(): Promise<void> {
    page = await HeatPageDriver.open(HeatsPage, api);
    await page.chooseEvent(api.events[0]);
    api.requests.length = 0;
  }

  it('waits for an event to be chosen', async () => {
    page = await HeatPageDriver.open(HeatsPage, api);

    expect(page.text).toContain('Please select an event to manage heats.');
    expect(page.text).not.toContain('Heat Configuration');
  });

  it('shows the setup in weekend order and the heats of the event', async () => {
    api.heats = [
      fakeHeat('Fri PM', '18:00', { max_athletes: 8 }),
      fakeHeat('Fri PM', '17:30', { ordinal: 2, id: 'event 2' }),
    ];
    await openFirstEvent();

    expect(page.text).toMatch(/Fri PM 17:30 - 20:00 .* Sat AM 06:00 - 20:00/);
    expect(page.text).toContain('Heats for 26.1 1');
    expect(page.text).toContain('Fri 27 Feb, 6:00 PM Max Athletes: 8');
  });

  it('generates heats from the setup', async () => {
    await openFirstEvent();
    await page.click('Generate Heats');

    expect(api.requests).toEqual([
      'POST /heats/generate?affiliate_id=31316&year=2026&ordinal=1',
      'GET /heats/filter/2026/31316/1',
    ]);
    expect(page.toasts).toEqual(['2 heats created successfully']);
    expect(page.text).toContain('Sat 28 Feb, 6:00 AM');
  });

  it('shows why heats could not be generated', async () => {
    spyOn(console, 'error');
    await openFirstEvent();
    api.failNext('POST /heats/generate', 'Heats already exist');
    await page.click('Generate Heats');

    expect(page.toasts).toEqual(['Error generating heats: Heats already exist']);
  });

  it('does not generate heats for an event without a start date', async () => {
    api.events[0].start_date = null;
    await openFirstEvent();
    await page.click('Generate Heats');

    expect(page.toasts).toEqual(['Event has no start date configured']);
    expect(api.changes).toEqual([]);
  });

  it('cannot generate heats without a setup', async () => {
    api.heatsSetup = [];
    await openFirstEvent();

    expect(page.isDisabled('Generate Heats')).toBeTrue();
    expect(page.text).toContain('No heat setup found.');
  });

  it('adds a heat, with ten athletes unless told otherwise', async () => {
    await openFirstEvent();
    page.willAnswer('Add', { shortName: 'Fri AM', startTime: '2026-02-27T07:00', maxAthletes: '' });
    await page.click('Add Heat');

    expect(api.changes).toEqual([
      'POST /heats/ {"year":2026,"affiliate_id":31316,"ordinal":1,"start_time":"2026-02-27T07:00","short_name":"Fri AM","max_athletes":10}',
    ]);
  });

  it('asks for a name and time before adding a heat', async () => {
    await openFirstEvent();
    page.willAnswer('Add', { shortName: '', startTime: '2026-02-27T07:00' });
    await page.click('Add Heat');

    expect(page.toasts).toEqual(['Please fill all fields']);
    expect(api.changes).toEqual([]);
  });

  describe('with heats', () => {
    beforeEach(async () => {
      api.heats = [fakeHeat('Fri PM', '17:30'), fakeHeat('Fri PM', '18:00')];
      await openFirstEvent();
    });

    it('changes a heat', async () => {
      page.willAnswer('Update', { startTime: '2026-02-27T17:45', maxAthletes: '6' });
      await page.clickIcon('create-outline', '5:30 PM');

      expect(page.alerts[0].inputs?.map(({ value }) => value)).toEqual(['2026-02-27T17:30', 10]);
      expect(api.changes).toEqual([
        'PATCH /heats/2026/31316/1/2026-02-27T17:30:00 {"start_time":"2026-02-27T17:45","max_athletes":6}',
      ]);
      expect(page.text).toContain('5:45 PM Max Athletes: 6');
    });

    it('deletes one heat after confirming', async () => {
      page.willAnswer('Cancel');
      await page.clickIcon('trash-outline', '5:30 PM');
      expect(api.changes).toEqual([]);

      page.willAnswer('Delete');
      await page.clickIcon('trash-outline', '5:30 PM');
      expect(api.changes).toEqual(['DELETE /heats/2026/31316/1/2026-02-27T17:30:00']);
      expect(page.toasts).toEqual(['Heat deleted successfully']);
    });

    it('deletes all heats after confirming', async () => {
      page.willAnswer('Delete All');
      await page.click('Delete All');

      expect(page.alerts[0].message).toBe('Delete all 2 heats for 26.1?');
      expect(api.changes).toEqual(['DELETE /heats/bulk?affiliate_id=31316&year=2026&ordinal=1']);
      expect(page.toasts).toEqual(['All 2 heats deleted successfully']);
      expect(page.text).toContain('No heats found.');
    });
  });

  it('saves changes to the setup', async () => {
    await openFirstEvent();
    const modals = TestBed.inject(ModalController);
    await page.clickIcon('create-outline', 'Fri PM');
    const modal = await page.waitFor(() => modals.getTop());
    await modal.dismiss(
      { startTime: '18:00', endTime: '19:30', interval: 20, maxAthletes: 8 },
      'confirm',
    );
    await page.waitFor(async () => page.toasts.length > 0);

    expect(api.changes).toEqual([
      'PATCH /heats_setup/Fri PM {"start_time":"18:00:00","end_time":"19:30:00","interval":20,"max_athletes":8}',
    ]);
    expect(page.toasts).toEqual(['Heat configuration updated successfully']);
    expect(page.text).toContain('Fri PM 18:00 - 19:30');
  });
});
