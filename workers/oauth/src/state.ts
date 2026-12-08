/**
 * Stateless OAuth `state` values:
 * `<nonce>.<issued-at>.<encoded-return>.<signature>`.
 *
 * The proxy does not keep a session store, so the state is signed with the
 * client secret (or a dedicated secret) and carries its own expiry. The return
 * address travels inside the signed state so `/callback` can send the browser
 * back to the content manager without trusting a query parameter. That keeps
 * the worker to a single deployment with no KV namespace.
 */

const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const VALUES = new Map([...ALPHABET].map((character, index) => [character, index]));

export interface CreateStateOptions {
  /** Address the browser should return to after GitHub sign-in. */
  returnTo?: string;
  /** Issue time, used by tests. Defaults to now. */
  now?: number;
}

export interface StateVerification {
  valid: boolean;
  /** Present when the state is valid and was created with a return address. */
  returnTo?: string;
}

/** Signs a state value with HMAC-SHA256. */
export async function createState(
  secret: string,
  options: CreateStateOptions = {},
): Promise<string> {
  const nonce = base64Url(crypto.getRandomValues(new Uint8Array(16)));
  const issued = String(options.now ?? Date.now());
  const encodedReturn = options.returnTo
    ? base64Url(new TextEncoder().encode(options.returnTo))
    : '';
  const signature = await sign(`${nonce}.${issued}.${encodedReturn}`, secret);

  return `${nonce}.${issued}.${encodedReturn}.${signature}`;
}

/**
 * Returns the signed return address only for a state this proxy issued and
 * that is still fresh. Tampered, expired, and malformed states are invalid.
 */
export async function verifyState(
  state: string | null,
  secret: string,
  now = Date.now(),
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): Promise<StateVerification> {
  if (!state) {
    return { valid: false };
  }

  const parts = state.split('.');

  if (parts.length !== 4) {
    return { valid: false };
  }

  const [nonce, issued, encodedReturn, signature] = parts;

  if (!nonce || !/^\d+$/.test(issued) || !signature) {
    return { valid: false };
  }

  const at = Number(issued);

  if (!Number.isSafeInteger(at) || at > now + CLOCK_SKEW_MS || now - at > maxAgeMs) {
    return { valid: false };
  }

  const expected = await sign(`${nonce}.${issued}.${encodedReturn}`, secret);

  if (!safeEqual(expected, signature)) {
    return { valid: false };
  }

  if (!encodedReturn) {
    return { valid: true };
  }

  try {
    return { valid: true, returnTo: new TextDecoder().decode(fromBase64Url(encodedReturn)) };
  } catch {
    return { valid: false };
  }
}

async function sign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));

  return base64Url(new Uint8Array(signature));
}

function base64Url(bytes: Uint8Array): string {
  let out = '';

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];

    out += ALPHABET[first >> 2];
    out += ALPHABET[((first & 3) << 4) | ((second ?? 0) >> 4)];

    if (second === undefined) {
      break;
    }

    out += ALPHABET[((second & 15) << 2) | ((third ?? 0) >> 6)];

    if (third === undefined) {
      break;
    }

    out += ALPHABET[third & 63];
  }

  return out;
}

function fromBase64Url(value: string): Uint8Array {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const character of value) {
    const digit = VALUES.get(character);

    if (digit === undefined) {
      throw new Error('Invalid base64url value.');
    }

    buffer = (buffer << 6) | digit;
    bits += 6;

    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }

  return new Uint8Array(bytes);
}

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;

  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return difference === 0;
}
