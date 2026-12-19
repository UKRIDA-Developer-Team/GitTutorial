import {
  parseMediaEditDocument,
  validateMediaDocument,
  type MediaEditDocument,
  type MediaEditIssue,
} from '@shared/media-editor/document';
import { serializeMediaDocument } from '@shared/media-editor/serialize';

export interface MediaApiEnv {
  SESSION_SECRET?: string;
  GITHUB_REPO?: string;
  GITHUB_BASE_BRANCH?: string;
}

interface ServerEnvBag {
  runtime?: { env?: Record<string, unknown> };
}

const DEFAULT_REPO = 'UKRIDA-Developer-Team/GitTutorial';
const DEFAULT_BASE_BRANCH = 'development';
const SESSION_COOKIE = 'gt_media_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 2_000_000;

interface SessionPayload {
  token: string;
  login: string;
  exp: number;
}

class ApiError extends Error {
  status: number;
  issues?: MediaEditIssue[];

  constructor(status: number, message: string, issues?: MediaEditIssue[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.issues = issues;
  }
}

/** Reads Worker vars/secrets with a local Node fallback for `dev:dynamic`. */
export function readServerEnv(locals: unknown): MediaApiEnv {
  const cloudflare = (locals as ServerEnvBag | undefined)?.runtime?.env ?? {};
  const processEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env ?? {};

  const value = (name: string): string | undefined => {
    const runtime = cloudflare[name];
    if (typeof runtime === 'string' && runtime.trim()) {
      return runtime.trim();
    }
    const local = processEnv[name];
    if (typeof local === 'string' && local.trim()) {
      return local.trim();
    }
    return undefined;
  };

  return {
    SESSION_SECRET: value('SESSION_SECRET'),
    GITHUB_REPO: value('GITHUB_REPO'),
    GITHUB_BASE_BRANCH: value('GITHUB_BASE_BRANCH'),
  };
}

/**
 * Handles `/api/media/*` on the dynamic Worker. Authentication is a GitHub
 * OAuth token obtained through the existing OAuth proxy, exchanged here for an
 * encrypted HttpOnly session cookie. Saves create or update a draft branch and
 * open a pull request; nothing is committed to the base branch directly.
 */
export async function handleMediaApi(
  request: Request,
  action: string,
  env: MediaApiEnv,
): Promise<Response> {
  const url = new URL(request.url);

  try {
    if (request.method === 'POST' || request.method === 'DELETE') {
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) {
        throw new ApiError(403, 'Cross-origin edits are not allowed.');
      }
    }

    switch (action) {
      case 'session':
        if (request.method === 'GET') {
          return await readSession(request, env);
        }
        if (request.method === 'POST') {
          return await createSession(request, env);
        }
        return methodNotAllowed('GET, POST');
      case 'logout':
        if (request.method !== 'POST') {
          return methodNotAllowed('POST');
        }
        return json({ authenticated: false }, 200, {
          'Set-Cookie': clearCookie(url),
        });
      case 'save':
        if (request.method !== 'POST') {
          return methodNotAllowed('POST');
        }
        return await saveDocument(request, env);
      default:
        return json({ error: 'Unknown media API endpoint.' }, 404);
    }
  } catch (error) {
    if (error instanceof ApiError) {
      return json(
        error.issues ? { error: error.message, issues: error.issues } : { error: error.message },
        error.status,
      );
    }
    return json({ error: 'The media API hit an unexpected error.' }, 500);
  }
}

async function readSession(request: Request, env: MediaApiEnv): Promise<Response> {
  if (!env.SESSION_SECRET) {
    return json({ configured: false, authenticated: false });
  }
  const session = await getSession(request, env.SESSION_SECRET);
  return json({
    configured: true,
    authenticated: Boolean(session),
    ...(session ? { login: session.login } : {}),
  });
}

