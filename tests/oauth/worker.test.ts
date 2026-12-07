import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleRequest, type Env } from '../../workers/oauth/src';
import { createState } from '../../workers/oauth/src/state';

const ORIGIN = 'https://oauth.example.com';
const SECRET = 'test-secret';

const env: Env = {
  GITHUB_CLIENT_ID: 'client-id',
  GITHUB_CLIENT_SECRET: SECRET,
  ALLOWED_ORIGINS: 'https://cms.example.com, https://dev.example.com/',
};

const request = (path: string): Request => new Request(`${ORIGIN}${path}`);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /auth', () => {
  it('redirects to GitHub with the client, scope, state, and callback', async () => {
    const response = await handleRequest(request('/auth?provider=github&site_id=example'), env);

    expect(response.status).toBe(302);

    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.origin).toBe('https://github.com');
    expect(location.pathname).toBe('/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe('client-id');
    expect(location.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/callback`);
    expect(location.searchParams.get('scope')).toBe('repo');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('honours a requested scope and defaults to GitHub', async () => {
    const response = await handleRequest(request('/auth?scope=public_repo'), env);
    const location = new URL(response.headers.get('Location') ?? '');

    expect(location.searchParams.get('scope')).toBe('public_repo');
  });

  it('rejects unsupported providers before redirecting', async () => {
    const response = await handleRequest(request('/auth?provider=gitlab'), env);
    const body = await response.text();

    expect(response.status).toBe(400);
    expect(body).toContain('only supports GitHub');
    expect(body).not.toContain('github.com/login/oauth');
  });

  it('fails with a readable message when credentials are missing', async () => {
    const response = await handleRequest(request('/auth'), {});
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).toContain('GITHUB_CLIENT_ID');
    expect(body).toContain('GITHUB_CLIENT_SECRET');
  });

  it('fails with a readable message when no origin is allowed', async () => {
    const response = await handleRequest(request('/auth'), {
      ...env,
      ALLOWED_ORIGINS: 'not a url',
    });
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).toContain('ALLOWED_ORIGINS');
  });
});

describe('GET /callback', () => {
  it('exchanges the code and hands the token to an allowed origin', async () => {
    const state = await createState(SECRET);
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ access_token: 'github-token', token_type: 'bearer' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      env,
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('authorization:github:success:');
    expect(body).toContain('github-token');
    expect(body).toContain('https://cms.example.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    });
    const form = new URLSearchParams(String(init.body));
    expect(form.get('client_id')).toBe('client-id');
    expect(form.get('client_secret')).toBe(SECRET);
    expect(form.get('code')).toBe('abc');
    expect(form.get('redirect_uri')).toBe('https://oauth.example.com/callback');
  });

  it('rejects a missing state before calling GitHub', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await handleRequest(request('/callback?code=abc'), env);
    const body = await response.text();

    expect(response.status).toBe(400);
    expect(body).toContain('expired or was tampered with');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an expired state', async () => {
    const state = await createState(SECRET, Date.now() - 11 * 60 * 1000);
    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      env,
    );

    expect(response.status).toBe(400);
  });

  it('reports a GitHub cancellation without calling the token endpoint', async () => {
    const state = await createState(SECRET);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await handleRequest(
      request(
        `/callback?error=access_denied&error_description=The%20user%20denied%20access&state=${encodeURIComponent(state)}`,
      ),
      env,
    );
    const body = await response.text();

    expect(response.status).toBe(400);
    expect(body).toContain('The user denied access');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a missing code', async () => {
    const state = await createState(SECRET);
    const response = await handleRequest(
      request(`/callback?state=${encodeURIComponent(state)}`),
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toContain('did not return a login code');
  });

  it('reports a GitHub error response', async () => {
    const state = await createState(SECRET);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: 'bad_verification_code',
            error_description: 'The code passed is incorrect or expired.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const response = await handleRequest(
      request(`/callback?code=bad&state=${encodeURIComponent(state)}`),
      env,
    );

    expect(response.status).toBe(502);
    await expect(response.text()).resolves.toContain('The code passed is incorrect or expired.');
  });

  it('reports an unreadable GitHub response', async () => {
    const state = await createState(SECRET);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>oops</html>', { status: 502 })),
    );

    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      env,
    );

    expect(response.status).toBe(502);
    await expect(response.text()).resolves.toContain('unreadable response');
  });

  it('reports a network failure', async () => {
    const state = await createState(SECRET);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );

    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      env,
    );

    expect(response.status).toBe(502);
    await expect(response.text()).resolves.toContain('Could not reach GitHub');
  });

  it('does not render a token when GitHub returns none', async () => {
    const state = await createState(SECRET);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ token_type: 'bearer' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      env,
    );
    const body = await response.text();

    expect(response.status).toBe(502);
    expect(body).toContain('did not return an access token');
    expect(body).not.toContain('authorization:github:success:');
  });

  it('fails closed when the allow list is empty', async () => {
    const state = await createState(SECRET);
    const response = await handleRequest(
      request(`/callback?code=abc&state=${encodeURIComponent(state)}`),
      { ...env, ALLOWED_ORIGINS: '' },
    );
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).toContain('ALLOWED_ORIGINS');
    expect(body).not.toContain('github-token');
  });
});

describe('other routes', () => {
  it('serves a setup page at the root', async () => {
    const response = await handleRequest(request('/'), env);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('GitTutorial OAuth proxy');
    expect(body).toContain('/callback');
  });

  it('returns 404 for unknown routes', async () => {
    const response = await handleRequest(request('/refresh'), env);

    expect(response.status).toBe(404);
  });

  it('rejects non-GET requests', async () => {
    const response = await handleRequest(
      new Request(`${ORIGIN}/auth`, { method: 'POST' }),
      env,
    );

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET');
  });

  it('sets no-store and a restrictive content security policy', async () => {
    const response = await handleRequest(request('/'), env);

    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
  });
});
