const PROVIDER = 'github';

export interface ResultPageOptions {
  /** Present on success; absent when sign-in failed. */
  token?: string;
  /** Human-readable failure reason. */
  error?: string;
  /** Origins allowed to receive the token. */
  allowedOrigins: string[];
}

/**
 * Renders the popup page that hands the result back to Decap CMS.
 *
 * Decap opens this popup and waits for `authorizing:github`. The popup answers
 * with `authorization:github:success:<json>` or `:error:<json>` only to an
 * origin on the allow list. Without a list, the caller renders an error page
 * instead of a success page, so the token never reaches an unknown tab.
 */
export function renderResultPage(options: ResultPageOptions): string {
  const success = typeof options.token === 'string' && options.token.length > 0;
  const message = success
    ? `authorization:${PROVIDER}:success:${JSON.stringify({
        token: options.token,
        provider: PROVIDER,
      })}`
    : `authorization:${PROVIDER}:error:${JSON.stringify({
        message: options.error ?? 'Authentication failed.',
      })}`;

  const title = success ? 'Signed in' : 'Sign-in failed';
  const heading = success ? 'Signed in' : 'Could not sign in';
  const detail = success
    ? 'You can close this window and return to the content manager.'
    : (options.error ?? 'Authentication failed.');

  const script = `(function () {
  var RESULT = ${scriptString(message)};
  var ALLOWED = ${scriptString(JSON.stringify(options.allowedOrigins))};
  var provider = ${scriptString(PROVIDER)};
  var status = document.getElementById('status');
  var opened = window.opener;

  function send(origin) {
    if (!opened) {
      return;
    }

    if (ALLOWED.indexOf(origin) === -1) {
      opened.postMessage(
        'authorization:' + provider + ':error:' +
          JSON.stringify({ message: 'This site is not allowed to use the GitTutorial OAuth proxy.' }),
        origin,
      );
      if (status) {
        status.textContent = 'This site is not allowed to use the OAuth proxy.';
      }
      return;
    }

    opened.postMessage(RESULT, origin);
  }

  function receive(event) {
    if (event.data !== 'authorizing:' + provider) {
      return;
    }
    if (opened && event.source !== opened) {
      return;
    }
    window.removeEventListener('message', receive, false);
    send(event.origin);
  }

  window.addEventListener('message', receive, false);

  if (!opened) {
    if (status) {
      status.textContent = 'Open this page from the GitTutorial content manager.';
    }
    return;
  }

  try {
    opened.postMessage('authorizing:' + provider, '*');
  } catch (error) {
    if (status) {
      status.textContent = 'Could not reach the content manager. Close this window and try again.';
    }
  }
})();`;

  return layout(
    title,
    `<main class="card ${success ? 'ok' : 'bad'}">
      <h1>${escapeHtml(heading)}</h1>
      <p id="status">${escapeHtml(detail)}</p>
      <p class="hint">This window talks to the content manager in the tab that opened it.</p>
    </main>
    <script>${script}</script>`,
  );
}

/** Home page with the configuration checklist. */
export function renderHomePage(): string {
  return layout(
    'GitTutorial OAuth proxy',
    `<main class="card">
      <h1>GitTutorial OAuth proxy</h1>
      <p>This worker handles Decap CMS sign-in for the GitTutorial content manager.</p>
      <p>The content manager opens <code>/auth</code>, GitHub returns to <code>/callback</code>, and the result is posted back to the editor tab.</p>
      <h2>Required settings</h2>
      <ul>
        <li><code>GITHUB_CLIENT_ID</code> from the GitHub OAuth App.</li>
        <li><code>GITHUB_CLIENT_SECRET</code> from the same app.</li>
        <li><code>ALLOWED_ORIGINS</code>, a comma-separated list of sites allowed to receive a token.</li>
      </ul>
      <p class="hint">An optional <code>OAUTH_STATE_SECRET</code> replaces the client secret as the state-signing key. An optional <code>GITHUB_SCOPE</code> defaults to <code>repo</code>.</p>
    </main>`,
  );
}

/** Plain 404 page. */
export function renderNotFoundPage(): string {
  return layout(
    'Not found',
    `<main class="card bad">
      <h1>Not found</h1>
      <p>This address is not part of the OAuth proxy. Use <code>/auth</code> or <code>/callback</code>.</p>
    </main>`,
  );
}

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${escapeHtml(title)} · GitTutorial OAuth</title>
    <style>
      :root { color-scheme: light dark; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 1.5rem;
        font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
        background: #f4f6fa;
        color: #1c2430;
      }
      .card {
        width: min(32rem, 100%);
        padding: 1.75rem;
        border: 1px solid #d5dce7;
        border-top: 5px solid #2f6fb3;
        border-radius: 0.75rem;
        background: #fff;
        box-shadow: 0 10px 30px rgb(21 35 55 / 12%);
      }
      .card.ok { border-top-color: #2f8a4d; }
      .card.bad { border-top-color: #bc4b3c; }
      h1 { margin: 0 0 0.75rem; font-size: 1.4rem; }
      h2 { margin: 1.5rem 0 0.5rem; font-size: 1rem; }
      p, li { line-height: 1.55; }
      .hint { margin-bottom: 0; color: #5c6b7f; font-size: 0.9rem; }
      code { padding: 0.1em 0.3em; border-radius: 0.3em; background: #eef2f7; }
    </style>
  </head>
  <body>
    ${body}
  </body>
</html>
`;
}

function scriptString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