async function createSession(request: Request, env: MediaApiEnv): Promise<Response> {
  if (!env.SESSION_SECRET) {
    throw new ApiError(503, 'Media editing is not configured: set SESSION_SECRET on the Worker.');
  }

  const body = await readJson(request);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!token) {
    throw new ApiError(400, 'A GitHub access token is required.');
  }

  const user = await verifyGitHubToken(token);
  await checkRepoAccess(token, repoConfig(env));
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
  const sealed = await sealSession(env.SESSION_SECRET, { token, login: user, exp });
  const url = new URL(request.url);

  return json(
    { configured: true, authenticated: true, login: user },
    200,
    { 'Set-Cookie': sessionCookie(sealed, SESSION_TTL_SECONDS, url) },
  );
}

async function saveDocument(request: Request, env: MediaApiEnv): Promise<Response> {
  if (!env.SESSION_SECRET) {
    throw new ApiError(503, 'Media editing is not configured: set SESSION_SECRET on the Worker.');
  }
  const session = await getSession(request, env.SESSION_SECRET);
  if (!session) {
    throw new ApiError(401, 'Sign in with GitHub before saving to the repository.');
  }

  const body = await readJson(request);
  const parsed = parseMediaEditDocument(body?.document);
  if (!parsed.document) {
    throw new ApiError(422, 'The document could not be read.', parsed.issues.map((message) => ({
      path: 'document',
      message,
    })));
  }

  const issues = validateMediaDocument(parsed.document);
  if (issues.length > 0) {
    throw new ApiError(422, 'Fix the validation errors before saving.', issues);
  }

  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 2000) : '';
  const saved = await saveToGitHub(session.token, parsed.document, note, repoConfig(env));
  return json({
    ok: true,
    login: session.login,
    ...saved,
  });
}

interface RepoConfig {
  owner: string;
  name: string;
  baseBranch: string;
}

function repoConfig(env: MediaApiEnv): RepoConfig {
  const slug = env.GITHUB_REPO ?? DEFAULT_REPO;
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(slug);
  if (!match) {
    throw new ApiError(500, 'GITHUB_REPO must be configured as owner/name.');
  }
  return {
    owner: match[1]!,
    name: match[2]!,
    baseBranch: env.GITHUB_BASE_BRANCH ?? DEFAULT_BASE_BRANCH,
  };
}

