import type { APIContext, APIRoute } from 'astro';
import { handleMediaApi, readServerEnv } from '../../src/server/media-api';

export const prerender = false;

async function route(context: APIContext): Promise<Response> {
  const slug = context.params.slug ?? '';
  const segments = slug.split('/').filter(Boolean);

  if (segments[0] === 'media') {
    return handleMediaApi(
      context.request,
      segments.slice(1).join('/'),
      readServerEnv(context.locals),
    );
  }

  if (context.request.method === 'GET') {
    return new Response(
      JSON.stringify({
        ok: true,
        route: `/api/${slug}`,
      }),
      {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      },
    );
  }

  return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
    status: 405,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      Allow: 'GET',
    },
  });
}

export const GET: APIRoute = route;
export const POST: APIRoute = route;
export const DELETE: APIRoute = route;
export const PUT: APIRoute = route;
export const PATCH: APIRoute = route;
