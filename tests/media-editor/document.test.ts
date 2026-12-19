import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { loadMedia } from '../../scripts/content/load-media';
import {
  MEDIA_EDIT_VERSION,
  createBlankDocument,
  documentsFromMedia,
  parseMediaEditDocument,
  previewEpisode,
  validateMediaDocument,
  type MediaEditDocument,
} from '../../shared/media-editor/document';
import { serializeMediaDocument } from '../../shared/media-editor/serialize';

const fixture = 'tests/fixtures/media-fixtures';

function fixtureDocument(): MediaEditDocument {
  const [document] = documentsFromMedia(loadMedia(fixture).episodes);
  if (!document) {
    throw new Error('The media fixture did not load.');
  }
  return document;
}

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('documentsFromMedia', () => {
  it('groups renders into one editable episode document', () => {
    const documents = documentsFromMedia(loadMedia(fixture).episodes);

    expect(documents).toHaveLength(1);
    expect(documents[0]).toMatchObject({
      version: MEDIA_EDIT_VERSION,
      course: 'sample-course',
      id: 'sample-episode',
      title: 'Commits and Areas',
      lesson: '01-commands',
      description: 'A short episode about commits.',
    });

    const document = documents[0]!;
    expect(document.renders).toEqual([
      {
        render: 'audio',
        kind: 'audio',
        source: 'audio/sample.mp3',
        duration: 95,
        transcript: 'transcript.yaml',
      },
      {
        render: 'video',
        kind: 'video',
        label: 'Video with captions',
        source: 'video/sample.mp4',
        poster: 'video/poster.jpg',
        duration: 95,
        transcript: 'transcript.yaml',
      },
      {
        render: 'video-drift',
        kind: 'video',
        source: 'video-drift/sample.mp4',
        poster: 'video-drift/poster.jpg',
        duration: 98,
        transcript: 'video-drift/transcript.yaml',
      },
    ]);

    expect(Object.keys(document.transcripts).sort()).toEqual([
      'transcript.yaml',
      'video-drift/transcript.yaml',
    ]);
    expect(document.transcripts['transcript.yaml']).toMatchObject({
      lang: 'en',
      label: 'English',
    });
    expect(document.transcripts['transcript.yaml']?.cues).toHaveLength(2);
    expect(document.transcripts['video-drift/transcript.yaml']?.cues[0]).toEqual({
      start: 3,
      end: 8,
      text: 'A commit records a snapshot.',
    });
  });

  it('keeps explicit remote captions and drops generated caption tracks', () => {
    const [document] = documentsFromMedia([
      {
        id: 'remote',
        render: 'video',
        course: 'sample-course',
        title: 'Remote episode',
        kind: 'video',
        source: 'https://example.com/video.mp4',
        captions: [
          { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
          { label: 'Generated', src: 'video/captions/en.vtt', generated: true },
        ],
        transcript: [{ start: 0, end: 4, text: 'Hello.' }],
        transcriptFile: 'transcript.yaml',
        transcriptLabel: 'English',
        lang: 'en',
        file: 'media/sample-course/remote/video/manifest.yaml',
      },
    ]);

    expect(document?.renders[0]?.captions).toEqual([
      { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
    ]);
  });
});

describe('parseMediaEditDocument', () => {
  it('round-trips a stored document and ignores unknown fields', () => {
    const original = fixtureDocument();
    const imported = JSON.parse(
      JSON.stringify({ ...original, extra: true, renders: original.renders }),
    ) as unknown;

    const result = parseMediaEditDocument(imported);

    expect(result.issues).toEqual([]);
    expect(result.document).toEqual(original);
  });

  it('rejects a non-object and an unsupported version', () => {
    expect(parseMediaEditDocument(null).document).toBeUndefined();
    expect(parseMediaEditDocument([]).document).toBeUndefined();

    const result = parseMediaEditDocument({
      ...fixtureDocument(),
      version: 99,
    });
    expect(result.document).toBeUndefined();
    expect(result.issues.join(' ')).toMatch(/unsupported document version/i);
  });

  it('reports malformed metadata, transcripts, cues, and renders', () => {
    const result = parseMediaEditDocument({
      course: 42,
      id: 'sample',
      title: 5,
      transcripts: {
        'transcript.yaml': {
          lang: 'en',
          label: 'English',
          cues: [
            { start: 'zero', text: 'Bad start.' },
            { start: 1, end: 'two', text: 'Bad end.' },
          ],
        },
        'broken.yaml': 'not an object',
      },
      renders: [
        { render: 'video', kind: 'video', source: 'video.mp4', transcript: 'transcript.yaml' },
        { render: 'audio', kind: 'audio', source: 'audio.mp3', transcript: 'transcript.yaml', duration: Number.NaN },
        { render: 'video', kind: 'video', source: 'video.mp4', transcript: 'transcript.yaml', label: 7 },
        { render: 'caption', kind: 'video', source: 'video.mp4', transcript: 'transcript.yaml', captions: [{ label: 'English' }] },
        'not an object',
      ],
    });

    expect(result.document).toBeUndefined();
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('course must be a string'),
        expect.stringContaining('title must be a string'),
        expect.stringContaining('cues[0] needs a numeric start'),
        expect.stringContaining('cues[1].end must be a number'),
        expect.stringContaining('transcripts.broken.yaml must be an object'),
        expect.stringContaining('renders[1].duration must be a finite number'),
        expect.stringContaining('renders[2].label must be a string'),
        expect.stringContaining('renders[3].captions[0] needs string label and src'),
        expect.stringContaining('renders[4] must be an object'),
      ]),
    );
  });

  it('drops empty optional fields while keeping required values', () => {
    const result = parseMediaEditDocument({
      version: MEDIA_EDIT_VERSION,
      course: 'sample-course',
      id: 'sample',
      title: 'Sample',
      lesson: '  ',
      description: ' ',
      transcripts: {},
      renders: [],
    });

    expect(result.document).toMatchObject({
      course: 'sample-course',
      id: 'sample',
      title: 'Sample',
      transcripts: {},
      renders: [],
    });
    expect(result.document?.lesson).toBeUndefined();
    expect(result.document?.description).toBeUndefined();
  });
});