async function saveToGitHub(
  token: string,
  document: MediaEditDocument,
  note: string,
  repo: RepoConfig,
): Promise<{ branch: string; commit: string; prUrl: string; prNumber: number }> {
  const serialized = serializeMediaDocument(document);
  const branch = `cms/media/${document.course}/${document.id}`;
  const repoPath = `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;

  const baseRef = await github(token, 'GET', `${repoPath}/git/ref/heads/${refPath(repo.baseBranch)}`);
  const baseSha = stringAt(recordAt(baseRef.data), 'object', 'sha');
  if (!baseRef.ok || !baseSha) {
    throw new ApiError(
      404,
      `Base branch "${repo.baseBranch}" was not found in ${repo.owner}/${repo.name}.`,
    );
  }

  const draftRef = await github(token, 'GET', `${repoPath}/git/ref/heads/${refPath(branch)}`);
  const draftSha = stringAt(recordAt(draftRef.data), 'object', 'sha');
  let parentSha = baseSha;
  let branchExists = false;
  if (draftRef.ok && draftSha) {
    parentSha = draftSha;
    branchExists = true;
  } else if (draftRef.status !== 404) {
    throw githubError(draftRef, 'Could not read the draft branch.');
  }

  const parentCommit = await github(token, 'GET', `${repoPath}/git/commits/${parentSha}`);
  const parentTreeSha = stringAt(recordAt(parentCommit.data), 'tree', 'sha');
  if (!parentCommit.ok || !parentTreeSha) {
    throw githubError(parentCommit, 'Could not read the latest commit on the draft branch.');
  }

  const existingTree = await github(
    token,
    'GET',
    `${repoPath}/git/trees/${parentTreeSha}?recursive=1`,
  );
  const existingTreeObject = recordAt(existingTree.data);
  const existingTreeEntries =
    existingTreeObject && Array.isArray(existingTreeObject.tree)
      ? existingTreeObject.tree
      : [];
  const existingYamlPaths =
    existingTree.ok
      ? existingTreeEntries
          .filter((entry): entry is Record<string, unknown> => isRecord(entry))
          .filter(
            (entry) =>
              entry.type === 'blob' &&
              typeof entry.path === 'string' &&
              entry.path.startsWith(`${serialized.directory}/`) &&
              /\.ya?ml$/i.test(entry.path),
          )
          .map((entry) => entry.path as string)
      : [];

  const desired = new Map(serialized.files.map((file) => [file.path, file.content]));
  const treeEntries: Array<Record<string, unknown>> = serialized.files.map((file) => ({
    path: file.path,
    mode: '100644',
    type: 'blob',
    content: file.content,
  }));
  for (const path of existingYamlPaths) {
    if (!desired.has(path)) {
      treeEntries.push({ path, mode: '100644', type: 'blob', sha: null });
    }
  }

  const tree = await github(token, 'POST', `${repoPath}/git/trees`, {
    base_tree: parentTreeSha,
    tree: treeEntries,
  });
  const treeSha = stringAt(recordAt(tree.data), 'sha');
  if (!tree.ok || !treeSha) {
    throw githubError(tree, 'Could not prepare the episode files.');
  }

  const commit = await github(token, 'POST', `${repoPath}/git/commits`, {
    message: `Update media episode ${document.course}/${document.id}`,
    tree: treeSha,
    parents: [parentSha],
  });
  const commitSha = stringAt(recordAt(commit.data), 'sha');
  if (!commit.ok || !commitSha) {
    throw githubError(commit, 'Could not create the draft commit.');
  }

  if (branchExists) {
    const updated = await github(token, 'PATCH', `${repoPath}/git/refs/heads/${refPath(branch)}`, {
      sha: commitSha,
      force: false,
    });
    if (!updated.ok) {
      if (updated.status === 422) {
        throw new ApiError(
          409,
          'The draft branch changed while saving. Reload the editor and try again.',
        );
      }
      throw githubError(updated, 'Could not update the draft branch.');
    }
  } else {
    const created = await github(token, 'POST', `${repoPath}/git/refs`, {
      ref: `refs/heads/${branch}`,
      sha: commitSha,
    });
    if (!created.ok) {
      if (created.status === 422) {
        throw new ApiError(
          409,
          'The draft branch was created elsewhere. Reload the editor and try again.',
        );
      }
      throw githubError(created, 'Could not create the draft branch.');
    }
  }

  const pr = await findOrCreatePullRequest(token, repoPath, repo, document, branch, note);
  return { branch, commit: commitSha, prUrl: pr.url, prNumber: pr.number };
}

async function findOrCreatePullRequest(
  token: string,
  repoPath: string,
  repo: RepoConfig,
  document: MediaEditDocument,
  branch: string,
  note: string,
): Promise<{ url: string; number: number }> {
  const query = new URLSearchParams({
    state: 'open',
    head: `${repo.owner}:${branch}`,
    base: repo.baseBranch,
  });
  const existing = await github(token, 'GET', `${repoPath}/pulls?${query.toString()}`);
  if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
    const first = existing.data[0] as { html_url?: string; number?: number };
    if (typeof first.html_url === 'string' && typeof first.number === 'number') {
      return { url: first.html_url, number: first.number };
    }
  }

  const title = `Edit media: ${document.title.trim() || document.id}`;
  const summary = note || `Updates the media episode \`${document.course}/${document.id}\`.`;
  const body = [
    summary,
    '',
    'Created from the media editor. Media files are not uploaded through the editor; render any audio or video changes with `tools/media` before merging.',
  ].join('\n');

  const created = await github(token, 'POST', `${repoPath}/pulls`, {
    title,
    head: branch,
    base: repo.baseBranch,
    body,
  });
  const createdData = recordAt(created.data);
  if (!created.ok || typeof createdData?.html_url !== 'string') {
    throw githubError(created, 'Could not open the pull request.');
  }
  return {
    url: createdData.html_url,
    number: typeof createdData.number === 'number' ? createdData.number : 0,
  };
}

