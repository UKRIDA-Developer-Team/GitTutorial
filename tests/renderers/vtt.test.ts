import { describe, expect, it } from 'vitest';
import { stamp, toWebVtt } from '../../shared/renderers/vtt';

describe('stamp', () => {
  it('formats seconds as hours, minutes, seconds, and milliseconds', () => {
    expect(stamp(0)).toBe('00:00:00.000');
    expect(stamp(65.5)).toBe('00:01:05.500');
    expect(stamp(3661.001)).toBe('01:01:01.001');
  });

  it('clamps negative values', () => {
    expect(stamp(-2)).toBe('00:00:00.000');
  });
});

describe('toWebVtt', () => {
  it('writes an empty track for no cues', () => {
    expect(toWebVtt([])).toBe('WEBVTT\n');
  });

  it('writes one block per cue', () => {
    const vtt = toWebVtt([
      { start: 0.5, end: 3.94, text: 'First line.' },
      { start: 4.24, end: 12.8, text: 'Second line.' },
    ]);

    expect(vtt).toBe(
      [
        'WEBVTT',
        '',
        '00:00:00.500 --> 00:00:03.940',
        'First line.',
        '',
        '00:00:04.240 --> 00:00:12.800',
        'Second line.',
        '',
      ].join('\n'),
    );
  });

  it('falls back to the next cue start when an end is missing', () => {
    const vtt = toWebVtt([
      { start: 1, text: 'No end.' },
      { start: 6, text: 'Next.' },
    ]);

    expect(vtt).toContain('00:00:01.000 --> 00:00:06.000');
    expect(vtt).toContain('00:00:06.000 --> 00:00:10.000');
  });

  it('escapes characters that WebVTT treats as markup', () => {
    const vtt = toWebVtt([{ start: 0, end: 1, text: 'a < b & c > d' }]);

    expect(vtt).toContain('a &lt; b &amp; c &gt; d');
  });

  it('keeps timing identical when the transcript is shifted', () => {
    const shared = toWebVtt([{ start: 0.5, end: 3.94, text: 'Same text.' }]);
    const drift = toWebVtt([{ start: 3.5, end: 6.94, text: 'Same text.' }]);

    expect(shared).not.toEqual(drift);
    expect(drift).toContain('00:00:03.500 --> 00:00:06.940');
  });
});
