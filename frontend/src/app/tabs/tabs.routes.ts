import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { userGuard } from '../guards/user.guard';
import { adminGuard } from '../guards/admin.guard';
import { judgeUserGuard } from '../guards/judge-user.guard';

export const tabsRoutes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      {
        path: 'home',
        loadComponent: () =>
          import('../pages/public/home/home-tab.page').then(
            (c) => c.HomeTabPage
          ),
      },
      {
        path: 'leaderboard',
        loadComponent: () =>
          import('../pages/public/leaderboard/leaderboard-tab.page').then(
            (c) => c.LeaderboardTabPage
          ),
      },
      {
        path: 'leaderboard/:year/:ordinal',
        loadComponent: () =>
          import(
            '../pages/public/leaderboard/leaderboard/leaderboard.page'
          ).then((c) => c.LeaderboardPage),
      },
      {
        path: 'team-scores',
        loadComponent: () =>
          import('../pages/public/team-scores/team-scores-tab.page').then(
            (c) => c.TeamScoresTabPage
          ),
      },
      {
        path: 'team-scores/team-info',
        loadComponent: () =>
          import('../pages/public/team-scores/my-team/my-team.page').then(
            (c) => c.MyTeamPage
          ),
      },
      {
        path: 'team-scores/:year/:ordinal',
        loadComponent: () =>
          import(
            '../pages/public/team-scores/team-scores/team-scores.page'
          ).then((c) => c.TeamScoresPage),
      },
      {
        path: 'individual-scores',
        loadComponent: () =>
          import(
            '../pages/public/individual-scores/individual-scores-tab.page'
          ).then((c) => c.IndividualScoresTabPage),
      },
      {
        path: 'individual-scores/:year/:ordinal',
        loadComponent: () =>
          import(
            '../pages/public/individual-scores/individual-scores/individual-scores.page'
          ).then((c) => c.IndividualScoresPage),
      },
      {
        path: 'me',
        loadComponent: () =>
          import('../pages/me/me-tab.page').then((c) => c.MeTabPage),
        canActivate: [userGuard],
      },
      {
        path: 'me/my-scores',
        loadComponent: () =>
          import('../pages/me/my-scores/my-scores.page').then(
            (c) => c.MyScoresPage
          ),
        canActivate: [userGuard],
      },
      {
        path: 'me/appreciation',
        loadComponent: () =>
          import('../pages/me/appreciation/appreciation.page').then(
            (c) => c.AppreciationPage
          ),
        canActivate: [userGuard],
      },
      {
        path: 'me/appreciation/:year/:ordinal',
        loadComponent: () =>
          import(
            '../pages/me/appreciation/edit-appreciation/edit-appreciation.component'
          ).then((c) => c.EditAppreciationComponent),
        canActivate: [userGuard],
      },
      {
        path: 'me/appreciation-text',
        loadComponent: () =>
          import(
            '../pages/me/my-appreciation-text/my-appreciation-text.page'
          ).then((c) => c.MyAppreciationTextPage),
        canActivate: [userGuard],
      },
      {
        path: 'me/schedule',
        loadComponent: () =>
          import('../pages/me/schedule/schedule.page').then(
            (c) => c.SchedulePage
          ),
        canActivate: [userGuard],
      },
      {
        path: 'me/my-heats',
        loadComponent: () =>
          import('../pages/me/my-heats/my-heats.page').then(
            (c) => c.MyHeatsPage
          ),
        canActivate: [userGuard],
      },
      {
        path: 'me/all-heats',
        loadComponent: () =>
          import('../pages/me/all-heats/all-heats.page').then(
            (c) => c.AllHeatsPage
          ),
      },
      {
        path: 'me/judge-availability',
        loadComponent: () =>
          import('../pages/me/judge-availability/judge-availability.page').then(
            (c) => c.JudgeAvailabilityPage
          ),
        canActivate: [judgeUserGuard],
      },
      {
        path: 'admin',
        loadComponent: () =>
          import('../pages/admin/admin-tab.page').then((c) => c.AdminTabPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/edit-teams',
        loadComponent: () =>
          import('../pages/admin/edit-teams/edit-teams.page').then(
            (c) => c.EditTeamsPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/auto-assign-teams',
        loadComponent: () =>
          import(
            '../pages/admin/auto-assign-teams/auto-assign-teams.page'
          ).then((c) => c.AutoAssignTeamsPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/rename-teams',
        loadComponent: () =>
          import('../pages/admin/rename-teams/rename-teams.page').then(
            (c) => c.RenameTeamsPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/judges',
        loadComponent: () =>
          import('../pages/admin/judges/judges.page').then((c) => c.JudgesPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/judge-availability-override',
        loadComponent: () =>
          import(
            '../pages/admin/judge-availability-override/judge-availability-override.page'
          ).then((c) => c.JudgeAvailabilityOverridePage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/heats',
        loadComponent: () =>
          import('../pages/admin/heats/heats.page').then((c) => c.HeatsPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/manage-heats',
        loadComponent: () =>
          import('../pages/admin/manage-heats/manage-heats.page').then(
            (c) => c.ManageHeatsPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/preferred-athletes',
        loadComponent: () =>
          import(
            '../pages/admin/preferred-athletes/preferred-athletes.page'
          ).then((c) => c.PreferredAthletesPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/schedule-override',
        loadComponent: () =>
          import('../pages/admin/schedule-pref/schedule-pref.page').then(
            (c) => c.SchedulePrefPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/appreciation-status',
        loadComponent: () =>
          import(
            '../pages/admin/appreciation-status/appreciation-status.page'
          ).then((c) => c.AppreciationStatusPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/appreciation-results',
        loadComponent: () =>
          import(
            '../pages/admin/appreciation-results/appreciation-results.page'
          ).then((c) => c.AppreciationResultsPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/appreciation-results/:year/:ordinal',
        loadComponent: () =>
          import(
            '../pages/admin/appreciation-results/appreciation-result/appreciation-result.page'
          ).then((c) => c.AppreciationResultPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/appreciation-results/:year/:ordinal/:crossfitId',
        loadComponent: () =>
          import(
            '../pages/admin/appreciation-results/appreciation-result/appreciation-detail/appreciation-detail.page'
          ).then((c) => c.AppreciationDetailPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/individual-side-scores',
        loadComponent: () =>
          import(
            '../pages/admin/individual-side-score/individual-side-score.page'
          ).then((c) => c.IndividualSideScorePage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/attendance',
        loadComponent: () =>
          import('../pages/admin/attendance/attendance.page').then(
            (c) => c.AttendancePage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/side-scores',
        loadComponent: () =>
          import('../pages/admin/side-scores/side-scores.page').then(
            (c) => c.SideScoresPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/cf-events',
        loadComponent: () =>
          import('../pages/admin/cf-events/cf-events.page').then(
            (c) => c.CfEventsPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/cfdata-refresh',
        loadComponent: () =>
          import('../pages/admin/cfdata-refresh/cfdata-refresh.page').then(
            (c) => c.CfdataRefreshPage
          ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/users',
        loadComponent: () =>
          import('../pages/admin/users/users.page').then((c) => c.UsersPage),
        canActivate: [adminGuard],
      },
      {
        path: 'admin/blog',
        loadComponent: () =>
          import('../pages/admin/blog/blog.page').then((c) => c.BlogPage),
        canActivate: [adminGuard],
      },
      {
        path: '',
        redirectTo: '/home',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    redirectTo: '/home',
    pathMatch: 'full',
  },
];
