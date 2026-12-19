import type { MediaEditDocument, MediaEditIssue } from './document';

export interface MediaSession {
  configured: boolean;
  authenticated: boolean;
  login?: string;
}

export interface MediaSaveResult {
  login?: string;
  branch: string;
  commit: string;
  prUrl: string;
  prNumber: number;
}

export interface RepoMediaStoreOptions {
  /** Site base path, for example `/GitTutorial/`. Defaults to `/`. */
  base?: string;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

export class MediaApiError extends Error {
  status: number;
  issues: MediaEditIssue[];

  constructor(
    message: string,
    options: { status?: number; issues?: MediaEditIssue[] } = {},
  ) {
    super(message);
    this.name = 'MediaApiError';
    this.status = options.status ?? 0;
    this.issues = options.issues ?? [];
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function normalizeBase(base: string): string {
  const trimmed = base.trim();
  if (!trimmed) {
    return '/';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  }
  const path = trimmed.replace(/^\/+|\/+$/g, '');
  return path ? `/${path}/` : '/';
}

function parseSession(data: Record<string, unknown>): MediaSession {
  const login = typeof data.login === 'string' && data.login.trim() ? data.login : undefined;
  return {
    configured: data.configured === true,
    authenticated: data.authenticated === true,
    ...(login ? { login } : {}),
  };
}

function parseIssues(value: unknown): MediaEditIssue[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter(isRecord)
    .filter(
      (entry): entry is { path: string; message: string } =>
        typeof entry.path === 'string' &&
        typeof entry.message === 'string' &&
        entry.message.length > 0,
    )
    .map((entry) => ({ path: entry.path, message: entry.message }));
}

/**
 * Client for the dynamic `/api/media/*` routes. The browser never stores a
 * GitHub token itself: sign-in exchanges it for an encrypted HttpOnly session
 * cookie, and saves send only the edited document.
 */
export class RepoMediaStore {
  private readonly base: string;
  private readonly fetcher: (input: string, init?: RequestInit) => Promise<Response>;

  constructor(options: RepoMediaStoreOptions = {}) {
    this.base = normalizeBase(options.base ?? '/');
    this.fetcher =
      options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  }

  async session(): Promise<MediaSession> {
    return parseSession(await this.request('session', { method: 'GET' }));
  }

  async login(token: string): Promise<MediaSession> {
    const data = await this.request('session', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    const session = parseSession(data);
    if (!session.authenticated) {
      throw new MediaApiError('GitHub sign-in did not create a session.', { status: 502 });
    }
    return session;
  }

  async logout(): Promise<void> {
    await this.request('logout', { method: 'POST' });
  }

  async save(document: MediaEditDocument, note = ''): Promise<MediaSaveResult> {
    const data = await this.request('save', {
      method: 'POST',
      body: JSON.stringify({ document, note }),
    });
    if (
      typeof data.branch !== 'string' ||
      typeof data.commit !== 'string' ||
      typeof data.prUrl !== 'string' ||
      typeof data.prNumber !== 'number'
    ) {
      throw new MediaApiError('The repository service returned an incomplete save result.', {
        status: 502,
      });
    }
    const login = typeof data.login === 'string' && data.login ? data.login : undefined;
    return {
      ...(login ? { login } : {}),
      branch: data.branch,
      commit: data.commit,
      prUrl: data.prUrl,
      prNumber: data.prNumber,
    };
  }

  private url(path: string): string {
    return `${this.base}api/media/${path.replace(/^\/+/, '')}`;
  }

  private async request(path: string, init: RequestInit): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.fetcher(this.url(path), {
        ...init,
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers ?? {}),
        },
      });
    } catch {
      throw new MediaApiError(
        'The repository service is unavailable. Check your connection, or keep working in a local draft.',
      );
    }

    const text = await response.text();
    let data: Record<string, unknown> | null = null;
    if (text) {
      try {
        const parsed: unknown = JSON.parse(text);
        if (isRecord(parsed)) {
          data = parsed;
        }
      } catch {
        // Non-JSON responses come from hosts without the dynamic API, such as static Pages.
      }
    }

    if (!response.ok) {
      const message =
        data && typeof data.error === 'string'
          ? data.error
          : `The repository service returned HTTP ${response.status}.`;
      throw new MediaApiError(message, {
        status: response.status,
        issues: parseIssues(data?.issues),
      });
    }

    if (!data) {
      throw new MediaApiError('The repository service returned an unexpected response.', {
        status: response.status,
      });
    }

    return data;
  }
}
