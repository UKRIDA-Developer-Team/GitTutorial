<script lang="ts">
  import type { MediaEpisode, MediaKind } from '@shared/renderers/types';
  import { isRemoteMedia, resolveMediaEpisode } from '@shared/renderers/media';
  import {
    createBlankDocument,
    documentsFromMedia,
    parseMediaEditDocument,
    previewEpisode,
    validateMediaDocument,
    type MediaEditCaption,
    type MediaEditDocument,
    type MediaEditRender,
  } from '@shared/media-editor/document';
  import { mediaEditorAccess } from '@shared/media-editor/access';
  import { LocalMediaDraftStore, type MediaDraftSummary } from '@shared/media-editor/drafts';
  import { MediaApiError, RepoMediaStore } from '@shared/media-editor/store';
  import { onDestroy, onMount } from 'svelte';
  import MediaPlayer from './MediaPlayer.svelte';

  interface EditorCourse {
    id: string;
    lessons: Array<{ folder: string; title: string }>;
  }

  let {
    base = '/',
    courses = [],
    episodes = [],
    oauthProxy = 'https://gittutorial-oauth.promised-land.workers.dev',
  }: {
    base?: string;
    courses?: EditorCourse[];
    episodes?: MediaEpisode[];
    oauthProxy?: string;
  } = $props();

  const localStore = new LocalMediaDraftStore();
  const repoStore = new RepoMediaStore({ base });

  let ready = $state(false);
  let doc = $state<MediaEditDocument | null>(null);
  let selectedRender = $state(0);
  let selectedTranscript = $state('');
  let showPreview = $state(true);
  let status = $state('');
  let error = $state('');
  let localDrafts = $state<MediaDraftSummary[]>([]);
  let publishedOptions = $state<Array<{ key: string; title: string }>>([]);
  let importInput = $state<HTMLInputElement>();
  let note = $state('');
  let savingRepo = $state(false);
  let signingIn = $state(false);
  let savedPrUrl = $state('');
  let savedBranch = $state('');
  let repo = $state<{
    status: 'checking' | 'unavailable' | 'unconfigured' | 'ready';
    configured: boolean;
    authenticated: boolean;
    login: string;
    message: string;
  }>({
    status: 'checking',
    configured: false,
    authenticated: false,
    login: '',
    message: '',
  });

  let publishedDocs: MediaEditDocument[] = [];
  let popupWindow: Window | null = null;
  let authTimer: number | undefined;
  let onAuthMessage: ((event: MessageEvent) => void) | undefined;

  const transcriptKeys = $derived(doc ? Object.keys(doc.transcripts) : []);
  const currentRender = $derived(doc?.renders[selectedRender] ?? null);
  const currentTranscript = $derived(
    doc && selectedTranscript ? (doc.transcripts[selectedTranscript] ?? null) : null,
  );
  const currentKey = $derived(doc ? `${doc.course}/${doc.id}` : '');
  const localDraftKeys = $derived(new Set(localDrafts.map((draft) => draft.key)));
  const isLocalDraft = $derived(currentKey ? localDraftKeys.has(currentKey) : false);
  const courseLessons = $derived(
    courses.find((course) => course.id === doc?.course)?.lessons ?? [],
  );
  const issues = $derived(doc ? validateMediaDocument(doc) : []);
  const selectedTranscriptInUse = $derived(
    Boolean(
      doc &&
        selectedTranscript &&
        doc.renders.some((render) => render.transcript === selectedTranscript),
    ),
  );
  const access = $derived(
    mediaEditorAccess({
      status: repo.status,
      authenticated: repo.authenticated,
      ready,
      hasDocument: doc !== null,
    }),
  );
  const preview = $derived.by(() => {
    if (!doc || !showPreview) {
      return null;
    }
    const render = doc.renders[selectedRender];
    if (!render) {
      return null;
    }
    const episode = previewEpisode(doc, render.render);
    if (!episode) {
      return null;
    }
    const assetBase = `${base.replace(/\/+$/, '')}/episodes`;
    return resolveMediaEpisode(episode, { assetBase });
  });

  function keyOf(document: MediaEditDocument): string {
    return `${document.course}/${document.id}`;
  }

  function cloneDocument(document: MediaEditDocument): MediaEditDocument {
    return structuredClone(document);
  }

  function setDocument(next: MediaEditDocument) {
    doc = cloneDocument(next);
    selectedRender = 0;
    selectedTranscript = doc.renders[0]?.transcript ?? Object.keys(doc.transcripts)[0] ?? '';
    error = '';
    status = '';
    savedPrUrl = '';
    savedBranch = '';
  }

  function refreshLocalDrafts() {
    try {
      localDrafts = localStore.list();
    } catch (cause) {
      localDrafts = [];
      error = cause instanceof Error ? cause.message : 'Local drafts could not be read.';
    }
  }

  async function initialize() {
    await checkSession();
  }

  function loadEditor() {
    publishedDocs = documentsFromMedia(episodes);
    publishedOptions = publishedDocs.map((entry) => ({
      key: keyOf(entry),
      title: entry.title || entry.id || 'Untitled episode',
    }));
    refreshLocalDrafts();

    const requested = new URLSearchParams(window.location.search).get('key');
    let initial: MediaEditDocument | undefined;
    let notice = '';

    if (requested) {
      initial = localStore.get(requested) ?? undefined;
      if (!initial) {
        const published = publishedDocs.find((entry) => keyOf(entry) === requested);
        if (published) {
          initial = cloneDocument(published);
        } else {
          notice = `Episode "${requested}" was not found. A new draft is open.`;
        }
      }
    } else if (localDrafts.length > 0) {
      initial = localStore.get(localDrafts[0].key) ?? undefined;
    } else if (publishedDocs.length > 0) {
      initial = cloneDocument(publishedDocs[0]);
    }

    setDocument(initial ?? createBlankDocument(courses[0]?.id ?? 'git-github'));
    if (notice) {
      error = notice;
    }
    ready = true;
  }

  function clearEditor() {
    ready = false;
    doc = null;
    selectedRender = 0;
    selectedTranscript = '';
    localDrafts = [];
    publishedDocs = [];
    publishedOptions = [];
    note = '';
    savedPrUrl = '';
    savedBranch = '';
    error = '';
    status = '';
  }

  async function checkSession() {
    repo = { ...repo, status: 'checking', message: '' };
    error = '';
    status = '';

    try {
      const session = await repoStore.session();
      if (!session.configured) {
        clearEditor();
        repo = {
          status: 'unconfigured',
          configured: false,
          authenticated: false,
          login: '',
          message: 'Set SESSION_SECRET on the Worker to enable the media editor.',
        };
        return;
      }
      if (!session.authenticated) {
        clearEditor();
        repo = {
          status: 'ready',
          configured: true,
          authenticated: false,
          login: '',
          message: '',
        };
        return;
      }
      repo = {
        status: 'ready',
        configured: true,
        authenticated: true,
        login: session.login ?? '',
        message: '',
      };
      if (!ready) {
        if (doc) {
          ready = true;
        } else {
          loadEditor();
        }
      }
    } catch (cause) {
      ready = false;
      const message =
        cause instanceof Error ? cause.message : 'The repository service is unavailable.';
      repo = {
        status: 'unavailable',
        configured: false,
        authenticated: false,
        login: '',
        message,
      };
    }
  }

  function oauthOrigin(): string {
    return new URL(`${oauthProxy.replace(/\/+$/, '')}/auth`).origin;
  }

  function cleanupAuth() {
    if (authTimer !== undefined) {
      window.clearInterval(authTimer);
      authTimer = undefined;
    }
    if (onAuthMessage) {
      window.removeEventListener('message', onAuthMessage);
      onAuthMessage = undefined;
    }
    if (popupWindow) {
      try {
        popupWindow.close();
      } catch {
        // The window may already be closed.
      }
      popupWindow = null;
    }
  }

  function signIn() {
    if (signingIn) {
      return;
    }
    cleanupAuth();
    error = '';
    status = '';

    const origin = oauthOrigin();
    const authUrl = new URL(`${oauthProxy.replace(/\/+$/, '')}/auth`);
    authUrl.searchParams.set('provider', 'github');
    authUrl.searchParams.set('scope', 'repo');

    const popup = window.open(
      authUrl.toString(),
      'gittutorial-media-oauth',
      'popup=yes,width=620,height=760',
    );
    if (!popup) {
      error = 'The sign-in window was blocked. Allow popups for this site and try again.';
      return;
    }

    signingIn = true;
    popupWindow = popup;

    const listener = (event: MessageEvent) => {
      void handleOAuthMessage(event, popup, origin);
    };
    onAuthMessage = listener;
    window.addEventListener('message', listener);

    authTimer = window.setInterval(() => {
      if (!popupWindow || popupWindow.closed) {
        cleanupAuth();
        if (signingIn) {
          signingIn = false;
          error = 'The sign-in window closed before GitHub finished.';
        }
        return;
      }
      try {
        popupWindow.postMessage('authorizing:github', origin);
      } catch {
        // The popup may still be navigating between origins.
      }
    }, 500);
  }

  async function handleOAuthMessage(event: MessageEvent, popup: Window, origin: string) {
    if (event.source !== popup || event.origin !== origin || typeof event.data !== 'string') {
      return;
    }
    if (!event.data.startsWith('authorization:github:')) {
      return;
    }

    const rest = event.data.slice('authorization:github:'.length);
    const separator = rest.indexOf(':');
    const outcome = separator === -1 ? rest : rest.slice(0, separator);
    const payloadText = separator === -1 ? '' : rest.slice(separator + 1);
    let payload: unknown = null;
    try {
      payload = JSON.parse(payloadText) as unknown;
    } catch {
      payload = null;
    }

    if (outcome === 'error') {
      cleanupAuth();
      signingIn = false;
      error =
        isRecord(payload) && typeof payload.message === 'string'
          ? payload.message
          : 'GitHub sign-in failed.';
      return;
    }
    if (outcome !== 'success') {
      return;
    }

    const token = isRecord(payload) && typeof payload.token === 'string' ? payload.token : '';
    if (!token) {
      cleanupAuth();
      signingIn = false;
      error = 'GitHub sign-in did not return an access token.';
      return;
    }

    cleanupAuth();
    status = 'Creating the editor session…';
    try {
      const session = await repoStore.login(token);
      repo = {
        status: 'ready',
        configured: true,
        authenticated: session.authenticated,
        login: session.login ?? '',
        message: '',
      };
      error = '';
      if (!ready) {
        if (doc) {
          ready = true;
        } else {
          loadEditor();
        }
      }
      status = `Signed in as ${session.login ?? 'GitHub user'}.`;
    } catch (cause) {
      status = '';
      error = cause instanceof Error ? cause.message : 'Could not create the editor session.';
    } finally {
      signingIn = false;
    }
  }

  async function signOut() {
    error = '';
    status = '';
    let failure = '';
    try {
      await repoStore.logout();
    } catch (cause) {
      failure = cause instanceof Error ? cause.message : 'Could not sign out.';
    } finally {
      cleanupAuth();
      clearEditor();
      repo = {
        status: 'ready',
        configured: true,
        authenticated: false,
        login: '',
        message: '',
      };
    }
    if (failure) {
      error = failure;
    } else {
      status = 'Signed out.';
    }
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  function isAvailableError(cause: unknown): boolean {
    return (
      cause instanceof MediaApiError &&
      (cause.status === 0 || cause.status === 404 || cause.status === 405)
    );
  }

  async function saveLocal() {
    if (!doc) {
      return;
    }
    try {
      const snapshot = $state.snapshot(doc) as MediaEditDocument;
      const saved = localStore.save(snapshot);
      refreshLocalDrafts();
      status = `Saved local draft "${saved.title || saved.key}".`;
      error = '';
    } catch (cause) {
      status = '';
      error = cause instanceof Error ? cause.message : 'The local draft could not be saved.';
    }
  }

  function deleteLocal() {
    if (!doc) {
      return;
    }
    const key = currentKey;
    if (!localDraftKeys.has(key)) {
      return;
    }
    if (!window.confirm(`Delete the local draft "${doc.title || key}"?`)) {
      return;
    }
    try {
      localStore.delete(key);
      refreshLocalDrafts();
      status = 'Local draft deleted from this browser.';
      error = '';
    } catch (cause) {
      status = '';
      error = cause instanceof Error ? cause.message : 'The local draft could not be deleted.';
    }
  }

  function exportJson() {
    if (!doc) {
      return;
    }
    const snapshot = $state.snapshot(doc) as MediaEditDocument;
    const blob = new Blob([`${JSON.stringify(snapshot, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = `${fileSlug(doc.id || doc.title || 'media-episode')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    status = 'Episode exported as JSON.';
  }

  async function importJson(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    try {
      const raw: unknown = JSON.parse(await file.text());
      const result = parseMediaEditDocument(raw);
      if (!result.document) {
        error = `That file is not a readable media episode. ${result.issues[0] ?? ''}`.trim();
        status = '';
        return;
      }
      setDocument(result.document);
      status = `Imported "${result.document.title || keyOf(result.document)}".`;
      error = '';
    } catch {
      error = 'That file could not be read as JSON.';
      status = '';
    } finally {
      input.value = '';
    }
  }

  async function saveToRepository() {
    if (!doc || savingRepo || repo.status !== 'ready' || !repo.authenticated) {
      return;
    }
    const snapshot = $state.snapshot(doc) as MediaEditDocument;
    const problems = validateMediaDocument(snapshot);
    if (problems.length > 0) {
      error = 'Fix the validation issues before saving to the repository.';
      status = '';
      return;
    }
    savingRepo = true;
    error = '';
    savedPrUrl = '';
    savedBranch = '';
    status = 'Saving draft branch and pull request…';
    try {
      const result = await repoStore.save(snapshot, note.trim());
      savedPrUrl = result.prUrl;
      savedBranch = result.branch;
      if (result.login) {
        repo.login = result.login;
      }
      status = `Saved to ${result.branch} and opened PR #${result.prNumber}.`;
    } catch (cause) {
      status = '';
      if (cause instanceof MediaApiError && cause.status === 401) {
        cleanupAuth();
        clearEditor();
        repo = {
          status: 'ready',
          configured: true,
          authenticated: false,
          login: '',
          message: '',
        };
        error = 'Your GitHub session expired. Sign in again to edit and save.';
      } else if (cause instanceof MediaApiError) {
        error = cause.message;
        if (isAvailableError(cause)) {
          repo = { ...repo, status: 'unavailable', message: cause.message };
        }
      } else {
        error = cause instanceof Error ? cause.message : 'The episode could not be saved.';
      }
    } finally {
      savingRepo = false;
    }
  }

  function fileSlug(value: string): string {
    return (
      value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'media-episode'
    );
  }

  function openPublished(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const value = select.value;
    select.value = '';
    if (!value) {
      return;
    }
    const found = publishedDocs.find((entry) => keyOf(entry) === value);
    if (!found) {
      error = `Published episode "${value}" was not found.`;
      return;
    }
    setDocument(found);
    status = `Opened ${value} from the published build.`;
  }

  function openLocal(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const value = select.value;
    select.value = '';
    if (!value) {
      return;
    }
    const loaded = localStore.get(value);
    if (!loaded) {
      error = `Local draft "${value}" could not be opened.`;
      return;
    }
    setDocument(loaded);
    status = `Opened local draft ${value}.`;
  }

  function newEpisode() {
    setDocument(createBlankDocument(courses[0]?.id ?? 'git-github'));
    status = 'Started a new local draft.';
  }

  function selectRender(index: number) {
    selectedRender = index;
    if (!doc) {
      return;
    }
    const render = doc.renders[index];
    if (render && doc.transcripts[render.transcript]) {
      selectedTranscript = render.transcript;
    }
  }

  function uniqueRenderName(kind: MediaKind): string {
    if (!doc) {
      return kind;
    }
    const baseName = kind === 'video' ? 'video' : 'audio';
    const used = new Set(doc.renders.map((render) => render.render));
    if (!used.has(baseName)) {
      return baseName;
    }
    let number = 2;
    while (used.has(`${baseName}-${number}`)) {
      number += 1;
    }
    return `${baseName}-${number}`;
  }

  function uniqueTranscriptName(): string {
    if (!doc) {
      return 'transcript.yaml';
    }
    if (!doc.transcripts['transcript.yaml']) {
      return 'transcript.yaml';
    }
    let number = 2;
    while (doc.transcripts[`transcript-${number}.yaml`]) {
      number += 1;
    }
    return `transcript-${number}.yaml`;
  }

  function addTranscript(select = true): string {
    if (!doc) {
      return '';
    }
    const key = uniqueTranscriptName();
    doc.transcripts[key] = {
      lang: 'en',
      label: 'English',
      cues: [{ start: 0, end: 4, text: '' }],
    };
    if (select) {
      selectedTranscript = key;
    }
    return key;
  }

  function addRender(kind: MediaKind) {
    if (!doc) {
      return;
    }
    const transcript = transcriptKeys[0] ?? addTranscript(false);
    doc.renders.push({
      render: uniqueRenderName(kind),
      kind,
      source: '',
      transcript,
    });
    selectedRender = doc.renders.length - 1;
    selectedTranscript = transcript;
    error = '';
    status = `Added ${kind} render "${doc.renders[selectedRender]?.render ?? ''}".`;
  }

  function removeRender() {
    if (!doc || doc.renders.length <= 1) {
      return;
    }
    doc.renders.splice(selectedRender, 1);
    selectedRender = Math.max(0, Math.min(selectedRender, doc.renders.length - 1));
    const render = doc.renders[selectedRender];
    if (render && doc.transcripts[render.transcript]) {
      selectedTranscript = render.transcript;
    }
    error = '';
  }

  function assignTranscript(render: MediaEditRender, key: string) {
    render.transcript = key;
    selectedTranscript = key;
  }

  function renameTranscript(oldKey: string, event: Event) {
    if (!doc) {
      return;
    }
    const input = event.currentTarget as HTMLInputElement;
    const next = input.value.trim();
    if (!next || next === oldKey) {
      input.value = oldKey;
      return;
    }
    if (doc.transcripts[next]) {
      error = `Transcript "${next}" already exists in this episode.`;
      input.value = oldKey;
      return;
    }
    const transcript = doc.transcripts[oldKey];
    if (!transcript) {
      input.value = oldKey;
      return;
    }
    doc.transcripts[next] = transcript;
    for (const render of doc.renders) {
      if (render.transcript === oldKey) {
        render.transcript = next;
      }
    }
    delete doc.transcripts[oldKey];
    selectedTranscript = next;
    error = '';
    status = `Renamed transcript to ${next}.`;
  }

  function removeTranscript() {
    if (!doc || !selectedTranscript) {
      return;
    }
    if (selectedTranscriptInUse) {
      error = `Transcript "${selectedTranscript}" is used by a render. Point renders at another transcript first.`;
      return;
    }
    const removed = selectedTranscript;
    delete doc.transcripts[removed];
    selectedTranscript = Object.keys(doc.transcripts)[0] ?? '';
    error = '';
    status = `Removed transcript ${removed}.`;
  }

  function addCue() {
    const transcript = currentTranscript;
    if (!transcript) {
      return;
    }
    const last = transcript.cues[transcript.cues.length - 1];
    const start =
      last && last.end !== undefined && Number.isFinite(last.end)
        ? last.end
        : last && Number.isFinite(last.start)
          ? last.start + 4
          : 0;
    transcript.cues.push({ start, end: start + 4, text: '' });
  }

  function removeCue(index: number) {
    const transcript = currentTranscript;
    if (!transcript || transcript.cues.length <= 1) {
      return;
    }
    transcript.cues.splice(index, 1);
  }

  function moveCue(index: number, direction: -1 | 1) {
    const transcript = currentTranscript;
    if (!transcript) {
      return;
    }
    const target = index + direction;
    if (target < 0 || target >= transcript.cues.length) {
      return;
    }
    const [entry] = transcript.cues.splice(index, 1);
    if (!entry) {
      return;
    }
    transcript.cues.splice(target, 0, entry);
  }

  function addCaption(render: MediaEditRender) {
    if (!render.captions) {
      render.captions = [];
    }
    const first = render.captions.length === 0;
    render.captions.push({
      label: first ? 'English' : `Caption ${render.captions.length + 1}`,
      src: '',
      lang: 'en',
      ...(first ? { default: true } : {}),
    });
  }

  function removeCaption(render: MediaEditRender, index: number) {
    render.captions?.splice(index, 1);
  }

  function setCaptionDefault(render: MediaEditRender, index: number, checked: boolean) {
    for (const [captionIndex, caption] of (render.captions ?? []).entries()) {
      if (checked && captionIndex === index) {
        caption.default = true;
      } else {
        delete (caption as Partial<MediaEditCaption>).default;
      }
    }
  }

  function numberFromInput(value: string): number {
    const trimmed = value.trim();
    if (!trimmed) {
      return Number.NaN;
    }
    return Number(trimmed);
  }

  function optionalNumberFromInput(value: string): number | undefined {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    return Number(trimmed);
  }

  function setRequiredNumber(event: Event, setter: (value: number) => void) {
    setter(numberFromInput((event.currentTarget as HTMLInputElement).value));
  }

  function setOptionalNumber(
    event: Event,
    setter: (value: number | undefined) => void,
  ) {
    setter(optionalNumberFromInput((event.currentTarget as HTMLInputElement).value));
  }

  function setOptionalText(event: Event, setter: (value: string | undefined) => void) {
    const value = (event.currentTarget as HTMLInputElement).value;
    setter(value.trim() ? value : undefined);
  }

  onMount(() => {
    void initialize();
  });

  onDestroy(cleanupAuth);
</script>

<section class="media-editor" aria-label="Media editor">
  <header class="editor-head">
    <div>
      <p class="editor-eyebrow">Media editor</p>
      <h1>Edit video and audio source</h1>
      <p class="editor-lede">
        Edit episode metadata, render manifests, and the single authored transcript. Sign in
        with GitHub to edit; viewing published video and audio is public and needs no account.
        Saving updates a draft branch and opens a pull request.
      </p>
    </div>
    {#if access === 'ready'}
      <div class="editor-actions">
        <button type="button" class="primary" onclick={saveLocal} disabled={!doc}>
          Save local draft
        </button>
        <button type="button" onclick={exportJson} disabled={!doc}>Export JSON</button>
        <button type="button" onclick={() => importInput?.click()}>Import JSON</button>
        <button type="button" onclick={deleteLocal} disabled={!doc || !isLocalDraft}>
          Delete local draft
        </button>
        <input
          class="visually-hidden"
          type="file"
          accept="application/json,.json"
          bind:this={importInput}
          onchange={importJson}
        />
      </div>
    {/if}
  </header>

  {#if access === 'checking'}
    <p class="editor-note" role="status">Checking editor access…</p>
  {:else if access === 'unavailable'}
    <div class="editor-gate" role="alert">
      <h2>Editing is unavailable on this deployment</h2>
      <p>
        The media editor needs the dynamic deployment and a GitHub session. Published video
        and audio pages remain available without an account.
      </p>
      {#if error}
        <p class="editor-error">{error}</p>
      {/if}
      <p class="editor-note repo-detail">{repo.message}</p>
      <div class="gate-actions">
        <a class="editor-link-button" href={`${base}media/`}>Browse video and audio</a>
        <button type="button" onclick={checkSession}>Retry connection</button>
      </div>
    </div>
  {:else if access === 'unconfigured'}
    <div class="editor-gate" role="alert">
      <h2>Editing is not configured</h2>
      <p>
        Media editing is disabled because this deployment has no editor session secret.
        Published video and audio pages remain available without an account.
      </p>
      {#if error}
        <p class="editor-error">{error}</p>
      {/if}
      <p class="editor-note repo-detail">{repo.message}</p>
      <div class="gate-actions">
        <a class="editor-link-button" href={`${base}media/`}>Browse video and audio</a>
        <button type="button" onclick={checkSession}>Retry connection</button>
      </div>
    </div>
  {:else if access === 'signed-out'}
    <div class="editor-gate" aria-label="Sign in to edit media">
      <h2>Sign in to edit media</h2>
      <p>
        Viewing video and audio is public. Sign in with GitHub to edit episode metadata,
        transcripts, and render manifests, or to save changes to a draft pull request.
      </p>
      {#if error}
        <p class="editor-error" role="alert">{error}</p>
      {/if}
      {#if status}
        <p class="editor-status" role="status">{status}</p>
      {/if}
      <div class="gate-actions">
        <button type="button" class="primary" onclick={signIn} disabled={signingIn}>
          {signingIn ? 'Waiting for GitHub…' : 'Sign in with GitHub'}
        </button>
        <a class="editor-link-button" href={`${base}media/`}>Browse video and audio</a>
      </div>
    </div>
  {:else if access === 'opening'}
    <p class="editor-note">Opening the media editor…</p>
  {:else if access === 'missing'}
    <p class="editor-error" role="alert">The editor could not open an episode.</p>
  {:else}
    {#if error}
      <p class="editor-error" role="alert">{error}</p>
    {/if}
    {#if status}
      <p class="editor-status" role="status">{status}</p>
    {/if}

    <div class="editor-library">
      <label>
        <span>Published episode</span>
        <select onchange={openPublished} disabled={publishedOptions.length === 0}>
          <option value="">Choose an episode…</option>
          {#each publishedOptions as option}
            <option value={option.key}>{option.title} · {option.key}</option>
          {/each}
        </select>
      </label>
      <label>
        <span>Local draft</span>
        <select onchange={openLocal} disabled={localDrafts.length === 0}>
          <option value="">Choose a local draft…</option>
          {#each localDrafts as draft}
            <option value={draft.key}>
              {draft.title || draft.id} · {draft.key}
            </option>
          {/each}
        </select>
      </label>
      <button type="button" onclick={newEpisode}>New episode</button>
      <p class="editor-note">
        Editing <code>{keyOf(doc)}</code>{#if isLocalDraft} · saved in this browser{/if}
      </p>
    </div>

    <div class="repo-bar">
      <div class="repo-status">
        <p class="repo-signed">
          Signed in as <strong>{repo.login || 'GitHub user'}</strong>. Saves update a
          <code>cms/media/…</code> draft branch and open a pull request into
          <code>development</code>.
        </p>
      </div>
      <div class="repo-actions">
        <label class="repo-note">
          <span>Pull request note</span>
          <input bind:value={note} placeholder="What changed?" />
        </label>
        <button
          type="button"
          class="primary"
          onclick={saveToRepository}
          disabled={savingRepo || issues.length > 0}
        >
          {savingRepo ? 'Saving…' : 'Save to repository'}
        </button>
        <button type="button" onclick={signOut} disabled={savingRepo}>Sign out</button>
      </div>
      {#if savedPrUrl}
        <p class="repo-result" role="status">
          Draft branch <code>{savedBranch}</code>:
          <a href={savedPrUrl} target="_blank" rel="noreferrer">Review pull request</a>
        </p>
      {/if}
    </div>

    {#if issues.length > 0}
      <div class="validation-panel" role="alert">
        <p>Fix {issues.length} validation issue{issues.length === 1 ? '' : 's'} before saving to the repository:</p>
        <ul>
          {#each issues as issue}
            <li><code>{issue.path}</code> {issue.message}</li>
          {/each}
        </ul>
      </div>
    {/if}

    <div class="editor-meta">
      <label>
        <span>Title</span>
        <input bind:value={doc.title} />
      </label>
      <label>
        <span>Course</span>
        <input bind:value={doc.course} list="editor-courses" />
        <datalist id="editor-courses">
          {#each courses as course}
            <option value={course.id}></option>
          {/each}
        </datalist>
      </label>
      <label>
        <span>Episode ID</span>
        <input bind:value={doc.id} placeholder="lowercase-kebab-case" />
      </label>
      <label>
        <span>Lesson</span>
        <input bind:value={doc.lesson} list="editor-lessons" placeholder="00-lesson-folder" />
        <datalist id="editor-lessons">
          {#each courseLessons as lesson}
            <option value={lesson.folder}>{lesson.title}</option>
          {/each}
        </datalist>
      </label>
      <label class="meta-wide">
        <span>Description</span>
        <textarea rows="2" bind:value={doc.description}></textarea>
      </label>
    </div>

    <div class="editor-columns" class:with-preview={showPreview}>
      <div class="editor-source">
        <section class="source-section" aria-label="Renders">
          <div class="section-head">
            <div>
              <h2>Renders</h2>
              <p class="editor-note">
                Each render has its own folder and manifest. Audio and video renders are
                independent and can share or override the transcript.
              </p>
            </div>
            <div class="section-actions">
              <button type="button" onclick={() => addRender('video')}>Add video render</button>
              <button type="button" onclick={() => addRender('audio')}>Add audio render</button>
              <button
                type="button"
                onclick={() => (showPreview = !showPreview)}
              >
                {showPreview ? 'Hide preview' : 'Show preview'}
              </button>
            </div>
          </div>

          {#if doc.renders.length === 0}
            <p class="editor-note">This episode has no renders. Add one to begin.</p>
          {:else}
            <div class="render-tabs" role="tablist" aria-label="Episode renders">
              {#each doc.renders as render, index}
                <button
                  type="button"
                  role="tab"
                  aria-selected={index === selectedRender}
                  class:active={index === selectedRender}
                  onclick={() => selectRender(index)}
                >
                  <span>{render.render || '(unnamed)'}</span>
                  <small>{render.kind}{render.label ? ` · ${render.label}` : ''}</small>
                </button>
              {/each}
            </div>

            {#if currentRender}
              {@const render = currentRender}
              <fieldset class="render-card">
                <legend>Render manifest</legend>
                <div class="field-grid">
                  <label>
                    <span>Folder</span>
                    <input bind:value={render.render} placeholder="video" />
                  </label>
                  <label>
                    <span>Kind</span>
                    <select bind:value={render.kind}>
                      <option value="video">Video</option>
                      <option value="audio">Audio</option>
                    </select>
                  </label>
                  <label>
                    <span>Label</span>
                    <input
                      value={render.label ?? ''}
                      placeholder="Defaults to the kind"
                      oninput={(event) =>
                        setOptionalText(event, (value) => (render.label = value))}
                    />
                  </label>
                  <label>
                    <span>Duration (seconds)</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={render.duration !== undefined && Number.isFinite(render.duration)
                        ? render.duration
                        : ''}
                      onchange={(event) =>
                        setOptionalNumber(event, (value) => (render.duration = value))}
                    />
                  </label>
                  <label class="field-wide">
                    <span>Source</span>
                    <input
                      bind:value={render.source}
                      placeholder="video/clip.mp4 or https://…"
                    />
                  </label>
                  <label class="field-wide">
                    <span>Poster</span>
                    <input
                      value={render.poster ?? ''}
                      placeholder="video/poster.jpg or https://…"
                      oninput={(event) =>
                        setOptionalText(event, (value) => (render.poster = value))}
                    />
                  </label>
                  <label class="field-wide">
                    <span>Transcript</span>
                    <select
                      value={render.transcript}
                      onchange={(event) =>
                        assignTranscript(
                          render,
                          (event.currentTarget as HTMLSelectElement).value,
                        )}
                    >
                      {#each transcriptKeys as key}
                        <option value={key}>{key}</option>
                      {/each}
                      {#if !transcriptKeys.includes(render.transcript)}
                        <option value={render.transcript}>
                          Missing: {render.transcript || '(none)'}
                        </option>
                      {/if}
                    </select>
                  </label>
                </div>

                {#if render.kind === 'audio'}
                  <p class="editor-note">
                    Audio renders use the transcript as readable text and have no caption track.
                  </p>
                {:else if !isRemoteMedia(render.source)}
                  <p class="editor-note">
                    Local video captions are generated from the transcript at build time. Point
                    the render at a different transcript file when the cut timing differs.
                  </p>
                {:else}
                  <div class="captions-editor">
                    <div class="captions-head">
                      <h3>Explicit captions</h3>
                      <button type="button" onclick={() => addCaption(render)}>Add caption track</button>
                    </div>
                    {#if !render.captions || render.captions.length === 0}
                      <p class="editor-note">
                        Remote embeds may declare caption tracks explicitly. Without any, the
                        transcript still displays below the player.
                      </p>
                    {:else}
                      {#each render.captions as caption, captionIndex}
                        <fieldset class="caption-card">
                          <legend>Caption {captionIndex + 1}</legend>
                          <div class="field-grid">
                            <label>
                              <span>Label</span>
                              <input bind:value={caption.label} />
                            </label>
                            <label>
                              <span>Language</span>
                              <input bind:value={caption.lang} placeholder="en" />
                            </label>
                            <label class="field-wide">
                              <span>Source</span>
                              <input
                                bind:value={caption.src}
                                placeholder="captions/en.vtt or https://…"
                              />
                            </label>
                            <label class="inline-check">
                              <input
                                type="checkbox"
                                checked={caption.default === true}
                                onchange={(event) =>
                                  setCaptionDefault(
                                    render,
                                    captionIndex,
                                    (event.currentTarget as HTMLInputElement).checked,
                                  )}
                              />
                              <span>Default track</span>
                            </label>
                          </div>
                          <div class="card-tools">
                            <button
                              type="button"
                              onclick={() => removeCaption(render, captionIndex)}
                            >
                              Remove caption
                            </button>
                          </div>
                        </fieldset>
                      {/each}
                    {/if}
                  </div>
                {/if}

                <div class="card-tools">
                  <button
                    type="button"
                    onclick={removeRender}
                    disabled={doc.renders.length <= 1}
                  >
                    Remove render
                  </button>
                </div>
              </fieldset>
            {/if}
          {/if}
        </section>

        <section class="source-section" aria-label="Transcripts">
          <div class="section-head">
            <div>
              <h2>Transcripts</h2>
              <p class="editor-note">
                Transcript YAML files are the single source of cue text and timing. A render
                points at one of these files.
              </p>
            </div>
            <div class="section-actions">
              <button type="button" onclick={() => addTranscript()}>Add transcript</button>
            </div>
          </div>

          <div class="transcript-tabs" role="tablist" aria-label="Transcript files">
            {#each transcriptKeys as key}
              <button
                type="button"
                role="tab"
                aria-selected={key === selectedTranscript}
                class:active={key === selectedTranscript}
                onclick={() => (selectedTranscript = key)}
              >
                {key}
              </button>
            {/each}
          </div>

          {#if currentTranscript}
            {@const transcript = currentTranscript}
            <div class="transcript-card">
              <div class="field-grid">
                <label>
                  <span>Transcript file</span>
                  <input
                    value={selectedTranscript}
                    onchange={(event) => renameTranscript(selectedTranscript, event)}
                  />
                </label>
                <label>
                  <span>Language</span>
                  <input bind:value={transcript.lang} placeholder="en" />
                </label>
                <label>
                  <span>Label</span>
                  <input bind:value={transcript.label} placeholder="English" />
                </label>
              </div>

              <div class="cues-head">
                <h3>{transcript.cues.length} cue{transcript.cues.length === 1 ? '' : 's'}</h3>
                <div class="section-actions">
                  <button type="button" onclick={addCue}>Add cue</button>
                  <button
                    type="button"
                    onclick={removeTranscript}
                    disabled={selectedTranscriptInUse}
                    title={selectedTranscriptInUse
                      ? 'Point every render at another transcript before removing this file.'
                      : undefined}
                  >
                    Remove transcript
                  </button>
                </div>
              </div>

              {#each transcript.cues as cue, cueIndex}
                <fieldset class="cue-card">
                  <legend>Cue {cueIndex + 1}</legend>
                  <div class="cue-times">
                    <label>
                      <span>Start (s)</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={Number.isFinite(cue.start) ? cue.start : ''}
                        onchange={(event) =>
                          setRequiredNumber(event, (value) => (cue.start = value))}
                      />
                    </label>
                    <label>
                      <span>End (s)</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={cue.end !== undefined && Number.isFinite(cue.end) ? cue.end : ''}
                        placeholder="Optional"
                        onchange={(event) =>
                          setOptionalNumber(event, (value) => (cue.end = value))}
                      />
                    </label>
                  </div>
                  <label>
                    <span>Text</span>
                    <textarea rows="2" bind:value={cue.text}></textarea>
                  </label>
                  <div class="card-tools">
                    <button
                      type="button"
                      onclick={() => moveCue(cueIndex, -1)}
                      disabled={cueIndex === 0}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      onclick={() => moveCue(cueIndex, 1)}
                      disabled={cueIndex === transcript.cues.length - 1}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onclick={() => removeCue(cueIndex)}
                      disabled={transcript.cues.length <= 1}
                    >
                      Remove cue
                    </button>
                  </div>
                </fieldset>
              {/each}
            </div>
          {:else}
            <p class="editor-note">No transcript files yet. Add one to attach cues to a render.</p>
          {/if}
        </section>
      </div>

      {#if showPreview}
        <aside class="media-preview" aria-label="Episode preview">
          <h2>Live preview</h2>
          {#if preview}
            <p class="editor-note">
              {preview.label ?? (preview.kind === 'video' ? 'Video' : 'Audio')} ·
              {preview.transcript.length} cue{preview.transcript.length === 1 ? '' : 's'}
            </p>
            <MediaPlayer episode={preview} />
            <p class="editor-note">
              Preview plays files already published into the site. Re-run the media tools and
              rebuild after changing media files or paths.
            </p>
          {:else}
            <p class="editor-note">Add a render to see the player and transcript preview.</p>
          {/if}
        </aside>
      {/if}
    </div>
  {/if}
</section>

<style>
  .media-editor {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .editor-head {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-items: flex-start;
    justify-content: space-between;
  }

  .editor-head h1 {
    margin-bottom: 0.3rem;
  }

  .editor-eyebrow {
    margin: 0 0 0.2rem;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .editor-lede {
    margin: 0;
    color: var(--muted);
    max-width: 68ch;
  }

  .editor-actions,
  .section-actions,
  .card-tools,
  .repo-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: flex-end;
  }

  .media-editor button {
    padding: 0.38rem 0.7rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .media-editor button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  .media-editor button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .media-editor button.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .editor-note,
  .editor-status,
  .editor-error,
  .validation-panel {
    margin: 0;
    padding: 0.55rem 0.8rem;
    border-radius: var(--radius);
    font-size: 0.9rem;
  }

  .editor-note {
    padding: 0;
    color: var(--muted);
  }

  .editor-status {
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    background: var(--surface);
  }

  .editor-error,
  .validation-panel {
    border: 1px solid var(--border);
    border-left: 4px solid #b23b3b;
    background: var(--surface);
  }

  .validation-panel p {
    margin: 0 0 0.35rem;
    font-weight: 600;
  }

  .validation-panel ul {
    margin: 0;
    padding-left: 1.25rem;
  }

  .editor-library {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: flex-end;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .editor-library label,
  .editor-meta label,
  .render-card label,
  .transcript-card label,
  .caption-card label,
  .cue-card label,
  .repo-note {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
  }

  .editor-library select,
  .editor-meta input,
  .editor-meta textarea,
  .render-card input,
  .render-card select,
  .transcript-card input,
  .transcript-card textarea,
  .caption-card input,
  .cue-card input,
  .cue-card textarea,
  .repo-note input {
    width: 100%;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-weight: 400;
  }

  .editor-library .editor-note {
    flex-basis: 100%;
  }

  .repo-bar {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .repo-status p {
    margin: 0;
  }

  .repo-signed {
    font-size: 0.92rem;
  }

  .editor-gate {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    max-width: 64ch;
    padding: 1.25rem 1.4rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .editor-gate h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  .editor-gate p {
    margin: 0;
  }

  .editor-gate .editor-note {
    padding: 0;
  }

  .gate-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-top: 0.25rem;
  }

  .editor-link-button {
    display: inline-block;
    padding: 0.38rem 0.7rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font-size: 0.9rem;
    text-decoration: none;
  }

  .editor-link-button:hover {
    border-color: var(--accent);
  }

  .repo-detail {
    display: block;
    margin-top: 0.25rem;
    font-size: 0.82rem;
  }

  .repo-result {
    margin: 0;
    font-size: 0.9rem;
  }

  .repo-note {
    flex: 1 1 220px;
  }

  .editor-meta {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    align-items: end;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .meta-wide {
    grid-column: 1 / -1;
  }

  .editor-columns {
    display: grid;
    gap: 1rem;
    align-items: start;
  }

  .editor-columns.with-preview {
    grid-template-columns: minmax(0, 1fr);
  }

  .editor-source {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }

  .source-section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    min-width: 0;
  }

  .section-head {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: flex-start;
    justify-content: space-between;
  }

  .section-head h2,
  .media-preview h2 {
    margin: 0 0 0.25rem;
    font-size: 1.1rem;
  }

  .render-tabs,
  .transcript-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .render-tabs button,
  .transcript-tabs button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.1rem;
    text-align: left;
  }

  .render-tabs button.active,
  .transcript-tabs button.active {
    border-color: var(--accent);
    background: var(--bg);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .render-tabs small {
    color: var(--muted);
    font-size: 0.75rem;
  }

  .render-card,
  .transcript-card,
  .caption-card,
  .cue-card {
    margin: 0;
    padding: 0.85rem 1rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    min-width: 0;
  }

  .render-card legend,
  .caption-card legend,
  .cue-card legend {
    padding: 0 0.3rem;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .field-grid {
    display: grid;
    gap: 0.65rem;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    align-items: end;
  }

  .field-wide {
    grid-column: 1 / -1;
  }

  .inline-check {
    flex-direction: row !important;
    align-items: center;
    gap: 0.4rem !important;
    padding-bottom: 0.4rem;
    color: var(--text) !important;
  }

  .inline-check input {
    width: auto;
  }

  .captions-editor {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    margin-top: 0.85rem;
  }

  .captions-head,
  .cues-head {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    justify-content: space-between;
  }

  .captions-head h3,
  .cues-head h3 {
    margin: 0;
    font-size: 0.95rem;
  }

  .caption-card,
  .cue-card {
    background: var(--surface);
  }

  .card-tools {
    margin-top: 0.65rem;
  }

  .transcript-card {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .cue-times {
    display: grid;
    gap: 0.65rem;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    margin-bottom: 0.6rem;
  }

  .media-preview {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    min-width: 0;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  @media (min-width: 960px) {
    .editor-columns.with-preview {
      grid-template-columns: minmax(0, 3fr) minmax(280px, 2fr);
    }

    .media-preview {
      position: sticky;
      top: 1rem;
      max-height: calc(100vh - 2rem);
      overflow-y: auto;
    }
  }
</style>
