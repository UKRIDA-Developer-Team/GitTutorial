/**
 * Injects the on-demand app routes only when DEPLOY_TARGET=dynamic.
 * The static build must not contain routes that require an adapter.
 */
export default function appRoutes() {
  return {
    name: 'app-routes',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        injectRoute({
          pattern: '/app/[...slug]',
          entrypoint: './dynamic/app/[...slug].astro',
        });
        injectRoute({
          pattern: '/api/[...slug]',
          entrypoint: './dynamic/api/[...slug].ts',
        });
      },
    },
  };
}
