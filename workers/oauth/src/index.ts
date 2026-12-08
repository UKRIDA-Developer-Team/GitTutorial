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
 * `/auth` redirects to GitHub; `/callback` exchanges the code for a token.
 * When `/auth` received a signed-in return address, `/callback` redirects the
 * browser back to the content manager with the token in the URL fragment.
 * Otherwise it keeps the popup postMessage handshake Decap expects.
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
  const returnTo = parseReturnTo(url.searchParams.get('return'), config.allowedOrigins);

  if (url.searchParams.has('return') && !returnTo) {
    return html(
      renderResultPage({
        error:
          'The requested return address is not allowed by this OAuth proxy. Start again from the content manager.',
        allowedOrigins: config.allowedOrigins,
      }),
      400,
    );
  }

  const state = await createState(config.stateSecret, { returnTo: returnTo ?? undefined });
  const location = buildAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: `${url.origin}/callback`,
    state,
    scope: requestedScope ?? config.scope,
  });

  return redirect(location);
}

async function handleCallback(url: URL, config: Config): Promise<Response> {
  const state = url.searchParams.get('state');
  const verification = await verifyState(state, config.stateSecret);

  if (!verification.valid) {
    return signInError(
      'The sign-in session expired or was tampered with. Start again from the content manager.',
      undefined,
      config.allowedOrigins,
    );
  }

  const returnTo = verification.returnTo
    ? (parseReturnTo(verification.returnTo, config.allowedOrigins) ?? undefined)
    : undefined;
  const failure = url.searchParams.get('error');

  if (failure) {
    const description = url.searchParams.get('error_description') ?? failure;
    return signInError(
      `GitHub sign-in did not complete: ${description}`,
      returnTo,
      config.allowedOrigins,
    );
  }

  const code = url.searchParams.get('code');

  if (!code) {
    return signInError(
      'GitHub did not return a login code. Start again from the content manager.',
      returnTo,
      config.allowedOrigins,
    );
  }

  try {
    const { token } = await exchangeCode({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      redirectUri: `${url.origin}/callback`,
    });

    if (returnTo) {
      return redirect(`${returnTo}#oauth_token=${encodeURIComponent(token)}`);
    }

    return html(
      renderResultPage({ token, allowedOrigins: config.allowedOrigins }),
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'GitHub sign-in failed for an unknown reason.';

    return signInError(message, returnTo, config.allowedOrigins, 502);
  }
}

/**
 * Only an origin from `ALLOWED_ORIGINS` may receive the token. The path is
 * restricted to the content manager so a valid origin cannot be used as an
 * open redirect.
 */
function parseReturnTo(value: string | null, allowedOrigins: string[]): string | null {
  if (!value) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.username || url.password || !allowedOrigins.includes(url.origin)) {
    return null;
  }

  const path = url.pathname;

  if (!(path.endsWith('/admin/') || path === '/admin' || path.endsWith('/admin/index.html'))) {
    return null;
  }

  url.hash = '';
  url.search = '';

  return url.toString();
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      ...SECURITY_HEADERS,
    },
  });
}

function signInError(
  message: string,
  returnTo: string | undefined,
  allowedOrigins: string[],
  status = 400,
): Response {
  if (returnTo) {
    return redirect(`${returnTo}#oauth_error=${encodeURIComponent(message)}`);
  }

  return html(renderResultPage({ error: message, allowedOrigins }), status);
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
