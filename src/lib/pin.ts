/**
 * Local screen-lock PIN hashing using Web Crypto SHA-256 with a fixed app salt.
 * Protects open patient boards on shared/ward phones (never stores raw PIN text).
 */
const PIN_SALT = 'oncshifts-local-pin-v1:';

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export async function hashPin(pin: string): Promise<string> {
  const input = new TextEncoder().encode(`${PIN_SALT}${pin.trim()}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', input);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash only for non-secure test contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input[i];
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export async function verifyPin(pin: string, expectedHash: string | null | undefined): Promise<boolean> {
  if (!expectedHash) return true;
  const computed = await hashPin(pin);
  return computed === expectedHash;
}
