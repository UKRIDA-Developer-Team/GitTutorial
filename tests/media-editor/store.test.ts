import { describe, expect, it } from 'vitest';
import {
  MEDIA_EDIT_VERSION,
  type MediaEditDocument,
} from '../../shared/media-editor/document';
import { MediaApiError, RepoMediaStore } from '../../shared/media-editor/store';

function document(): MediaEditDocument {
  return {
    version: MEDIA_EDIT_VERSION,
    course: 'sample-course',
    id: 'sample-episode',
    title: 'Sample episode',
    renders: [
      {
        render: 'video',
        kind: 'video',
        source: 'video/sample.mp4',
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
  };
}

interface Call {
  url: string;
  method: string;
  body?: unknown;
  credentials?: RequestCredentials;
  headers: Record<string, string>;
}

function fakeFetch(
  respond: (call: Call) => Response | Promise<Response>,
): { fetch: (input: string, init?: RequestInit) => Promise<Response>; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    fetch: async (input, init) => {
      const call: Call = {
        url: input,
        method: init?.method ?? 'GET',
        credentials: init?.credentials,
        headers: (init?.headers ?? {}) as Record<string, string>,
      };
      if (typeof init?.body === 'string') {
        call.body = JSON.parse(init.body) as unknown;
      }
      calls.push(call);
      return respond(call);
    },
  };
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('RepoMediaStore', () => {
  it('reads session state from the base-prefixed API route', async () => {
    const mock = fakeFetch(() =>
      jsonResponse({ configured: true, authenticated: true, login: 'octocat' }),
    );
    const store = new RepoMediaStore({ base: '/GitTutorial/', fetch: mock.fetch });

    await expect(store.session()).resolves.toEqual({
      configured: true,
      authenticated: true,
      login: 'octocat',
    });
    expect(mock.calls[0]).toMatchObject({
      url: '/GitTutorial/api/media/session',
      method: 'GET',
      credentials: 'same-origin',
    });
  });

  it('normalizes absolute and empty base paths', async () => {
    const first = fakeFetch(() => jsonResponse({ configured: false, authenticated: false }));
    await new RepoMediaStore({ base: 'https://site.example.com/sub', fetch: first.fetch }).session();
    expect(first.calls[0]?.url).toBe('https://site.example.com/sub/api/media/session');

    const second = fakeFetch(() => jsonResponse({ configured: false, authenticated: false }));
    await new RepoMediaStore({ base: '', fetch: second.fetch }).session();
    expect(second.calls[0]?.url).toBe('/api/media/session');
  });

  it('logs in by POSTing the GitHub token and requires an authenticated reply', async () => {
    const mock = fakeFetch(() =>
      jsonResponse({ configured: true, authenticated: true, login: 'octocat' }),
    );
    const store = new RepoMediaStore({ fetch: mock.fetch });

    await expect(store.login('gh-token')).resolves.toMatchObject({
      authenticated: true,
      login: 'octocat',
    });
    expect(mock.calls[0]).toMatchObject({
      url: '/api/media/session',
      method: 'POST',
      body: { token: 'gh-token' },
      headers: { 'Content-Type': 'application/json' },
    });

    const refused = new RepoMediaStore({
      fetch: async () => jsonResponse({ configured: true, authenticated: false }),
    });
    await expect(refused.login('gh-token')).rejects.toMatchObject({ status: 502 });
  });

  it('logs out with a POST', async () => {
    const mock = fakeFetch(() => jsonResponse({ authenticated: false }));
    const store = new RepoMediaStore({ fetch: mock.fetch });

    await store.logout();
    expect(mock.calls[0]).toMatchObject({
      url: '/api/media/logout',
      method: 'POST',
      credentials: 'same-origin',
    });
  });

  it('saves the document and note, then returns the draft and PR details', async () => {
    const mock = fakeFetch(() =>
      jsonResponse({
        ok: true,
        login: 'octocat',
        branch: 'cms/media/sample-course/sample-episode',
        commit: 'abc123',
        prUrl: 'https://github.com/example/repo/pull/7',
        prNumber: 7,
      }),
    );
    const store = new RepoMediaStore({ fetch: mock.fetch });
    const edited = document();

    await expect(store.save(edited, 'Fix timing')).resolves.toEqual({
      login: 'octocat',
      branch: 'cms/media/sample-course/sample-episode',
      commit: 'abc123',
      prUrl: 'https://github.com/example/repo/pull/7',
      prNumber: 7,
    });
    expect(mock.calls[0]).toMatchObject({
      url: '/api/media/save',
      method: 'POST',
      body: { document: edited, note: 'Fix timing' },
    });
  });

  it('rejects incomplete save results', async () => {
    const store = new RepoMediaStore({
      fetch: async () => jsonResponse({ branch: 'cms/media/sample-course/sample-episode' }),
    });

    await expect(store.save(document())).rejects.toMatchObject({ status: 502 });
  });

  it('reports API errors with validation issues', async () => {
    const store = new RepoMediaStore({
      fetch: async () =>
        jsonResponse(
          {
            error: 'Fix the validation errors before saving.',
            issues: [
              { path: 'title', message: 'needs a title' },
              { path: 7, message: 'ignored' },
            ],
          },
          422,
        ),
    });

    await expect(store.save(document())).rejects.toMatchObject({
      status: 422,
      message: 'Fix the validation errors before saving.',
      issues: [{ path: 'title', message: 'needs a title' }],
    });
  });

  it('explains non-JSON and network failures', async () => {
    const staticHost = new RepoMediaStore({
      fetch: async () => new Response('<!doctype html><h1>Not found</h1>', { status: 404 }),
    });
    await expect(staticHost.session()).rejects.toMatchObject({
      status: 404,
      message: 'The repository service returned HTTP 404.',
    });

    const offline = new RepoMediaStore({
      fetch: async () => {
        throw new TypeError('fetch failed');
      },
    });
    const error = await offline.session().catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(MediaApiError);
    expect(error).toMatchObject({ status: 0 });
    expect((error as MediaApiError).message).toMatch(/unavailable/i);
  });

  it('reports a non-JSON success response as unexpected', async () => {
    const store = new RepoMediaStore({
      fetch: async () => new Response('ok', { status: 200 }),
    });

    await expect(store.session()).rejects.toMatchObject({
      status: 200,
      message: 'The repository service returned an unexpected response.',
    });
  });
});
