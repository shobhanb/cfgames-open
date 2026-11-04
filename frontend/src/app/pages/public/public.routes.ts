import { Routes } from '@angular/router';

export const publicRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./home/home-tab.page').then((c) => c.HomeTabPage),
  },
  {
    path: 'home',
    loadComponent: () =>
      import('./home/home-tab.page').then((c) => c.HomeTabPage),
  },
  {
    path: 'leaderboard',
    loadComponent: () =>
      import('./leaderboard/leaderboard-tab.page').then(
        (c) => c.LeaderboardTabPage
      ),
  },
  {
    path: 'leaderboard/:year/:ordinal',
    loadComponent: () =>
      import('./leaderboard/leaderboard/leaderboard.page').then(
        (c) => c.LeaderboardPage
      ),
  },
  {
    path: 'team-scores',
    loadComponent: () =>
      import('./team-scores/team-scores-tab.page').then(
        (c) => c.TeamScoresTabPage
      ),
  },
  {
    path: 'team-scores/team-info',
    loadComponent: () =>
      import('./team-scores/my-team/my-team.page').then((c) => c.MyTeamPage),
  },
  {
    path: 'team-scores/:year/:ordinal',
    loadComponent: () =>
      import('./team-scores/team-scores/team-scores.page').then(
        (c) => c.TeamScoresPage
      ),
  },
  {
    path: 'individual-scores',
    loadComponent: () =>
      import('./individual-scores/individual-scores-tab.page').then(
        (c) => c.IndividualScoresTabPage
      ),
  },
  {
    path: 'individual-scores/:year/:ordinal',
    loadComponent: () =>
      import(
        './individual-scores/individual-scores/individual-scores.page'
      ).then((c) => c.IndividualScoresPage),
  },
];
