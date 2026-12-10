export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

// Lightweight deterministic hash for client-side credential verification in localStorage
export function hashPassword(password: string): string {
  const input = `lf_salt_2026:${password}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    'h_' +
    (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
  );
}

export function verifyPassword(rawPassword: string, storedHash: string): boolean {
  if (!rawPassword || !storedHash) return false;
  return hashPassword(rawPassword) === storedHash;
}

const PBKDF2_ITERATIONS = 100000;
const PBKDF2_PREFIX = 'pbkdf2_sha256';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBuffer = new Uint8Array(salt).buffer;
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function hashPasswordSecure(password: string): Promise<string> {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto?.subtle &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const salt = new Uint8Array(16);
    globalThis.crypto.getRandomValues(salt);
    const derivedHex = await derivePbkdf2Hex(password, salt, PBKDF2_ITERATIONS);
    return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${derivedHex}`;
  }
  return hashPassword(password);
}

export async function verifyPasswordAsync(
  rawPassword: string,
  storedHash: string
): Promise<boolean> {
  if (!rawPassword || !storedHash) return false;
  if (storedHash.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]) || PBKDF2_ITERATIONS;
    const saltHex = parts[2];
    const expectedHex = parts[3];
    if (!saltHex || !expectedHex || !globalThis.crypto?.subtle) return false;
    const derivedHex = await derivePbkdf2Hex(
      rawPassword,
      hexToBytes(saltHex),
      iterations
    );
    return constantTimeEqual(derivedHex, expectedHex);
  }
  return verifyPassword(rawPassword, storedHash);
}
