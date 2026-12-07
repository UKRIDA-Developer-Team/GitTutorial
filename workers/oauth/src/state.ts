/**
 * Stateless OAuth `state` values: `<nonce>.<issued-at>.<signature>`.
 *
 * The proxy does not keep a session store, so the state is signed with the
 * client secret (or a dedicated secret) and carries its own expiry. That keeps
 * the worker to a single deployment with no KV namespace.
 */

const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Signs a state value with HMAC-SHA256. */
export async function createState(secret: string, now = Date.now()): Promise<string> {
  const nonce = base64Url(crypto.getRandomValues(new Uint8Array(16)));
  const issued = String(now);
  const signature = await sign(`${nonce}.${issued}`, secret);

  return `${nonce}.${issued}.${signature}`;
}

/** Returns true only for a state this proxy signed and that is still fresh. */
export async function verifyState(
  state: string | null,
  secret: string,
  now = Date.now(),
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): Promise<boolean> {
  if (!state) {
    return false;
  }

  const parts = state.split('.');

  if (parts.length !== 3) {
    return false;
  }

  const [nonce, issued, signature] = parts;

  if (!nonce || !/^\d+$/.test(issued) || !signature) {
    return false;
  }

  const at = Number(issued);

  if (!Number.isSafeInteger(at) || at > now + CLOCK_SKEW_MS || now - at > maxAgeMs) {
    return false;
  }

  const expected = await sign(`${nonce}.${issued}`, secret);

  return safeEqual(expected, signature);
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
