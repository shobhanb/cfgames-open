import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Tabs-based app: public tab roots are prerendered. Auth and nested
 * me/admin/param routes stay client-only. Prerender uses default tenant (cfmf).
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'home', renderMode: RenderMode.Prerender },
  { path: 'leaderboard', renderMode: RenderMode.Prerender },
  { path: 'team-scores', renderMode: RenderMode.Prerender },
  { path: 'individual-scores', renderMode: RenderMode.Prerender },
  { path: '', renderMode: RenderMode.Client },
  { path: 'auth/**', renderMode: RenderMode.Client },
  { path: 'me/**', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Client },
];
