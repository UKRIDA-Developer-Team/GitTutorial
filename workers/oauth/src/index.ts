import { buildAuthorizeUrl, exchangeCode } from './github';
import { renderHomePage, renderNotFoundPage, renderResultPage } from './pages';
import { createState, verifyState } from './state';

export interface Env {
  /** GitHub OAuth App client ID. */
  GITHUB_CLIENT_ID?: string;
  /** GitHub OAuth App client secret. */
  GITHUB_CLIENT_SECRET?: string;
  /** Optional state-signing key. Falls back to the client secret. */
  OAUTH_STATE_SECRET?: string;
  /** GitHub scopes, comma or space separated. Defaults to `repo`. */
  GITHUB_SCOPE?: string;
  /** Comma-separated origins allowed to receive a token. */
  ALLOWED_ORIGINS?: string;
}

interface Config {
  clientId: string;
  clientSecret: string;
  stateSecret: string;
  scope: string;
  allowedOrigins: string[];
}

class ConfigError extends Error {}

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/**
 * GitHub OAuth proxy for Decap CMS.
 *
 * `/auth` redirects to GitHub; `/callback` exchanges the code and returns the
 * token to the CMS tab through the postMessage handshake Decap expects.
 */
export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (request.method !== 'GET') {
    return new Response('Method not allowed.', {
      status: 405,
      headers: {
        Allow: 'GET',
        'Content-Type': 'text/plain; charset=utf-8',
        ...SECURITY_HEADERS,
      },
    });
  }

  try {
    if (url.pathname === '/') {
      return html(renderHomePage());
    }

    if (url.pathname === '/auth') {
      return await handleAuth(url, readConfig(env));
    }

    if (url.pathname === '/callback') {
      return await handleCallback(url, readConfig(env));
    }

    return html(renderNotFoundPage(), 404);
  } catch (error) {
    const message =
      error instanceof ConfigError
        ? error.message
        : 'The OAuth proxy hit an unexpected error. Close this window and try again.';

    return html(renderResultPage({ error: message, allowedOrigins: [] }), 500);
  }
}

async function handleAuth(url: URL, config: Config): Promise<Response> {
  const provider = url.searchParams.get('provider') ?? 'github';

  if (provider !== 'github') {
    return html(
      renderResultPage({
        error: `The OAuth proxy only supports GitHub, not "${provider}".`,
        allowedOrigins: config.allowedOrigins,
      }),
      400,
    );
  }

  const requestedScope = parseScope(url.searchParams.get('scope'));
  const state = await createState(config.stateSecret);
  const location = buildAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: `${url.origin}/callback`,
    state,
    scope: requestedScope ?? config.scope,
  });

  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      ...SECURITY_HEADERS,
    },
  });
}

async function handleCallback(url: URL, config: Config): Promise<Response> {
  const failure = url.searchParams.get('error');

  if (failure) {
    const description = url.searchParams.get('error_description') ?? failure;
    return html(
      renderResultPage({
        error: `GitHub sign-in did not complete: ${description}`,
        allowedOrigins: config.allowedOrigins,
      }),
      400,
    );
  }

  const state = url.searchParams.get('state');
  const validState = await verifyState(state, config.stateSecret);

  if (!validState) {
    return html(
      renderResultPage({
        error:
          'The sign-in session expired or was tampered with. Close this window, then start again from the content manager.',
        allowedOrigins: config.allowedOrigins,
      }),
      400,
    );
  }

  const code = url.searchParams.get('code');

  if (!code) {
    return html(
      renderResultPage({
        error: 'GitHub did not return a login code. Close this window and try again.',
        allowedOrigins: config.allowedOrigins,
      }),
      400,
    );
  }

  try {
    const { token } = await exchangeCode({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      redirectUri: `${url.origin}/callback`,
    });

    return html(
      renderResultPage({ token, allowedOrigins: config.allowedOrigins }),
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'GitHub sign-in failed for an unknown reason.';

    return html(
      renderResultPage({ error: message, allowedOrigins: config.allowedOrigins }),
      502,
    );
  }
}

function readConfig(env: Env): Config {
  const clientId = text(env.GITHUB_CLIENT_ID);
  const clientSecret = text(env.GITHUB_CLIENT_SECRET);

  if (!clientId || !clientSecret) {
    throw new ConfigError(
      'The OAuth proxy is not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET as worker secrets.',
    );
  }

  const allowedOrigins = parseOrigins(env.ALLOWED_ORIGINS);

  if (allowedOrigins.length === 0) {
    throw new ConfigError(
      'The OAuth proxy is not configured. Set ALLOWED_ORIGINS to the site origins that may receive a token.',
    );
  }

  return {
    clientId,
    clientSecret,
    stateSecret: text(env.OAUTH_STATE_SECRET) ?? clientSecret,
    scope: parseScope(env.GITHUB_SCOPE) ?? 'repo',
    allowedOrigins,
  };
}

function parseOrigins(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  const origins = new Set<string>();

  for (const entry of value.split(',')) {
    const candidate = entry.trim();

    if (!candidate) {
      continue;
    }

    try {
      const url = new URL(candidate);

      if (url.protocol === 'http:' || url.protocol === 'https:') {
        origins.add(url.origin);
      }
    } catch {
      // Ignore malformed entries rather than failing the whole login.
    }
  }

  return [...origins];
}

function parseScope(value: string | null | undefined): string | undefined {
  const scope = value?.trim();

  if (!scope || !/^[A-Za-z0-9_:., -]{1,100}$/.test(scope)) {
    return undefined;
  }

  return scope;
}

function text(value: string | undefined): string | undefined {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
}

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...SECURITY_HEADERS,
    },
  });
}

export default { fetch: handleRequest };
