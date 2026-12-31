import { NextRequest } from "next/server";

interface RateLimitEntry {
  count: number;
  firstAttemptAt: number;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const attemptsMap = new Map<string, RateLimitEntry>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") || "unknown-ip";
}

export function checkRateLimit(
  key: string,
  maxAttempts: number = DEFAULT_MAX_ATTEMPTS,
  windowMs: number = DEFAULT_WINDOW_MS
): { allowed: true } | { allowed: false; retryAfterMinutes: number } {
  const now = Date.now();
  const entry = attemptsMap.get(key);
  if (!entry) return { allowed: true };

  if (now - entry.firstAttemptAt > windowMs) {
    attemptsMap.delete(key);
    return { allowed: true };
  }

  if (entry.count >= maxAttempts) {
    const retryAfterMinutes = Math.max(1, Math.ceil((windowMs - (now - entry.firstAttemptAt)) / 60000));
    return { allowed: false, retryAfterMinutes };
  }

  return { allowed: true };
}

export function recordRateLimitFailure(
  key: string,
  windowMs: number = DEFAULT_WINDOW_MS
): void {
  const now = Date.now();
  const entry = attemptsMap.get(key);
  if (entry && now - entry.firstAttemptAt <= windowMs) {
    entry.count += 1;
  } else {
    attemptsMap.set(key, { count: 1, firstAttemptAt: now });
  }
}

export function clearRateLimit(key: string): void {
  attemptsMap.delete(key);
}
