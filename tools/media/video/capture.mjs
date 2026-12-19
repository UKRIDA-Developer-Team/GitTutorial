#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { chromium } from 'playwright';
import { listFlag, parseArgs } from '../args.mjs';
import { WORK_ROOT, loadProfile, selectRenders, timelineFor } from '../profile.mjs';
import { renderHtml } from './html.mjs';
import { renderSvg } from './svg.mjs';

const USAGE = `Usage: node tools/media/video/capture.mjs --profile <yaml> [options]

Renders one PNG per beat into the working folder. Runs before build.mjs.

Options:
  --profile <yaml>   Episode profile (required)
  --render <name>    Limit to one render; repeat for several (default all)
  --help             Show this message

Pipelines:
  html  Playwright Chromium screenshot of renderHtml (needs matching fonts)
  svg   resvg rasterization of renderSvg`;

const { values } = parseArgs(process.argv.slice(2));
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

let browser;

try {
  const profile = loadProfile(values.profile);
  const selected = selectRenders(profile, listFlag(values.render));

  for (const render of selected) {
    const pipeline = render.pipeline ?? 'svg';
    if (pipeline !== 'html' && pipeline !== 'svg') {
      throw new Error(`${profile.slug}/${render.name}: unknown pipeline "${pipeline}"`);
    }
  }

  if (selected.some((render) => (render.pipeline ?? 'svg') === 'html')) {
    browser = await chromium.launch();
  }

  for (const render of selected) {
    const pipeline = render.pipeline ?? 'svg';
    const beats = timelineFor(profile, render);
    const dir = join(WORK_ROOT, 'video', profile.slug, render.name, 'frames');
    mkdirSync(dir, { recursive: true });

    if (pipeline === 'html') {
      const page = await browser.newPage({
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
      });

      for (const [index, beat] of beats.entries()) {
        await page.setContent(renderHtml(beat, index, beats.length, profile.brand ?? ''), {
          waitUntil: 'load',
        });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: `${dir}/${String(index).padStart(2, '0')}.png`,
          type: 'png',
        });
      }

      await page.close();
    } else {
      for (const [index, beat] of beats.entries()) {
        const svg = renderSvg(beat, index, beats.length, profile.brand ?? '');
        const resvg = new Resvg(svg, {
          fitTo: { mode: 'width', value: 1920 },
          font: { loadSystemFonts: true, defaultFontFamily: 'Inter' },
        });
        writeFileSync(`${dir}/${String(index).padStart(2, '0')}.png`, resvg.render().asPng());
      }
    }

    console.log(`${render.name} (${pipeline}): ${beats.length} beats -> ${dir}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) {
    await browser.close();
  }
}
