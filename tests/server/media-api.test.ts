import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleMediaApi,
  readServerEnv,
  sealSession,
  unsealSession,
  type MediaApiEnv,
} from '../../site/src/server/media-api';
import {
  MEDIA_EDIT_VERSION,
  type MediaEditDocument,
} from '../../shared/media-editor/document';

const SECRET = 'test-session-secret';
const ORIGIN = 'https://site.example.com';
const ENV: MediaApiEnv = {
  SESSION_SECRET: SECRET,
  GITHUB_REPO: 'example/repo',
  GITHUB_BASE_BRANCH: 'development',
};

function document(overrides: Partial<MediaEditDocument> = {}): MediaEditDocument {
  return {
    version: MEDIA_EDIT_VERSION,
    course: 'sample-course',
    id: 'sample-episode',
    title: 'Sample episode',
    lesson: '01-commands',
    description: 'A short episode.',
    renders: [
      {
        render: 'video',
        kind: 'video',
        source: 'video/sample.mp4',
        duration: 10,
        transcript: 'transcript.yaml',
      },
    ],
    transcripts: {
      'transcript.yaml': {
        lang: 'en',
        label: 'English',
        cues: [{ start: 0, end: 4, text: 'A commit is a snapshot.' }],
      },
    },
    ...overrides,
  };
}

function request(
  action: string,
  init: RequestInit & { cookie?: string; origin?: string | null } = {},
): Request {
  const headers = new Headers(init.headers);
  if (init.cookie) {
    headers.set('Cookie', init.cookie);
  }
  if (init.origin !== null && init.origin !== undefined) {
    headers.set('Origin', init.origin);
  } else if (init.origin === undefined && init.method && init.method !== 'GET') {
    headers.set('Origin', ORIGIN);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return new Request(`${ORIGIN}/api/media/${action}`, { ...init, headers });
}

function jsonRequest(action: string, body: unknown, cookie?: string): Request {
  return request(action, {
    method: 'POST',
    body: JSON.stringify(body),
    ...(cookie ? { cookie } : {}),
  });
}

async function cookieFor(login = 'octocat', token = 'gh-token'): Promise<string> {
  const sealed = await sealSession(SECRET, {
    token,
    login,
    exp: Date.now() + 60_000,
  });
  return `gt_media_session=${sealed}`;
}

interface FetchCall {
  url: string;
  method: string;
  body?: unknown;
  headers: Headers;
}

function stubGitHub(
  respond: (call: FetchCall) => Response | Promise<Response>,
): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: FetchCall = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      ...(typeof init?.body === 'string'
        ? { body: JSON.parse(init.body) as unknown }
        : {}),
    };
    calls.push(call);
    return respond(call);
  });
  return calls;
}

