import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { UserRole } from "@/types/database";

export const SESSION_COOKIE_NAME = "cogaan_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  role: UserRole;
  eventId?: string;
  volunteerId?: string;
  volunteerCode?: string;
  volunteerName?: string;
  exp: number; // Unix timestamp in seconds
}

export interface VolunteerSession extends SessionPayload {
  role: "volunteer";
  eventId: string;
  volunteerId: string;
}

function getSessionSecret(): string {
  const secret = (process.env.SESSION_SECRET || "").trim();
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET environment variable must be configured (at least 16 characters).");
  }
  return secret;
}

function sign(data: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(payload: Omit<SessionPayload, "exp">, ttlSeconds = SESSION_TTL_SECONDS): string {
  const secret = getSessionSecret();
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const signature = sign(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== "string") return null;

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (sig.includes(".")) return null;

  const expectedSig = sign(encoded, secret);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed || (parsed.role !== "admin" && parsed.role !== "volunteer")) {
      return null;
    }
    if (typeof parsed.exp !== "number" || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSession(req?: NextRequest): SessionPayload | null {
  const rawToken = req
    ? req.cookies.get(SESSION_COOKIE_NAME)?.value
    : cookies().get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(rawToken);
}

export function setSessionCookie(
  response: NextResponse,
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = SESSION_TTL_SECONDS
): void {
  const token = createSessionToken(payload, ttlSeconds);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ttlSeconds,
    path: "/",
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
}

export function requireAdmin(
  req?: NextRequest
): { session: SessionPayload; error?: never } | { session?: never; error: NextResponse } {
  const session = getSession(req);
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Unauthorized: Admin session required." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Admin privileges required." },
        { status: 403 }
      ),
    };
  }
  return { session };
}

export function requireVolunteer(
  eventId: string,
  req?: NextRequest
): { session: VolunteerSession; error?: never } | { session?: never; error: NextResponse } {
  const session = getSession(req);
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Unauthorized: Volunteer session required." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "volunteer" || !session.volunteerId || !session.eventId) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Volunteer session required for this event." },
        { status: 403 }
      ),
    };
  }
  if (session.eventId !== eventId) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Volunteer session is not valid for this event." },
        { status: 403 }
      ),
    };
  }
  return { session: session as VolunteerSession };
}