describe('validateMediaDocument', () => {
  it('accepts the fixture document and a blank draft after adding a render', () => {
    expect(validateMediaDocument(fixtureDocument())).toEqual([]);

    const blank = createBlankDocument('sample-course');
    expect(validateMediaDocument(blank).map((issue) => issue.path)).toContain('renders');

    blank.renders.push({
      render: 'video',
      kind: 'video',
      source: 'video/sample.mp4',
      transcript: 'transcript.yaml',
    });
    blank.transcripts['transcript.yaml']!.cues[0]!.text = 'Hello.';
    expect(validateMediaDocument(blank)).toEqual([]);
  });

  it('reports metadata, cue timing, and transcript reference problems', () => {
    const document = fixtureDocument();
    document.course = 'Bad Course';
    document.id = 'Bad_ID';
    document.title = ' ';
    document.renders[0]!.transcript = 'missing.yaml';
    document.transcripts['transcript.yaml']!.lang = 'not a tag';
    document.transcripts['transcript.yaml']!.label = ' ';
    document.transcripts['transcript.yaml']!.cues = [
      { start: 5, end: 4, text: '' },
      { start: -1, end: 2, text: 'Out of order.' },
      { start: 1, text: 'Earlier than the previous cue.' },
    ];

    const issues = validateMediaDocument(document);
    const paths = issues.map((issue) => issue.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'course',
        'id',
        'title',
        'renders[0].transcript',
        'transcripts.transcript.yaml.lang',
        'transcripts.transcript.yaml.label',
        'transcripts.transcript.yaml.cues[0].end',
        'transcripts.transcript.yaml.cues[0].text',
        'transcripts.transcript.yaml.cues[1].start',
        'transcripts.transcript.yaml.cues[2].start',
      ]),
    );
  });

  it('rejects unsafe transcript paths and paths that look like manifests', () => {
    for (const path of [
      '../escape.yaml',
      './transcript.yaml',
      'transcript.txt',
      'episode.yaml',
      'video/manifest.yaml',
    ]) {
      const document = fixtureDocument();
      document.transcripts[path] = {
        lang: 'en',
        label: 'English',
        cues: [{ start: 0, end: 1, text: 'One.' }],
      };
      document.renders[0]!.transcript = path;

      expect(validateMediaDocument(document).map((issue) => issue.path)).toContain(
        'transcripts.' + path,
      );
    }
  });

  it('rejects duplicate render folders and colliding labels', () => {
    const document = fixtureDocument();
    document.renders.push(
      {
        render: 'video',
        kind: 'video',
        label: 'VIDEO',
        source: 'video/sample.mp4',
        transcript: 'transcript.yaml',
      },
      {
        render: 'audio-two',
        kind: 'audio',
        label: 'Video With Captions',
        source: 'audio/sample.mp3',
        transcript: 'transcript.yaml',
      },
      {
        render: 'audio-three',
        kind: 'audio',
        source: 'audio/sample.mp3',
        transcript: 'transcript.yaml',
      },
    );

    const messages = validateMediaDocument(document).map(
      (issue) => `${issue.path} ${issue.message}`,
    );

    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('render folder "video" is used twice'),
        expect.stringContaining('label "VIDEO" is already used by render "video-drift"'),
        expect.stringContaining(
          'label "Video With Captions" is already used by render "video"',
        ),
        expect.stringContaining('label "Audio" is already used by render "audio"'),
      ]),
    );
  });

  it('validates source, poster, duration, and cue overruns', () => {
    const document = fixtureDocument();
    document.renders[0] = {
      render: 'Bad Render',
      kind: 'audio',
      label: '  ',
      source: '../outside.mp3',
      poster: '../outside.jpg',
      duration: 0,
      transcript: 'transcript.yaml',
    };
    document.renders[1]!.source = 'https://';
    document.renders[1]!.duration = 4;

    const messages = validateMediaDocument(document).map(
      (issue) => `${issue.path}: ${issue.message}`,
    );

    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('renders[0].render: render folder must be lowercase kebab-case'),
        expect.stringContaining('renders[0].label: label must be non-empty'),
        expect.stringContaining('renders[0].source: source must stay inside the episode folder'),
        expect.stringContaining('renders[0].poster: poster must stay inside the episode folder'),
        expect.stringContaining('renders[0].duration: duration must be a positive number'),
        expect.stringContaining('renders[1].source: source is not a valid HTTP(S) URL'),
        expect.stringContaining('renders[1].duration: cue 2 ends at 12s'),
      ]),
    );
  });

  it('allows captions only on remote video and validates each track', () => {
    const local = fixtureDocument();
    local.renders[1]!.captions = [
      { label: 'English', src: 'video/captions/en.vtt', lang: 'en' },
    ];
    local.renders[0]!.captions = [
      { label: 'English', src: 'audio/captions/en.vtt', lang: 'en' },
    ];

    const localMessages = validateMediaDocument(local).map((issue) => issue.message);
    expect(localMessages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('audio renders have no caption track'),
        expect.stringContaining('local video captions are generated from the transcript'),
      ]),
    );

    const remote = fixtureDocument();
    remote.renders[1] = {
      render: 'video',
      kind: 'video',
      source: 'https://example.com/video.mp4',
      duration: 95,
      transcript: 'transcript.yaml',
      captions: [
        { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
        { label: 'English', src: 'https://', lang: 'xx_invalid', default: true },
        { label: ' ', src: '../bad.vtt' },
      ],
    };

    const remoteIssues = validateMediaDocument(remote).map(
      (issue) => `${issue.path}: ${issue.message}`,
    );
    expect(remoteIssues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('renders[1].captions[1].label: caption label "English" is used twice'),
        expect.stringContaining('renders[1].captions[1].src: caption src is not a valid HTTP(S) URL'),
        expect.stringContaining('renders[1].captions[1].lang: language tag "xx_invalid" is not valid'),
        expect.stringContaining('renders[1].captions[2].label: needs a label'),
        expect.stringContaining('renders[1].captions[2].src: caption src must stay inside the episode folder'),
        expect.stringContaining('renders[1].captions[2].lang: needs a language tag'),
        expect.stringContaining('renders[1].captions: only one caption track may be default'),
      ]),
    );
  });
});

