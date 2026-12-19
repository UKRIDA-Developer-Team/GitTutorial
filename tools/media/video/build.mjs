#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { listFlag, parseArgs } from '../args.mjs';
import { WORK_ROOT, loadProfile, selectRenders, timelineFor } from '../profile.mjs';

const USAGE = `Usage: node tools/media/video/build.mjs --profile <yaml> [options]

Encodes each beat PNG into a clip, crossfades clips in timeline order, mixes
the episode audio with the configured offset, and writes the render's MP4 and
poster. Requires ffmpeg on PATH and frames from capture.mjs.

Options:
  --profile <yaml>   Episode profile (required)
  --render <name>    Limit to one render; repeat for several (default all)
  --fresh            Rebuild clips from scratch instead of reusing existing ones
  --help             Show this message`;

const FADE = 0.35;
const FPS = 25;

const { values } = parseArgs(process.argv.slice(2));
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const run = (args) =>
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-threads', '2', ...args], {
    stdio: 'inherit',
  });

try {
  const profile = loadProfile(values.profile);
  const selected = selectRenders(profile, listFlag(values.render));

  if (!profile.audioPath || !existsSync(profile.audioPath)) {
    throw new Error(
      `${profile.slug}: audio track is missing; run the audio builder or set profile.audio`,
    );
  }

  for (const render of selected) {
    const beats = timelineFor(profile, render);
    const framesDir = join(WORK_ROOT, 'video', profile.slug, render.name, 'frames');
    const clipsDir = join(WORK_ROOT, 'video', profile.slug, render.name, 'clips');
    const output = join(profile.episodeDir, render.output);
    const poster = join(profile.episodeDir, render.poster);

    if (values.fresh) {
      rmSync(clipsDir, { recursive: true, force: true });
    }
    mkdirSync(clipsDir, { recursive: true });
    mkdirSync(dirname(output), { recursive: true });
    mkdirSync(dirname(poster), { recursive: true });

    const lengths = beats.map((beat) => beat.end - beat.start);
    const files = [];

    for (const [index, frame] of beats.entries()) {
      const frameFile = join(framesDir, `${String(index).padStart(2, '0')}.png`);
      if (!existsSync(frameFile)) {
        throw new Error(
          `${profile.slug}/${render.name}: missing frame ${frameFile}; run capture.mjs first`,
        );
      }

      const seconds = index === 0 ? lengths[index] : lengths[index] + FADE;
      const frameCount = Math.round(seconds * FPS);
      const zoom =
        index % 2 === 0
          ? `min(1.001+0.00035*on,1.09)`
          : `max(1.09-0.00035*on,1.001)`;
      const file = join(clipsDir, `${String(index).padStart(2, '0')}.mp4`);

      if (existsSync(file) && statSync(file).size > 10_000) {
        files.push(file);
        console.log(`${render.name} clip ${index + 1}/${beats.length} (reused)`);
        continue;
      }

      run([
        '-i',
        frameFile,
        '-vf',
        `zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frameCount}:s=1920x1080:fps=${FPS},format=yuv420p`,
        '-frames:v',
        String(frameCount),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '18',
        file,
      ]);

      files.push(file);
      console.log(`${render.name} clip ${index + 1}/${beats.length} (${seconds.toFixed(2)}s)`);
    }

    const inputs = files.flatMap((file) => ['-i', file]);
    const transitions = [];
    let boundary = lengths[0];

    for (let index = 1; index < files.length; index += 1) {
      const from = index === 1 ? '[0:v]' : `[v${index - 1}]`;
      transitions.push(
        `${from}[${index}:v]xfade=transition=fade:duration=${FADE}:offset=${(boundary - FADE).toFixed(3)}[v${index}]`,
      );
      boundary += lengths[index];
    }

    const silent = join(clipsDir, 'silent.mp4');
    rmSync(silent, { force: true });
    run([
      ...inputs,
      '-filter_complex',
      transitions.join(';'),
      '-map',
      `[v${files.length - 1}]`,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(FPS),
      silent,
    ]);

    const offset = Number(render.offset ?? 0);
    const delay = Math.round(offset * 1000);
    run([
      '-i',
      silent,
      '-i',
      profile.audioPath,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-af',
      `adelay=${delay}|${delay},apad`,
      '-t',
      String(render.duration),
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      output,
    ]);

    const posterFrame = join(
      framesDir,
      `${String(render.posterFrame ?? 0).padStart(2, '0')}.png`,
    );
    if (!existsSync(posterFrame)) {
      throw new Error(
        `${profile.slug}/${render.name}: missing poster frame ${posterFrame}`,
      );
    }
    run(['-i', posterFrame, '-q:v', '3', poster]);

    console.log(`${render.name} done: ${output}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
