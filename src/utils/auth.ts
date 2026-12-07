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
