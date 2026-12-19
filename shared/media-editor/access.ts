export type MediaEditorRepoStatus = 'checking' | 'unavailable' | 'unconfigured' | 'ready';

export interface MediaEditorAccessInput {
  status: MediaEditorRepoStatus;
  authenticated: boolean;
  ready: boolean;
  hasDocument: boolean;
}

export type MediaEditorAccessState =
  | 'checking'
  | 'unavailable'
  | 'unconfigured'
  | 'signed-out'
  | 'opening'
  | 'missing'
  | 'ready';

/**
 * Decides which editor surface may render. Editing controls, local drafts,
 * import/export, and previews exist only in the authenticated `ready` state.
 */
export function mediaEditorAccess(input: MediaEditorAccessInput): MediaEditorAccessState {
  if (input.status === 'checking') {
    return 'checking';
  }
  if (input.status === 'unavailable') {
    return 'unavailable';
  }
  if (input.status === 'unconfigured') {
    return 'unconfigured';
  }
  if (!input.authenticated) {
    return 'signed-out';
  }
  if (!input.ready) {
    return 'opening';
  }
  if (!input.hasDocument) {
    return 'missing';
  }
  return 'ready';
}
