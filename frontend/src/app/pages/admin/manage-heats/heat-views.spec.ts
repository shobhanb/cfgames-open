import {
  fakeAssignment,
  fakeAthlete,
  fakeHeat,
  fakeJudge,
  fakePreferences,
} from 'src/app/testing/fake-heats-api';
import {
  buildHeatGroups,
  countAssignments,
  countJudges,
  describePreferences,
  findConflicts,
  findDuplicateAthletes,
  groupByHeat,
  matchesSearch,
  summarizePreferences,
} from './heat-views';

const asha = fakeAthlete(1, 'Asha Rao');
const ravi = fakeAthlete(2, 'Ravi Kumar');
const meera = fakeAthlete(3, 'Meera Shah');
const ravisJudging = fakeJudge(2, 'Ravi Kumar');
const guestJudge = fakeJudge(90, 'Guest Judge');
const fri1730 = fakeHeat('Fri PM', '17:30');
const fri1800 = fakeHeat('Fri PM', '18:00');
const sat0600 = fakeHeat('Sat AM', '06:00');

describe('heat views', () => {
  describe('matchesSearch', () => {
    const row = fakeAssignment(fri1730, asha, guestJudge);

    it('finds part of the athlete or judge name in any case', () => {
      expect(matchesSearch(row, 'ASHA')).toBeTrue();
      expect(matchesSearch(row, ' guest ')).toBeTrue();
      expect(matchesSearch(row, 'ravi')).toBeFalse();
    });

    it('matches everything when there is no search', () => {
      expect(matchesSearch(row, '  ')).toBeTrue();
      expect(matchesSearch(fakeAssignment(fri1730, null), '')).toBeTrue();
    });

    it('does not match an empty row to a name', () => {
      expect(matchesSearch(fakeAssignment(fri1730, null), 'a')).toBeFalse();
    });
  });

  it('finds athletes entered in more than one heat', () => {
    const rows = [
      fakeAssignment(fri1730, asha),
      fakeAssignment(sat0600, asha),
      fakeAssignment(fri1730, ravi),
      fakeAssignment(fri1800, null),
      fakeAssignment(sat0600, null),
    ];

    expect(findDuplicateAthletes(rows)).toEqual(new Set([1]));
  });

  it('finds people who compete and judge in the same heat', () => {
    const rows = [
      fakeAssignment(fri1730, asha, ravisJudging),
      fakeAssignment(fri1730, ravi, guestJudge),
    ];

    expect(findConflicts(rows)).toEqual(new Set([2]));
    expect(findConflicts([rows[0]])).toEqual(new Set());
  });

  it('lists preferences in order of preference, not in the order they arrive', () => {
    const rows = fakePreferences(asha, 'Fri PM', 'Sat AM', 'NA').reverse();

    expect(describePreferences(rows).get(1)).toBe('Fri PM, Sat AM, NA');
  });

  describe('buildHeatGroups', () => {
    const rows = [
      fakeAssignment(fri1800, asha, ravisJudging, { is_locked: true }),
      fakeAssignment(fri1800, ravi, guestJudge),
      fakeAssignment(sat0600, meera, null, { is_published: true }),
    ];
    const groups = buildHeatGroups(
      [sat0600, fri1800, fri1730],
      groupByHeat(rows),
      new Set([3]),
      (id) => `preferences of ${id}`,
    );

    it('groups by short name and sorts each group by start time', () => {
      expect(
        groups.map((g) => [g.shortName, g.heats.map((view) => view.heat.id)]),
      ).toEqual([
        ['Sat AM', ['Sat 06:00']],
        ['Fri PM', ['Fri 17:30', 'Fri 18:00']],
      ]);
    });

    it('takes the state of a heat from its first row', () => {
      const [saturday, friday] = groups;
      const states = [...saturday.heats, ...friday.heats].map((view) => [
        view.locked,
        view.published,
      ]);

      // Saturday is published, the empty Friday heat is neither, and 18:00 is locked.
      expect(states).toEqual([
        [false, true],
        [false, false],
        [true, false],
      ]);
    });

    it('marks duplicates on the athlete and conflicts on both sides', () => {
      const marks = groups
        .flatMap((group) => group.heats)
        .flatMap((view) => view.assignments)
        .map((row) => [
          row.assignment.athlete_name,
          row.athleteConflict,
          row.judgeConflict,
          row.preferences,
        ]);

      expect(marks).toEqual([
        ['Meera Shah', true, false, 'preferences of 3'],
        ['Asha Rao', false, true, 'preferences of 1'],
        ['Ravi Kumar', true, false, 'preferences of 2'],
      ]);
    });
  });

  it('counts people once and gaps every time', () => {
    const rows = [
      fakeAssignment(fri1730, asha, guestJudge),
      fakeAssignment(sat0600, asha, guestJudge),
      fakeAssignment(fri1730, ravi),
      fakeAssignment(sat0600, null, ravisJudging),
      fakeAssignment(sat0600, null),
    ];

    expect(countAssignments(rows)).toEqual({
      athletes: 2,
      judges: 2,
      missingAthletes: 2,
      missingJudges: 2,
    });
    expect(countAssignments([])).toEqual({
      athletes: 0,
      judges: 0,
      missingAthletes: 0,
      missingJudges: 0,
    });
  });

  it('counts judges, most heats first', () => {
    expect(countJudges(['Ravi', 'Guest', 'Asha', 'Guest'])).toEqual([
      { judgeName: 'Guest', count: 2 },
      { judgeName: 'Ravi', count: 1 },
      { judgeName: 'Asha', count: 1 },
    ]);
  });

  it('summarizes first preferences of known athletes', () => {
    const stranger = fakeAthlete(99, 'Not In The List');
    const preferences = [
      ...fakePreferences(ravi, 'Sat AM', 'Fri PM').reverse(),
      ...fakePreferences(asha, 'Fri PM'),
      ...fakePreferences(meera, 'Sat AM'),
      ...fakePreferences(stranger, 'Sun AM'),
    ];

    const { athletePrefs, summary } = summarizePreferences(preferences, [
      asha,
      ravi,
      meera,
    ]);

    expect(summary).toEqual([
      { heat: 'Sat AM', count: 2 },
      { heat: 'Fri PM', count: 1 },
    ]);
    expect(athletePrefs.map((entry) => entry.athleteName)).toEqual([
      'Asha Rao',
      'Ravi Kumar',
      'Meera Shah',
    ]);
    expect(athletePrefs[1].preferences).toEqual(['Sat AM', 'Fri PM']);
  });
});
