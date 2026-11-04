import { Routes } from '@angular/router';
import { userGuard } from '../../guards/user.guard';
import { judgeUserGuard } from '../../guards/judge-user.guard';

export const meRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./me-tab.page').then((c) => c.MeTabPage),
    canActivate: [userGuard],
  },
  {
    path: 'my-scores',
    loadComponent: () =>
      import('./my-scores/my-scores.page').then((c) => c.MyScoresPage),
    canActivate: [userGuard],
  },
  {
    path: 'appreciation',
    loadComponent: () =>
      import('./appreciation/appreciation.page').then((c) => c.AppreciationPage),
    canActivate: [userGuard],
  },
  {
    path: 'appreciation/:year/:ordinal',
    loadComponent: () =>
      import('./appreciation/edit-appreciation/edit-appreciation.component').then(
        (c) => c.EditAppreciationComponent
      ),
    canActivate: [userGuard],
  },
  {
    path: 'appreciation-text',
    loadComponent: () =>
      import('./my-appreciation-text/my-appreciation-text.page').then(
        (c) => c.MyAppreciationTextPage
      ),
    canActivate: [userGuard],
  },
  {
    path: 'schedule',
    loadComponent: () =>
      import('./schedule/schedule.page').then((c) => c.SchedulePage),
    canActivate: [userGuard],
  },
  {
    path: 'my-heats',
    loadComponent: () =>
      import('./my-heats/my-heats.page').then((c) => c.MyHeatsPage),
    canActivate: [userGuard],
  },
  {
    path: 'all-heats',
    loadComponent: () =>
      import('./all-heats/all-heats.page').then((c) => c.AllHeatsPage),
  },
  {
    path: 'judge-availability',
    loadComponent: () =>
      import('./judge-availability/judge-availability.page').then(
        (c) => c.JudgeAvailabilityPage
      ),
    canActivate: [judgeUserGuard],
  },
];
