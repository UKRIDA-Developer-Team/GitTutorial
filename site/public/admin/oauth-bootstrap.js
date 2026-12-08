/**
 * GitTutorial content manager sign-in helper.
 *
 * Decap opens its GitHub login in a popup and waits for the OAuth worker to
 * post the token back through `window.opener`. Some browsers, extensions, and
 * in-app previews drop the opener across the GitHub redirect, which leaves the
 * popup with a token it cannot deliver.
 *
 * This script replaces that popup with a full-tab redirect: the tab goes to
 * the OAuth worker, GitHub, and back to this page with the token in the URL
 * fragment. The token is stored where Decap expects it, then Decap boots and
 * restores the session normally.
 *
 * `decap-cms-user` and the user shape are internal to Decap CMS v3. If Decap
 * changes them, update this script with the login flow.
 */
(function (root) {
  'use strict';

  // Keep this in sync with `base_url` in `site/public/admin/config.yml`.
  var OAUTH_ORIGIN = 'https://gittutorial-oauth.promised-land.workers.dev';
  var AUTH_PATH = '/auth';
  var USER_KEY = 'decap-cms-user';
  var TOKEN_PARAM = 'oauth_token';
  var ERROR_PARAM = 'oauth_error';

  function buildUser(token) {
    return { token: token, provider: 'github', backendName: 'github' };
  }

  function storeUser(storage, token) {
    storage.setItem(USER_KEY, JSON.stringify(buildUser(token)));
  }

  function parseCallback(hash) {
    if (!hash) {
      return {};
    }

    var value = hash.charAt(0) === '#' ? hash.slice(1) : hash;

    if (!value) {
      return {};
    }

    var params = new URLSearchParams(value);
    var token = params.get(TOKEN_PARAM);

    if (token) {
      return { token: token };
    }

    var error = params.get(ERROR_PARAM);

    return error ? { error: error } : {};
  }

  function isAuthUrl(value, base) {
    try {
      var target = new URL(String(value), base);
      return target.origin === OAUTH_ORIGIN && target.pathname === AUTH_PATH;
    } catch (error) {
      return false;
    }
  }

  function withReturn(value, returnTo, base) {
    var target = new URL(String(value), base || returnTo);
    target.searchParams.set('return', returnTo);
    return target.toString();
  }

  function cleanCallbackUrl() {
    if (root.history && root.history.replaceState) {
      root.history.replaceState(
        null,
        '',
        root.location.pathname + root.location.search,
      );
    }
  }

  function showError(message) {
    var document = root.document;

    if (!document || !document.body) {
      return;
    }

    var banner = document.createElement('div');
    banner.setAttribute('role', 'alert');
    banner.textContent = 'Sign-in failed: ' + message;
    banner.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:2147483647;' +
      'padding:0.75rem 1rem;background:#bc4b3c;color:#fff;' +
      'font:14px/1.45 system-ui,-apple-system,sans-serif;' +
      'box-shadow:0 2px 8px rgb(0 0 0 / 20%)';
    document.body.appendChild(banner);

    if (root.console && root.console.error) {
      root.console.error('Sign-in failed:', message);
    }
  }

  function init() {
    var callback = parseCallback(root.location.hash);

    if (callback.token) {
      try {
        storeUser(root.localStorage, callback.token);
      } catch (error) {
        showError('This browser could not store the GitHub token.');
      }

      cleanCallbackUrl();
    } else if (callback.error) {
      showError(callback.error);
      cleanCallbackUrl();
    }

    try {
      var open = root.open;

      root.open = function (url, name, features) {
        if (isAuthUrl(url, root.location.href)) {
          var returnTo = root.location.origin + root.location.pathname;
          root.location.assign(withReturn(url, returnTo, root.location.href));

          // Decap calls authWindow.focus() immediately after opening the popup.
          return {
            focus: function () {},
            close: function () {},
            postMessage: function () {},
            closed: false,
          };
        }

        return open ? open.apply(root, arguments) : undefined;
      };
    } catch (error) {
      // If `window.open` cannot be replaced, Decap's popup handshake still runs.
    }
  }

  root.GitTutorialOAuth = {
    buildUser: buildUser,
    storeUser: storeUser,
    parseCallback: parseCallback,
    isAuthUrl: isAuthUrl,
    withReturn: withReturn,
  };

  if (typeof window !== 'undefined' && window.location && window.document) {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
