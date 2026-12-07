import { describe, expect, it } from 'vitest';
import { createState, verifyState } from '../../workers/oauth/src/state';

const SECRET = 'test-secret';

describe('OAuth state', () => {
  it('accepts a state it just signed', async () => {
    const state = await createState(SECRET);

    expect(state.split('.')).toHaveLength(3);
    await expect(verifyState(state, SECRET)).resolves.toBe(true);
  });

  it('rejects a state signed with another secret', async () => {
    const state = await createState('other-secret');

    await expect(verifyState(state, SECRET)).resolves.toBe(false);
  });

  it('rejects a tampered timestamp', async () => {
    const state = await createState(SECRET);
    const [nonce, , signature] = state.split('.');

    await expect(verifyState(`${nonce}.${Date.now() + 1}.${signature}`, SECRET)).resolves.toBe(
      false,
    );
  });

  it('rejects a state older than ten minutes', async () => {
    const issued = Date.now() - 11 * 60 * 1000;
    const state = await createState(SECRET, issued);

    await expect(verifyState(state, SECRET)).resolves.toBe(false);
  });

  it('accepts a state within its lifetime', async () => {
    const issued = Date.now() - 5 * 60 * 1000;
    const state = await createState(SECRET, issued);

    await expect(verifyState(state, SECRET)).resolves.toBe(true);
  });

  it('rejects missing or malformed states', async () => {
    await expect(verifyState(null, SECRET)).resolves.toBe(false);
    await expect(verifyState('', SECRET)).resolves.toBe(false);
    await expect(verifyState('one.two', SECRET)).resolves.toBe(false);
    await expect(verifyState('one.two.three', SECRET)).resolves.toBe(false);
    await expect(verifyState('nonce.abc.signature', SECRET)).resolves.toBe(false);
    // A far-future timestamp is rejected instead of extending the lifetime.
    await expect(verifyState('nonce.99999999999999.signature', SECRET)).resolves.toBe(false);
  });

  it('produces a different state on every call', async () => {
    const first = await createState(SECRET);
    const second = await createState(SECRET);

    expect(first).not.toBe(second);
  });
});
