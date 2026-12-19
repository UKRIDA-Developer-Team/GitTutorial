/**
 * Minimal flag parser for the media tools. Boolean flags take no value; every
 * other flag reads the next argument. Repeated flags collect into an array.
 */
export function parseArgs(argv) {
  const values = {};
  const positional = [];

  const assign = (key, value) => {
    if (values[key] === undefined) {
      values[key] = value;
    } else if (Array.isArray(values[key])) {
      values[key].push(value);
    } else {
      values[key] = [values[key], value];
    }
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }

    const equals = arg.indexOf('=');
    if (equals !== -1) {
      assign(arg.slice(2, equals), arg.slice(equals + 1));
      continue;
    }

    const key = arg.slice(2);
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      assign(key, next);
      index += 1;
    } else {
      assign(key, true);
    }
  }

  return { values, positional };
}

/** Reads a flag that may be repeated as a list of strings. */
export function listFlag(value) {
  if (value === undefined) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.map(String);
  }
  return typeof value === 'string' ? [value] : [];
}

/** Reads an optional numeric flag with a fallback default. */
export function numberFlag(value, fallback) {
  if (value === undefined || value === true) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`expected a number, got "${value}"`);
  }
  return parsed;
}
