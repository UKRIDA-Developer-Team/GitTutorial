#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseFile } from 'music-metadata';
import { KokoroTTS } from 'kokoro-js';
import { stringify as toYaml } from 'yaml';
import { numberFlag, parseArgs } from '../args.mjs';
import { WORK_ROOT, loadProfile } from '../profile.mjs';

const USAGE = `Usage: node tools/media/audio/build.mjs --profile <yaml> [options]

Synthesizes each transcript cue with Kokoro TTS, trims silence, and encodes
the episode audio track. Requires ffmpeg on PATH.

Options:
  --profile <yaml>     Episode profile (required)
  --voice <id>         Kokoro voice (default af_heart)
  --speed <number>     Kokoro speed (default 0.95)
  --lead <seconds>     Leading silence (default 0.5)
  --gap <seconds>      Silence between cues (default 0.3)
  --tail <seconds>     Trailing silence (default 0.8)
  --update-timings     Write the measured cue start/end back to transcript.yaml
  --help               Show this message

The encoded file is written to the profile's episode/audio path. Audio renders
have no authored caption files; the site build writes captions for video.`;

const { values } = parseArgs(process.argv.slice(2));
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const ffmpeg = 'ffmpeg';
const cacheKey = (voice, speed, text) =>
  createHash('sha1')
    .update(`${voice}\0${speed}\0${text}`)
    .digest('hex')
    .slice(0, 16);

try {
  const profile = loadProfile(values.profile);
  const voice = String(values.voice ?? 'af_heart');
  const speed = numberFlag(values.speed, 0.95);
  const lead = numberFlag(values.lead, 0.5);
  const gap = numberFlag(values.gap, 0.3);
  const tail = numberFlag(values.tail, 0.8);

  if (!profile.audioPath) {
    throw new Error(`${profile.slug}: profile needs an audio path`);
  }

  const texts = profile.cues.map((cue) => String(cue.text ?? '').trim());
  if (texts.length === 0 || texts.some((text) => text.length === 0)) {
    throw new Error(`${profile.slug}: every transcript cue needs text`);
  }

  const cacheDir = join(WORK_ROOT, 'audio', 'cache');
  const episodeWork = join(WORK_ROOT, 'audio', profile.slug);
  const trimDir = join(episodeWork, 'trim');
  mkdirSync(cacheDir, { recursive: true });
  mkdirSync(trimDir, { recursive: true });

  const missing = [...new Set(texts)].filter(
    (text) => !existsSync(join(cacheDir, `${cacheKey(voice, speed, text)}.wav`)),
  );

  console.log(`${texts.length} cue(s), ${missing.length} to synthesize`);

  if (missing.length > 0) {
    const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
      dtype: 'q8',
      device: 'cpu',
    });
    for (const text of missing) {
      process.stdout.write(`synth: ${text.slice(0, 46)}… `);
      const audio = await tts.generate(text, { voice, speed });
      await audio.save(join(cacheDir, `${cacheKey(voice, speed, text)}.wav`));
      console.log('done');
    }
  }

  const trimmed = [];
  const durations = [];

  for (let index = 0; index < texts.length; index += 1) {
    const out = join(trimDir, `cue-${String(index + 1).padStart(2, '0')}.wav`);
    execFileSync(
      ffmpeg,
      [
        '-y',
        '-i',
        join(cacheDir, `${cacheKey(voice, speed, texts[index])}.wav`),
        '-af',
        'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse',
        '-ar',
        '24000',
        '-ac',
        '1',
        '-c:a',
        'pcm_s16le',
        out,
      ],
      { stdio: 'ignore' },
    );
    const metadata = await parseFile(out);
    const duration = metadata.format.duration ?? 0;
    durations.push(duration);
    trimmed.push(out);
  }

  const silence = (name, seconds) => {
    const file = join(episodeWork, `${name}.wav`);
    execFileSync(
      ffmpeg,
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anullsrc=r=24000:cl=mono',
        '-t',
        String(seconds),
        '-c:a',
        'pcm_s16le',
        file,
      ],
      { stdio: 'ignore' },
    );
    return file;
  };

  const list = [];
  if (lead > 0) {
    list.push(silence('lead', lead));
  }

  const between = gap > 0 ? silence('gap', gap) : undefined;
  trimmed.forEach((file, index) => {
    list.push(file);
    if (index < trimmed.length - 1 && between) {
      list.push(between);
    }
  });

  if (tail > 0) {
    list.push(silence('tail', tail));
  }

  const listPath = join(episodeWork, 'concat.txt');
  writeFileSync(listPath, list.map((file) => `file '${resolve(file)}'`).join('\n') + '\n');

  mkdirSync(dirname(profile.audioPath), { recursive: true });
  console.log('encoding', profile.audioPath);
  execFileSync(
    ffmpeg,
    [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-af',
      'loudnorm=I=-16:TP=-1.5:LRA=11',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '96k',
      '-ac',
      '1',
      '-ar',
      '44100',
      profile.audioPath,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );

  const encoded = await parseFile(profile.audioPath);
  const total = encoded.format.duration ?? lead + durations.reduce((sum, value) => sum + value, 0) + gap * (texts.length - 1) + tail;

  const timed = [];
  let cursor = lead;
  for (let index = 0; index < durations.length; index += 1) {
    const start = cursor;
    const end = start + durations[index];
    timed.push({ start: Number(start.toFixed(2)), end: Number(end.toFixed(2)) });
    cursor = end + gap;
  }

  const existing = profile.cues.map((cue) => ({ ...cue }));
  const drift = timed.reduce((max, cue, index) => {
    const prior = existing[index] ?? {};
    return Math.max(
      max,
      Math.abs((prior.start ?? 0) - cue.start),
      Math.abs((prior.end ?? cue.end ?? 0) - cue.end),
    );
  }, 0);

  if (values['update-timings']) {
    profile.transcript.cues = existing.map((cue, index) => ({
      ...cue,
      ...timed[index],
    }));
    writeFileSync(profile.transcriptFile, toYaml(profile.transcript));
    console.log(`updated ${profile.transcriptFile}`);
  } else if (drift > 0.05) {
    console.log(
      `cue timing differs by up to ${drift.toFixed(2)}s; rerun with --update-timings to sync transcript.yaml`,
    );
  }

  const words = texts.reduce((sum, text) => sum + text.split(/\s+/).length, 0);
  console.log(
    `audio ${total.toFixed(1)}s, ${words} words, ${texts.length} cues -> ${profile.audioPath}`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