describe('previewEpisode', () => {
  it('builds the resolved-data shape the player receives', () => {
    const document = fixtureDocument();
    const preview = previewEpisode(document, 'video-drift');

    expect(preview).toMatchObject({
      id: 'sample-episode',
      render: 'video-drift',
      course: 'sample-course',
      lesson: '01-commands',
      title: 'Commits and Areas',
      kind: 'video',
      source: 'video-drift/sample.mp4',
      poster: 'video-drift/poster.jpg',
      duration: 98,
      lang: 'en',
      transcriptFile: 'video-drift/transcript.yaml',
      transcriptLabel: 'English',
      file: 'media/sample-course/sample-episode/video-drift/manifest.yaml',
    });
    expect(preview?.transcript).toEqual(document.transcripts['video-drift/transcript.yaml']?.cues);
    expect(preview?.captions).toEqual([]);
    expect(previewEpisode(document, 'missing')).toBeUndefined();
  });

  it('keeps explicit remote captions on the preview', () => {
    const document = fixtureDocument();
    document.renders[1] = {
      render: 'video',
      kind: 'video',
      source: 'https://example.com/video.mp4',
      transcript: 'transcript.yaml',
      captions: [
        { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
      ],
    };

    expect(previewEpisode(document, 'video')?.captions).toEqual([
      {
        label: 'English',
        src: 'https://example.com/en.vtt',
        lang: 'en',
        default: true,
      },
    ]);
  });
});

describe('serializeMediaDocument', () => {
  it('writes episode, transcript, and render YAML in the authored layout', () => {
    const document = fixtureDocument();
    document.transcripts['unused.yaml'] = {
      lang: 'en',
      label: 'Unused',
      cues: [{ start: 0, end: 1, text: 'Unused.' }],
    };
    document.renders[1]!.captions = undefined;

    const serialized = serializeMediaDocument(document);

    expect(serialized.directory).toBe('media/sample-course/sample-episode');
    expect(serialized.files.map((file) => file.path)).toEqual([
      'media/sample-course/sample-episode/episode.yaml',
      'media/sample-course/sample-episode/transcript.yaml',
      'media/sample-course/sample-episode/video-drift/transcript.yaml',
      'media/sample-course/sample-episode/audio/manifest.yaml',
      'media/sample-course/sample-episode/video/manifest.yaml',
      'media/sample-course/sample-episode/video-drift/manifest.yaml',
    ]);

    const episode = parseYaml(serialized.files[0]!.content);
    expect(episode).toEqual({
      title: 'Commits and Areas',
      lesson: '01-commands',
      description: 'A short episode about commits.',
    });

    const transcript = parseYaml(serialized.files[1]!.content);
    expect(transcript).toMatchObject({ lang: 'en', label: 'English' });
    expect(transcript.cues[0]).toEqual({ start: 0, end: 5, text: 'A commit records a snapshot.' });

    const audioManifest = parseYaml(serialized.files[3]!.content);
    expect(audioManifest).toEqual({
      kind: 'audio',
      source: 'audio/sample.mp3',
      duration: 95,
      transcript: 'transcript.yaml',
    });

    const videoManifest = parseYaml(serialized.files[4]!.content);
    expect(videoManifest).toEqual({
      kind: 'video',
      label: 'Video with captions',
      source: 'video/sample.mp4',
      poster: 'video/poster.jpg',
      duration: 95,
      transcript: 'transcript.yaml',
    });
  });

  it('round-trips through the loader when written to a media folder', () => {
    const document = fixtureDocument();
    document.renders[1]!.captions = [
      { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
    ];
    document.renders[1]!.source = 'https://example.com/video.mp4';
    const serialized = serializeMediaDocument(document);

    const root = mkdtempSync(join(tmpdir(), 'gittutorial-media-'));
    temporaryDirectories.push(root);
    for (const file of serialized.files) {
      const path = join(root, file.path.replace(/^media\//, ''));
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, file.content);
    }

    const loaded = loadMedia(root);
    expect(loaded.issues).toEqual([]);
    expect(documentsFromMedia(loaded.episodes)).toEqual([document]);
  });

  it('keeps explicit remote caption tracks when serializing', () => {
    const document = fixtureDocument();
    document.renders[1] = {
      render: 'video',
      kind: 'video',
      source: 'https://example.com/video.mp4',
      transcript: 'transcript.yaml',
      captions: [
        { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
      ],
    };

    const serialized = serializeMediaDocument(document);
    const manifestPath = 'media/sample-course/sample-episode/video/manifest.yaml';
    const manifest = parseYaml(
      serialized.files.find((file) => file.path === manifestPath)!.content,
    );

    expect(manifest).toEqual({
      kind: 'video',
      source: 'https://example.com/video.mp4',
      transcript: 'transcript.yaml',
      captions: [
        { label: 'English', src: 'https://example.com/en.vtt', lang: 'en', default: true },
      ],
    });
  });
});
