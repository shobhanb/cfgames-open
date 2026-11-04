import { Routes } from '@angular/router';
import { adminGuard } from '../../guards/admin.guard';

export const adminRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./admin-tab.page').then((c) => c.AdminTabPage),
    canActivate: [adminGuard],
  },
  {
    path: 'edit-teams',
    loadComponent: () =>
      import('./edit-teams/edit-teams.page').then((c) => c.EditTeamsPage),
    canActivate: [adminGuard],
  },
  {
    path: 'auto-assign-teams',
    loadComponent: () =>
      import('./auto-assign-teams/auto-assign-teams.page').then(
        (c) => c.AutoAssignTeamsPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'rename-teams',
    loadComponent: () =>
      import('./rename-teams/rename-teams.page').then((c) => c.RenameTeamsPage),
    canActivate: [adminGuard],
  },
  {
    path: 'judges',
    loadComponent: () =>
      import('./judges/judges.page').then((c) => c.JudgesPage),
    canActivate: [adminGuard],
  },
  {
    path: 'judge-availability-override',
    loadComponent: () =>
      import(
        './judge-availability-override/judge-availability-override.page'
      ).then((c) => c.JudgeAvailabilityOverridePage),
    canActivate: [adminGuard],
  },
  {
    path: 'heats',
    loadComponent: () => import('./heats/heats.page').then((c) => c.HeatsPage),
    canActivate: [adminGuard],
  },
  {
    path: 'manage-heats',
    loadComponent: () =>
      import('./manage-heats/manage-heats.page').then((c) => c.ManageHeatsPage),
    canActivate: [adminGuard],
  },
  {
    path: 'preferred-athletes',
    loadComponent: () =>
      import('./preferred-athletes/preferred-athletes.page').then(
        (c) => c.PreferredAthletesPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'schedule-override',
    loadComponent: () =>
      import('./schedule-pref/schedule-pref.page').then(
        (c) => c.SchedulePrefPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'appreciation-status',
    loadComponent: () =>
      import('./appreciation-status/appreciation-status.page').then(
        (c) => c.AppreciationStatusPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'appreciation-results',
    loadComponent: () =>
      import('./appreciation-results/appreciation-results.page').then(
        (c) => c.AppreciationResultsPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'appreciation-results/:year/:ordinal',
    loadComponent: () =>
      import(
        './appreciation-results/appreciation-result/appreciation-result.page'
      ).then((c) => c.AppreciationResultPage),
    canActivate: [adminGuard],
  },
  {
    path: 'appreciation-results/:year/:ordinal/:crossfitId',
    loadComponent: () =>
      import(
        './appreciation-results/appreciation-result/appreciation-detail/appreciation-detail.page'
      ).then((c) => c.AppreciationDetailPage),
    canActivate: [adminGuard],
  },
  {
    path: 'individual-side-scores',
    loadComponent: () =>
      import('./individual-side-score/individual-side-score.page').then(
        (c) => c.IndividualSideScorePage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'attendance',
    loadComponent: () =>
      import('./attendance/attendance.page').then((c) => c.AttendancePage),
    canActivate: [adminGuard],
  },
  {
    path: 'side-scores',
    loadComponent: () =>
      import('./side-scores/side-scores.page').then((c) => c.SideScoresPage),
    canActivate: [adminGuard],
  },
  {
    path: 'cf-events',
    loadComponent: () =>
      import('./cf-events/cf-events.page').then((c) => c.CfEventsPage),
    canActivate: [adminGuard],
  },
  {
    path: 'cfdata-refresh',
    loadComponent: () =>
      import('./cfdata-refresh/cfdata-refresh.page').then(
        (c) => c.CfdataRefreshPage
      ),
    canActivate: [adminGuard],
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./users/users.page').then((c) => c.UsersPage),
    canActivate: [adminGuard],
  },
  {
    path: 'blog',
    loadComponent: () => import('./blog/blog.page').then((c) => c.BlogPage),
    canActivate: [adminGuard],
  },
];