interface GitHubResponse {
  ok: boolean;
  status: number;
  data: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordAt(value: unknown, ...path: string[]): Record<string, unknown> | undefined {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = current[key];
  }
  return isRecord(current) ? current : undefined;
}

function stringAt(value: unknown, ...path: string[]): string | undefined {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = current[key];
  }
  return typeof current === 'string' && current ? current : undefined;
}

async function verifyGitHubToken(token: string): Promise<string> {
  const response = await github(token, 'GET', '/user');
  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError(401, 'GitHub rejected that sign-in token. Sign in again.');
    }
    throw githubError(response, 'Could not verify the GitHub account.');
  }
  const loginValue = recordAt(response.data)?.login;
  const login = typeof loginValue === 'string' ? loginValue : '';
  if (!login) {
    throw new ApiError(502, 'GitHub did not return an account name.');
  }
  return login;
}

async function checkRepoAccess(token: string, repo: RepoConfig): Promise<void> {
  const response = await github(
    token,
    'GET',
    `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`,
  );
  if (!response.ok) {
    if (response.status === 404) {
      throw new ApiError(
        403,
        `Your GitHub account cannot access ${repo.owner}/${repo.name}.`,
      );
    }
    throw githubError(response, 'Could not check repository permissions.');
  }
  const permissions = recordAt(recordAt(response.data), 'permissions');
  if (permissions && permissions.push !== true) {
    throw new ApiError(
      403,
      `Your GitHub account does not have write access to ${repo.owner}/${repo.name}.`,
    );
  }
}

async function github(
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<GitHubResponse> {
  let response: Response;
  try {
    response = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'GitTutorial-Media-Editor',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(502, 'Could not reach GitHub. Check the connection and try again.');
  }

  let data: unknown = {};
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = {};
    }
  }
  return { ok: response.ok, status: response.status, data };
}

function githubError(response: GitHubResponse, prefix: string): ApiError {
  const messageValue = recordAt(response.data)?.message;
  const message = typeof messageValue === 'string' ? messageValue : '';
  const status = response.status === 401 ? 401 : response.status === 403 ? 403 : 502;
  return new ApiError(
    status,
    message ? `${prefix} GitHub: ${message}` : `${prefix} (HTTP ${response.status}).`,
  );
}

function refPath(branch: string): string {
  return branch.split('/').map(encodeURIComponent).join('/');
}

export async function sealSession(secret: string, payload: SessionPayload): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await sessionKey(secret);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  return `${base64Url(iv)}.${base64Url(new Uint8Array(encrypted))}`;
}

export async function unsealSession(
  secret: string,
  value: string,
  now = Date.now(),
): Promise<SessionPayload | null> {
  try {
    const [encodedIv, encodedCipher] = value.split('.');
    if (!encodedIv || !encodedCipher) {
      return null;
    }
    const key = await sessionKey(secret);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(encodedIv) },
      key,
      fromBase64Url(encodedCipher),
    );
    const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as Partial<SessionPayload>;
    if (
      typeof parsed.token !== 'string' ||
      !parsed.token ||
      typeof parsed.login !== 'string' ||
      !parsed.login ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= now
    ) {
      return null;
    }
    return { token: parsed.token, login: parsed.login, exp: parsed.exp };
  } catch {
    return null;
  }
}

async function sessionKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function getSession(request: Request, secret: string): Promise<SessionPayload | null> {
  const value = readCookie(request, SESSION_COOKIE);
  return value ? unsealSession(secret, value) : null;
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) {
    return undefined;
  }
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return rest.join('=');
    }
  }
  return undefined;
}

function sessionCookie(value: string, maxAge: number, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function clearCookie(url: URL): string {
  return sessionCookie('', 0, url);
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new ApiError(413, 'The request is too large.');
  }
  if (!text.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    throw new ApiError(400, 'The request body is not valid JSON.');
  }
}

function json(
  value: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function methodNotAllowed(allow: string): Response {
  return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
    status: 405,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Allow: allow,
    },
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
