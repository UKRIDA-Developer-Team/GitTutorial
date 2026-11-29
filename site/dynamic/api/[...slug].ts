import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ params }) => {
  return new Response(
    JSON.stringify({
      ok: true,
      route: `/api/${params.slug ?? ''}`,
    }),
    {
      headers: { 'content-type': 'application/json; charset=utf-8' },
    },
  );
};
