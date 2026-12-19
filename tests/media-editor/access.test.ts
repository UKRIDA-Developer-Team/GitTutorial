import { describe, expect, it } from 'vitest';
import { mediaEditorAccess } from '../../shared/media-editor/access';

describe('mediaEditorAccess', () => {
  it('checks access before exposing any editor state', () => {
    expect(
      mediaEditorAccess({ status: 'checking', authenticated: false, ready: false, hasDocument: false }),
    ).toBe('checking');
  });

  it('never exposes editing when the session API is unavailable', () => {
    expect(
      mediaEditorAccess({ status: 'unavailable', authenticated: false, ready: false, hasDocument: false }),
    ).toBe('unavailable');
    expect(
      mediaEditorAccess({ status: 'unconfigured', authenticated: false, ready: false, hasDocument: false }),
    ).toBe('unconfigured');
  });

  it('gates signed-out visitors even if editor data is already in memory', () => {
    expect(
      mediaEditorAccess({ status: 'ready', authenticated: false, ready: true, hasDocument: true }),
    ).toBe('signed-out');
  });

  it('only opens the editor after authentication and document loading', () => {
    expect(
      mediaEditorAccess({ status: 'ready', authenticated: true, ready: false, hasDocument: false }),
    ).toBe('opening');
    expect(
      mediaEditorAccess({ status: 'ready', authenticated: true, ready: true, hasDocument: false }),
    ).toBe('missing');
    expect(
      mediaEditorAccess({ status: 'ready', authenticated: true, ready: true, hasDocument: true }),
    ).toBe('ready');
  });
});
