import { describe, expect, it } from 'vitest';
import { renderResultPage } from '../../workers/oauth/src/pages';

describe('OAuth result page', () => {
  it('embeds the allow list as an array, not a string', () => {
    const html = renderResultPage({
      token: 'token',
      allowedOrigins: ['https://cms.example.com', 'https://dev.example.com'],
    });

    expect(html).toContain('var ALLOWED = ["https://cms.example.com","https://dev.example.com"];');
  });

  it('escapes a token that contains script markup', () => {
    const html = renderResultPage({
      token: '</script><script>alert(1)</script>',
      allowedOrigins: ['https://cms.example.com'],
    });

    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('\\u003c/script>');
  });

  it('escapes the visible error message', () => {
    const html = renderResultPage({
      error: '<b>Bad</b> request',
      allowedOrigins: [],
    });

    expect(html).toContain('&lt;b&gt;Bad&lt;/b&gt; request');
    expect(html).not.toContain('<b>Bad</b>');
  });

  it('renders an error handshake when no token is present', () => {
    const html = renderResultPage({ error: 'No token', allowedOrigins: [] });

    expect(html).toContain('authorization:github:error:');
    expect(html).not.toContain('authorization:github:success:');
  });

  it('shows a message when a token is missing', () => {
    const html = renderResultPage({ error: 'Access denied', allowedOrigins: [] });

    expect(html).toContain('Access denied');
    expect(html).toContain('Open this page from the GitTutorial content manager.');
  });
});
