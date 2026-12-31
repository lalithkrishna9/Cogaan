import crypto from "crypto";

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };

/**
 * Hashes a 4-digit or 6-digit PIN using salted scrypt.
 * Format: scrypt$<16-byte-salt-hex>$<64-byte-derived-key-hex>
 */
export function hashPin(pin: string): string {
  const cleanPin = (pin || "").trim();
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(cleanPin, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a PIN against a stored salted scrypt hash using timingSafeEqual.
 * Rejects plain-text values and malformed hashes.
 */
export function verifyPinHash(pin: string, storedHash: string | null | undefined): boolean {
  const cleanPin = (pin || "").trim();
  const cleanHash = (storedHash || "").trim().replace(/^["']|["']$/g, "");
  if (!cleanPin || !cleanHash) return false;

  const parts = cleanHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, saltHex, hashHex] = parts;
  if (
    !saltHex ||
    !hashHex ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(hashHex) ||
    hashHex.length % 2 !== 0
  ) {
    return false;
  }

  try {
    const expected = Buffer.from(hashHex, "hex");
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(cleanPin, saltHex, expected.length, SCRYPT_OPTIONS);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Verifies the site-wide 6-digit Admin PIN against process.env.ADMIN_PIN_HASH.
 */
export function verifyAdminPin(enteredPin: string): boolean {
  const configuredHash = (process.env.ADMIN_PIN_HASH || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!configuredHash) {
    throw new Error("ADMIN_PIN_HASH environment variable is not configured on the server.");
  }
  if (!configuredHash.startsWith("scrypt$")) {
    throw new Error("ADMIN_PIN_HASH must contain a salted scrypt hash.");
  }

  const cleanPin = (enteredPin || "").trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    return false;
  }

  return verifyPinHash(cleanPin, configuredHash);
}

/**
 * Verifies a 4-digit Volunteer PIN against an event's stored volunteer_pin_hash.
 * Returns false if the event has no PIN configured (volunteer login disabled).
 */
export function verifyVolunteerPin(
  enteredPin: string,
  eventVolunteerPinHash: string | null | undefined
): boolean {
  if (!eventVolunteerPinHash) {
    return false;
  }

  const cleanPin = (enteredPin || "").trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return false;
  }

  return verifyPinHash(cleanPin, eventVolunteerPinHash);
}
