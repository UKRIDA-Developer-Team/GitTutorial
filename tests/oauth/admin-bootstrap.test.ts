import { describe, expect, it } from 'vitest';

// @ts-ignore - the admin bootstrap is a plain browser script without types.
import '../../site/public/admin/oauth-bootstrap.js';

interface OAuthHelpers {
  buildUser(token: string): Record<string, string>;
  storeUser(storage: { setItem(key: string, value: string): void }, token: string): void;
  parseCallback(hash: string): { token?: string; error?: string };
  isAuthUrl(value: string, base: string): boolean;
  withReturn(value: string, returnTo: string, base?: string): string;
}

const helpers = (globalThis as unknown as { GitTutorialOAuth: OAuthHelpers }).GitTutorialOAuth;
const ADMIN = 'https://cms.example.com/admin/';

describe('content manager OAuth bootstrap', () => {
  it('builds the user shape Decap restores from localStorage', () => {
    expect(helpers.buildUser('github-token')).toEqual({
      token: 'github-token',
      provider: 'github',
      backendName: 'github',
    });
  });

  it('stores the token under Decap\'s user key', () => {
    const values = new Map<string, string>();
    const storage = {
      setItem(key: string, value: string) {
        values.set(key, value);
      },
    };

    helpers.storeUser(storage, 'github-token');

    expect(JSON.parse(values.get('decap-cms-user') ?? '{}')).toEqual({
      token: 'github-token',
      provider: 'github',
      backendName: 'github',
    });
  });

  it('reads a token or an error from the callback fragment', () => {
    expect(helpers.parseCallback('#oauth_token=github-token')).toEqual({
      token: 'github-token',
    });
    expect(helpers.parseCallback('#oauth_error=The%20user%20denied%20access')).toEqual({
      error: 'The user denied access',
    });
    expect(helpers.parseCallback('#oauth_token=a%2Bb')).toEqual({ token: 'a+b' });
    expect(helpers.parseCallback('')).toEqual({});
    expect(helpers.parseCallback('#something=else')).toEqual({});
  });

  it('recognises only the worker auth endpoint', () => {
    expect(
      helpers.isAuthUrl(
        'https://gittutorial-oauth.promised-land.workers.dev/auth?provider=github&site_id=cms.example.com',
        ADMIN,
      ),
    ).toBe(true);
    expect(
      helpers.isAuthUrl(
        'https://gittutorial-oauth.promised-land.workers.dev/callback?code=abc',
        ADMIN,
      ),
    ).toBe(false);
    expect(helpers.isAuthUrl('https://example.com/auth', ADMIN)).toBe(false);
    expect(helpers.isAuthUrl('not a url', ADMIN)).toBe(false);
  });

  it('adds the return address to the auth URL', () => {
    const url = new URL(
      helpers.withReturn(
        'https://gittutorial-oauth.promised-land.workers.dev/auth?provider=github&site_id=cms.example.com',
        ADMIN,
      ),
    );

    expect(url.origin).toBe('https://gittutorial-oauth.promised-land.workers.dev');
    expect(url.pathname).toBe('/auth');
    expect(url.searchParams.get('provider')).toBe('github');
    expect(url.searchParams.get('return')).toBe(ADMIN);
  });
});
