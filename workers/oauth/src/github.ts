export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

export interface AuthorizeOptions {
  clientId: string;
  redirectUri: string;
  state: string;
  scope: string;
}

export interface ExchangeOptions {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}

export interface ExchangeResult {
  token: string;
}

export class OAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OAuthError';
  }
}

/** Builds the GitHub authorization URL the popup redirects to. */
export function buildAuthorizeUrl(options: AuthorizeOptions): string {
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('scope', options.scope);
  url.searchParams.set('state', options.state);
  url.searchParams.set('allow_signup', 'true');

  return url.toString();
}

/**
 * Exchanges an authorization code for an access token. GitHub reports most
 * failures as HTTP 200 with an `error` field, so both shapes are checked.
 */
export async function exchangeCode(options: ExchangeOptions): Promise<ExchangeResult> {
  let response: Response;

  try {
    response = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: options.clientId,
        client_secret: options.clientSecret,
        code: options.code,
        redirect_uri: options.redirectUri,
      }).toString(),
    });
  } catch {
    throw new OAuthError('Could not reach GitHub to exchange the login code. Try again.');
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch {
    throw new OAuthError(`GitHub returned an unreadable response (HTTP ${response.status}).`);
  }

  const data = isRecord(body) ? body : {};

  if (typeof data.error === 'string' && data.error) {
    throw new OAuthError(
      typeof data.error_description === 'string' && data.error_description
        ? data.error_description
        : data.error,
    );
  }

  if (!response.ok) {
    throw new OAuthError(`GitHub rejected the login code (HTTP ${response.status}).`);
  }

  if (typeof data.access_token !== 'string' || !data.access_token) {
    throw new OAuthError('GitHub did not return an access token.');
  }

  return { token: data.access_token };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
