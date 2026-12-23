import { apiHeatsSetupModel } from 'src/app/api/models';
import { fakeHeat } from 'src/app/testing/fake-heats-api';
import { compareSetups, groupHeatsBySession } from './heat-sessions';

function setup(short_name: string, start_time = '06:00'): apiHeatsSetupModel {
  return {
    id: `${short_name} ${start_time}`,
    affiliate_id: 31316,
    short_name,
    start_time,
    end_time: '10:00',
    interval: 30,
    max_athletes: 10,
  };
}

describe('heat sessions', () => {
  it('orders the setup as the weekend runs', () => {
    const names = ['Mon PM', 'Sun AM', 'Sat PM', 'Mon AM', 'Fri PM', 'Sat AM', 'Thu PM'];

    expect(
      names
        .map((name) => setup(name))
        .sort(compareSetups)
        .map(({ short_name }) => short_name),
    ).toEqual(['Thu PM', 'Fri PM', 'Sat AM', 'Sat PM', 'Sun AM', 'Mon AM', 'Mon PM']);
  });

  it('uses the start time when the name does not say morning or evening', () => {
    const setups = [setup('Sat Late', '18:00'), setup('Sat PM', '17:00'), setup('Sat Early', '05:00')];

    expect(setups.sort(compareSetups).map(({ short_name }) => short_name)).toEqual([
      'Sat Early',
      'Sat PM',
      'Sat Late',
    ]);
  });

  it('groups heats by session and sorts them by start time', () => {
    const heats = [
      fakeHeat('Sat AM', '06:30'),
      fakeHeat('Fri PM', '18:00'),
      fakeHeat('Sat AM', '06:00'),
    ];

    expect(
      groupHeatsBySession(heats).map((session) => [
        session.shortName,
        session.heats.map((heat) => heat.id),
      ]),
    ).toEqual([
      ['Sat AM', ['Sat 06:00', 'Sat 06:30']],
      ['Fri PM', ['Fri 18:00']],
    ]);
  });
});
