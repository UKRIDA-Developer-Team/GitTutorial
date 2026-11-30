import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import appRoutes from '../scripts/integrations/app-routes.mjs';

const dynamic = process.env.DEPLOY_TARGET === 'dynamic';
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// The Cloudflare adapter pulls in wrangler/workerd at import time, so the
// static build must not load it. Only the dynamic build needs an adapter.
const adapter = dynamic
  ? (
      await import('@astrojs/cloudflare')
    ).default({
      // Prerender in Node so the build does not depend on the workerd binary.
      prerenderEnvironment: 'node',
      imageService: 'passthrough',
    })
  : undefined;

export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH ?? '/',
  outDir: '../dist',
  adapter,
  // The site stores progress in localStorage; it does not use server sessions.
  session: false,
  integrations: dynamic ? [appRoutes()] : [],
  vite: {
    server: {
      fs: {
        allow: [repoRoot],
      },
    },
    resolve: {
      alias: {
        '@shared': `${repoRoot}shared`,
        '@generated': `${repoRoot}site/src/generated`,
      },
    },
  },
});
