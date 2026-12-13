import type { MediaCue } from './types';

/**
 * Writes WebVTT from transcript cues. Captions are an output of the transcript,
 * never a second authored copy, so a render's subtitle track always matches the
 * text the page displays.
 */
export function toWebVtt(cues: MediaCue[]): string {
  const lines = ['WEBVTT', ''];

  cues.forEach((cue, index) => {
    const start = Math.max(0, cue.start);
    const end =
      cue.end !== undefined && cue.end > start ? cue.end : nextStart(cues, index) ?? start + 4;

    lines.push(`${stamp(start)} --> ${stamp(end)}`);
    lines.push(escapeCueText(cue.text));
    lines.push('');
  });

  return lines.join('\n');
}

/** Formats seconds as `hh:mm:ss.mmm`. */
export function stamp(seconds: number): string {
  const total = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const rest = Math.floor((total % 60_000) / 1000);
  const millis = total % 1000;
  const clock = [hours, minutes, rest]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

  return `${clock}.${String(millis).padStart(3, '0')}`;
}

function nextStart(cues: MediaCue[], index: number): number | undefined {
  const next = cues[index + 1];
  return next && next.start > cues[index].start ? next.start : undefined;
}

/** Escapes the characters WebVTT treats as markup. */
function escapeCueText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim();
}