function githubJson(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('readServerEnv', () => {
  it('prefers Worker runtime bindings and falls back to process env', () => {
    const previous = process.env.GITHUB_REPO;
    process.env.GITHUB_REPO = 'local/repo';
    try {
      const env = readServerEnv({
        runtime: {
          env: {
            SESSION_SECRET: ' runtime-secret ',
            GITHUB_REPO: 'runtime/repo',
          },
        },
      });

      expect(env).toEqual({
        SESSION_SECRET: 'runtime-secret',
        GITHUB_REPO: 'runtime/repo',
        GITHUB_BASE_BRANCH: undefined,
      });

      const local = readServerEnv(undefined);
      expect(local.GITHUB_REPO).toBe('local/repo');
    } finally {
      if (previous === undefined) {
        delete process.env.GITHUB_REPO;
      } else {
        process.env.GITHUB_REPO = previous;
      }
    }
  });
});

describe('media session encryption', () => {
  it('round-trips an unexpired payload', async () => {
    const exp = Date.now() + 60_000;
    const sealed = await sealSession(SECRET, { token: 'gh-token', login: 'octocat', exp });

    await expect(unsealSession(SECRET, sealed, exp - 10)).resolves.toEqual({
      token: 'gh-token',
      login: 'octocat',
      exp,
    });
  });

  it('rejects the wrong secret, malformed cookies, and expired payloads', async () => {
    const exp = Date.now() - 1;
    const expired = await sealSession(SECRET, { token: 'gh-token', login: 'octocat', exp });

    await expect(unsealSession(SECRET, expired, Date.now())).resolves.toBeNull();
    await expect(unsealSession('other-secret', expired, 0)).resolves.toBeNull();
    await expect(unsealSession(SECRET, 'not-a-cookie', 0)).resolves.toBeNull();
    await expect(unsealSession(SECRET, 'a.b.c', 0)).resolves.toBeNull();
  });
});

describe('handleMediaApi sessions', () => {
  it('reports an unconfigured deployment without failing', async () => {
    const response = await handleMediaApi(request('session'), 'session', {});

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ configured: false, authenticated: false });
  });

  it('reports configured but signed-out sessions', async () => {
    const response = await handleMediaApi(request('session'), 'session', ENV);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ configured: true, authenticated: false });
  });

  it('reads an authenticated session from the HttpOnly cookie', async () => {
    const response = await handleMediaApi(
      request('session', { cookie: await cookieFor() }),
      'session',
      ENV,
    );

    await expect(response.json()).resolves.toEqual({
      configured: true,
      authenticated: true,
      login: 'octocat',
    });
  });

  it('exchanges a GitHub token for an encrypted session cookie', async () => {
    const calls = stubGitHub((call) => {
      if (call.url.endsWith('/user')) {
        return githubJson({ login: 'octocat' });
      }
      if (call.url.endsWith('/repos/example/repo')) {
        return githubJson({ permissions: { push: true } });
      }
      return githubJson({ message: 'Unexpected' }, 500);
    });

    const response = await handleMediaApi(
      jsonRequest('session', { token: 'gh-token' }, undefined),
      'session',
      ENV,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      configured: true,
      authenticated: true,
      login: 'octocat',
    });
    const cookie = response.headers.get('Set-Cookie') ?? '';
    expect(cookie).toMatch(/^gt_media_session=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Secure');
    expect(cookie).not.toContain('gh-token');
    expect(calls[0]?.headers.get('Authorization')).toBe('Bearer gh-token');

    // The sealed cookie can be used immediately for a save/session request.
    const cookieValue = cookie.split(';')[0]!;
    const session = await handleMediaApi(request('session', { cookie: cookieValue }), 'session', ENV);
    await expect(session.json()).resolves.toMatchObject({
      authenticated: true,
      login: 'octocat',
    });
  });

  it('rejects missing tokens, bad tokens, and accounts without write access', async () => {
    const missing = await handleMediaApi(jsonRequest('session', {}), 'session', ENV);
    expect(missing.status).toBe(400);

    stubGitHub(() => githubJson({ message: 'Bad credentials' }, 401));
    const badToken = await handleMediaApi(
      jsonRequest('session', { token: 'bad' }),
      'session',
      ENV,
    );
    expect(badToken.status).toBe(401);

    stubGitHub((call) => {
      if (call.url.endsWith('/user')) {
        return githubJson({ login: 'reader' });
      }
      return githubJson({ permissions: { push: false } });
    });
    const readOnly = await handleMediaApi(
      jsonRequest('session', { token: 'gh-token' }),
      'session',
      ENV,
    );
    expect(readOnly.status).toBe(403);
    await expect(readOnly.json()).resolves.toMatchObject({
      error: expect.stringContaining('does not have write access'),
    });

    stubGitHub((call) => {
      if (call.url.endsWith('/user')) {
        return githubJson({ login: 'reader' });
      }
      return githubJson({ message: 'Not Found' }, 404);
    });
    const missingRepo = await handleMediaApi(
      jsonRequest('session', { token: 'gh-token' }),
      'session',
      ENV,
    );
    expect(missingRepo.status).toBe(403);
  });

  it('refuses session creation when SESSION_SECRET is missing', async () => {
    const response = await handleMediaApi(
      jsonRequest('session', { token: 'gh-token' }),
      'session',
      { GITHUB_REPO: 'example/repo' },
    );

    expect(response.status).toBe(503);
  });

  it('logs out by clearing the cookie', async () => {
    const response = await handleMediaApi(request('logout', { method: 'POST' }), 'logout', ENV);

    expect(response.status).toBe(200);
    expect(response.headers.get('Set-Cookie')).toContain('gt_media_session=;');
    expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0');
  });

  it('rejects cross-origin writes, wrong methods, and unknown actions', async () => {
    const crossOrigin = await handleMediaApi(
      request('logout', { method: 'POST', origin: 'https://evil.example.com' }),
      'logout',
      ENV,
    );
    expect(crossOrigin.status).toBe(403);

    const wrongMethod = await handleMediaApi(request('save'), 'save', ENV);
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get('Allow')).toBe('POST');

    const unknown = await handleMediaApi(request('missing'), 'missing', ENV);
    expect(unknown.status).toBe(404);
  });
});

