import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Every route is rendered in the browser from the tenant-neutral shell
 * (index.csr.html). Build-time prerendering has no request hostname, so it
 * can only render the default gym, and every other subdomain would first
 * receive that gym's HTML.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '**', renderMode: RenderMode.Client },
];
