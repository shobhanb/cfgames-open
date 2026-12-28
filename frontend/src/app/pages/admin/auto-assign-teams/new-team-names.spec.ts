import {
  cleanTeamName,
  countByTeam,
  isLeftOutOfScoring,
  newTeamNameProblem,
  teamNameKey,
} from './new-team-names';

const existing = ['Independent', '1. Red', '2. Red', 'Peg, Legs and Co'];
const source = 'Independent';

describe('new team names', () => {
  describe('cleanTeamName', () => {
    it('trims and collapses spaces', () => {
      expect(cleanTeamName('  Red   Team ')).toBe('Red Team');
    });

    it('keeps a comma inside the name', () => {
      expect(cleanTeamName('  Peg, Legs and Co ')).toBe('Peg, Legs and Co');
    });
  });

  describe('teamNameKey', () => {
    it('ignores a leading number and case', () => {
      expect(teamNameKey('1. Red')).toBe(teamNameKey('red'));
      expect(teamNameKey('  2. RED ')).toBe('red');
    });

    it('does not split on commas', () => {
      expect(teamNameKey('1. Peg, Legs and Co')).toBe('peg, legs and co');
    });
  });

  describe('newTeamNameProblem', () => {
    it('accepts a new name, including one with a comma', () => {
      expect(newTeamNameProblem('Blue', existing, [], source)).toBeNull();
      expect(
        newTeamNameProblem('  Night, Shift ', existing, [], source),
      ).toBeNull();
    });

    it('refuses the source team, even with extra spaces', () => {
      expect(newTeamNameProblem('Independent', existing, [], source)).toBe(
        'The team you assign from cannot also be a team you assign to.',
      );
      expect(newTeamNameProblem('  Independent  ', existing, [], source)).toBe(
        'The team you assign from cannot also be a team you assign to.',
      );
    });

    it('refuses a blank name or a name that is only a number', () => {
      expect(newTeamNameProblem('  ', existing, [], source)).toBe(
        'A team name needs more than a number or spaces.',
      );
      expect(newTeamNameProblem('7', existing, [], source)).toBe(
        'A team name needs more than a number or spaces.',
      );
    });

    it('refuses a name longer than 60 characters', () => {
      expect(newTeamNameProblem('A'.repeat(61), existing, [], source)).toBe(
        'Team names can have at most 60 characters.',
      );
      expect(newTeamNameProblem('A'.repeat(60), existing, [], source)).toBeNull();
    });

    it('refuses a new name that looks like an existing team', () => {
      expect(newTeamNameProblem('red', existing, [], source)).toBe(
        '"red" looks the same as the team "2. Red". Choose that team instead.',
      );
      expect(newTeamNameProblem('independent', existing, [], source)).toBe(
        '"independent" looks the same as the team "Independent". Choose that team instead.',
      );
    });

    it('accepts an exact existing team that is not the source', () => {
      expect(newTeamNameProblem('1. Red', existing, [], source)).toBeNull();
    });

    it('refuses two added names that would look the same', () => {
      expect(
        newTeamNameProblem('red  team', existing, ['Red Team'], source),
      ).toBe('"red team" and "Red Team" would look the same on the leaderboard.');
    });

    it('refuses adding the same cleaned name twice', () => {
      expect(
        newTeamNameProblem('  Red Team ', existing, ['Red Team'], source),
      ).toBe(
        '"Red Team" and "Red Team" would look the same on the leaderboard.',
      );
    });
  });

  describe('isLeftOutOfScoring', () => {
    it('is true only for the backend IGNORE_TEAMS names', () => {
      expect(isLeftOutOfScoring('Short-put Bai-kar')).toBeTrue();
      expect(isLeftOutOfScoring('Admin')).toBeTrue();
      expect(isLeftOutOfScoring('Coaches')).toBeTrue();
      expect(isLeftOutOfScoring('Other')).toBeTrue();
      expect(isLeftOutOfScoring('zz')).toBeTrue();
      expect(isLeftOutOfScoring('Independent')).toBeFalse();
      expect(isLeftOutOfScoring('admin')).toBeFalse();
    });
  });

  describe('countByTeam', () => {
    it('counts in target order and includes a team with zero athletes', () => {
      expect(
        countByTeam(
          [
            { name: 'Asha', team_name: 'Blue' },
            { name: 'Ravi', team_name: 'Red' },
            { name: 'Meera', team_name: 'Blue' },
          ],
          ['Red', 'Blue', 'Green'],
        ),
      ).toEqual([
        { team: 'Red', count: 1 },
        { team: 'Blue', count: 2 },
        { team: 'Green', count: 0 },
      ]);
    });
  });
});