describe('handleMediaApi saves', () => {
  it('requires an authenticated session', async () => {
    const response = await handleMediaApi(
      jsonRequest('save', { document: document() }),
      'save',
      ENV,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('Sign in with GitHub'),
    });
  });

  it('rejects invalid documents and malformed JSON with validation issues', async () => {
    const cookie = await cookieFor();
    const invalid = await handleMediaApi(
      jsonRequest('save', { document: document({ title: ' ' }) }, cookie),
      'save',
      ENV,
    );

    expect(invalid.status).toBe(422);
    await expect(invalid.json()).resolves.toMatchObject({
      error: expect.stringContaining('validation errors'),
      issues: [{ path: 'title', message: 'needs a title' }],
    });

    const malformed = await handleMediaApi(
      request('save', { method: 'POST', cookie, body: '{not json' }),
      'save',
      ENV,
    );
    expect(malformed.status).toBe(400);

    const unreadable = await handleMediaApi(
      jsonRequest('save', { document: { course: 'x' } }, cookie),
      'save',
      ENV,
    );
    expect(unreadable.status).toBe(422);
    const body = (await unreadable.json()) as { error: string; issues: Array<{ path: string }> };
    expect(body.issues.every((issue) => issue.path === 'document')).toBe(true);
  });

  it('creates a draft branch and pull request with the serialized episode files', async () => {
    const cookie = await cookieFor();
    const calls = stubGitHub((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/repos/example/repo/git/ref/heads/development') {
        return githubJson({ object: { sha: 'base-sha' } });
      }
      if (
        call.method === 'GET' &&
        path === '/repos/example/repo/git/ref/heads/cms/media/sample-course/sample-episode'
      ) {
        return githubJson({ message: 'Not Found' }, 404);
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/commits/base-sha') {
        return githubJson({ tree: { sha: 'base-tree' } });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/trees/base-tree') {
        return githubJson({
          tree: [
            {
              path: 'media/sample-course/sample-episode/obsolete.yaml',
              type: 'blob',
            },
            {
              path: 'media/sample-course/sample-episode/video/keep.mp4',
              type: 'blob',
            },
            {
              path: 'media/other/episode.yaml',
              type: 'blob',
            },
          ],
        });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/trees') {
        return githubJson({ sha: 'new-tree' });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/commits') {
        return githubJson({ sha: 'new-commit' });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/refs') {
        return githubJson({ ref: 'refs/heads/cms/media/sample-course/sample-episode' }, 201);
      }
      if (call.method === 'GET' && path === '/repos/example/repo/pulls') {
        return githubJson([]);
      }
      if (call.method === 'POST' && path === '/repos/example/repo/pulls') {
        return githubJson(
          { html_url: 'https://github.com/example/repo/pull/12', number: 12 },
          201,
        );
      }
      return githubJson({ message: `Unexpected ${call.method} ${path}` }, 500);
    });

    const response = await handleMediaApi(
      jsonRequest('save', { document: document(), note: 'Clarify lesson one' }, cookie),
      'save',
      ENV,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      login: 'octocat',
      branch: 'cms/media/sample-course/sample-episode',
      commit: 'new-commit',
      prUrl: 'https://github.com/example/repo/pull/12',
      prNumber: 12,
    });

    const treeCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/git/trees'),
    );
    const treeBody = treeCall?.body as {
      base_tree: string;
      tree: Array<{ path: string; content?: string; sha?: null }>;
    };
    expect(treeBody.base_tree).toBe('base-tree');
    expect(treeBody.tree.map((entry) => entry.path)).toEqual([
      'media/sample-course/sample-episode/episode.yaml',
      'media/sample-course/sample-episode/transcript.yaml',
      'media/sample-course/sample-episode/video/manifest.yaml',
      'media/sample-course/sample-episode/obsolete.yaml',
    ]);
    expect(treeBody.tree[3]).toEqual({
      path: 'media/sample-course/sample-episode/obsolete.yaml',
      mode: '100644',
      type: 'blob',
      sha: null,
    });
    expect(treeBody.tree[1]?.content).toContain('text: A commit is a snapshot.');

    const commitCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/git/commits'),
    );
    expect(commitCall?.body).toEqual({
      message: 'Update media episode sample-course/sample-episode',
      tree: 'new-tree',
      parents: ['base-sha'],
    });

    const refCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/git/refs'),
    );
    expect(refCall?.body).toEqual({
      ref: 'refs/heads/cms/media/sample-course/sample-episode',
      sha: 'new-commit',
    });

    const prCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/pulls'),
    );
    expect(prCall?.body).toMatchObject({
      title: 'Edit media: Sample episode',
      head: 'cms/media/sample-course/sample-episode',
      base: 'development',
    });
    expect((prCall?.body as { body: string }).body).toContain('Clarify lesson one');
  });

  it('updates an existing draft branch and reuses its open pull request', async () => {
    const cookie = await cookieFor();
    const calls = stubGitHub((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/repos/example/repo/git/ref/heads/development') {
        return githubJson({ object: { sha: 'base-sha' } });
      }
      if (
        call.method === 'GET' &&
        path === '/repos/example/repo/git/ref/heads/cms/media/sample-course/sample-episode'
      ) {
        return githubJson({ object: { sha: 'draft-sha' } });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/commits/draft-sha') {
        return githubJson({ tree: { sha: 'draft-tree' } });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/trees/draft-tree') {
        return githubJson({ tree: [] });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/trees') {
        return githubJson({ sha: 'next-tree' });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/commits') {
        return githubJson({ sha: 'next-commit' });
      }
      if (
        call.method === 'PATCH' &&
        path === '/repos/example/repo/git/refs/heads/cms/media/sample-course/sample-episode'
      ) {
        return githubJson({ ref: 'refs/heads/cms/media/sample-course/sample-episode' });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/pulls') {
        return githubJson([
          { html_url: 'https://github.com/example/repo/pull/8', number: 8 },
        ]);
      }
      return githubJson({ message: `Unexpected ${call.method} ${path}` }, 500);
    });

    const response = await handleMediaApi(
      jsonRequest('save', { document: document() }, cookie),
      'save',
      ENV,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      branch: 'cms/media/sample-course/sample-episode',
      commit: 'next-commit',
      prUrl: 'https://github.com/example/repo/pull/8',
      prNumber: 8,
    });
    expect(
      calls.some(
        (call) => call.method === 'PATCH' && call.url.endsWith('/git/refs/heads/cms/media/sample-course/sample-episode'),
      ),
    ).toBe(true);
    expect(
      calls.some((call) => call.method === 'POST' && call.url.endsWith('/git/refs')),
    ).toBe(false);
    expect(
      calls.some((call) => call.method === 'POST' && call.url.endsWith('/pulls')),
    ).toBe(false);
    const commitCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/git/commits'),
    );
    expect(commitCall?.body).toMatchObject({ parents: ['draft-sha'] });
  });

  it('reports a concurrent draft branch update as a conflict', async () => {
    const cookie = await cookieFor();
    stubGitHub((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/repos/example/repo/git/ref/heads/development') {
        return githubJson({ object: { sha: 'base-sha' } });
      }
      if (
        call.method === 'GET' &&
        path === '/repos/example/repo/git/ref/heads/cms/media/sample-course/sample-episode'
      ) {
        return githubJson({ object: { sha: 'draft-sha' } });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/commits/draft-sha') {
        return githubJson({ tree: { sha: 'draft-tree' } });
      }
      if (call.method === 'GET' && path === '/repos/example/repo/git/trees/draft-tree') {
        return githubJson({ tree: [] });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/trees') {
        return githubJson({ sha: 'next-tree' });
      }
      if (call.method === 'POST' && path === '/repos/example/repo/git/commits') {
        return githubJson({ sha: 'next-commit' });
      }
      if (call.method === 'PATCH') {
        return githubJson({ message: 'Update is not a fast forward' }, 422);
      }
      return githubJson({ message: `Unexpected ${call.method} ${path}` }, 500);
    });

    const response = await handleMediaApi(
      jsonRequest('save', { document: document() }, cookie),
      'save',
      ENV,
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('changed while saving'),
    });
  });
});
