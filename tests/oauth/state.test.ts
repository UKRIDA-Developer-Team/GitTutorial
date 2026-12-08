import { describe, expect, it } from 'vitest';
import { createState, verifyState } from '../../workers/oauth/src/state';

const SECRET = 'test-secret';
const RETURN_TO = 'https://cms.example.com/admin/';

describe('OAuth state', () => {
  it('accepts a state it just signed', async () => {
    const state = await createState(SECRET);

    expect(state.split('.')).toHaveLength(4);
    await expect(verifyState(state, SECRET)).resolves.toEqual({ valid: true });
  });

  it('carries the return address inside the signed state', async () => {
    const state = await createState(SECRET, { returnTo: RETURN_TO });

    await expect(verifyState(state, SECRET)).resolves.toEqual({
      valid: true,
      returnTo: RETURN_TO,
    });
  });

  it('rejects a tampered return address', async () => {
    const state = await createState(SECRET, { returnTo: RETURN_TO });
    const [nonce, issued, , signature] = state.split('.');
    const otherReturn = Buffer.from('https://evil.example.com/admin/').toString('base64url');

    await expect(
      verifyState(`${nonce}.${issued}.${otherReturn}.${signature}`, SECRET),
    ).resolves.toEqual({ valid: false });
  });

  it('rejects a state signed with another secret', async () => {
    const state = await createState('other-secret');

    await expect(verifyState(state, SECRET)).resolves.toEqual({ valid: false });
  });

  it('rejects a tampered timestamp', async () => {
    const state = await createState(SECRET);
    const [nonce, , encodedReturn, signature] = state.split('.');

    await expect(
      verifyState(`${nonce}.${Date.now() + 1}.${encodedReturn}.${signature}`, SECRET),
    ).resolves.toEqual({ valid: false });
  });

  it('rejects a state older than ten minutes', async () => {
    const issued = Date.now() - 11 * 60 * 1000;
    const state = await createState(SECRET, { now: issued });

    await expect(verifyState(state, SECRET)).resolves.toEqual({ valid: false });
  });

  it('accepts a state within its lifetime', async () => {
    const issued = Date.now() - 5 * 60 * 1000;
    const state = await createState(SECRET, { now: issued });

    await expect(verifyState(state, SECRET)).resolves.toEqual({ valid: true });
  });

  it('rejects missing or malformed states', async () => {
    await expect(verifyState(null, SECRET)).resolves.toEqual({ valid: false });
    await expect(verifyState('', SECRET)).resolves.toEqual({ valid: false });
    await expect(verifyState('one.two', SECRET)).resolves.toEqual({ valid: false });
    await expect(verifyState('one.two.three', SECRET)).resolves.toEqual({ valid: false });
    await expect(verifyState('one.two.three.four', SECRET)).resolves.toEqual({ valid: false });
    await expect(verifyState('nonce.abc..signature', SECRET)).resolves.toEqual({ valid: false });
    // A far-future timestamp is rejected instead of extending the lifetime.
    await expect(
      verifyState('nonce.99999999999999..signature', SECRET),
    ).resolves.toEqual({ valid: false });
  });

  it('produces a different state on every call', async () => {
    const first = await createState(SECRET);
    const second = await createState(SECRET);

    expect(first).not.toBe(second);
  });
});
