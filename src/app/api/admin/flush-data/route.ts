import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  recordRateLimitFailure,
} from "@/lib/auth/rate-limit";
import { DataStore } from "@/services/data-store";

export async function POST(req: NextRequest) {
  try {
    // 1. Verify signed Admin session cookie
    const auth = requireAdmin(req);
    if (auth.error) return auth.error;

    const clientIp = getClientIp(req);
    const rateKey = `flush:${clientIp}`;

    // 2. Rate Limiting Check
    const limit = checkRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed password attempts. Rate limit exceeded. Please wait ${limit.retryAfterMinutes} minute(s) before trying again.`,
        },
        { status: 429 }
      );
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload format." },
        { status: 400 }
      );
    }

    const {
      confirmation_text,
      password,
      flushScores = true,
      flushPlayers = true,
      flushGames = false,
      flushAuditLogs = true,
    } = body;

    // 3. Exact confirmation text validation (must be strictly 'flush')
    if (confirmation_text !== "flush") {
      return NextResponse.json(
        { error: "Invalid confirmation text. You must enter exactly 'flush' in all lowercase." },
        { status: 400 }
      );
    }

    // 4. Server-side password validation
    const configuredPassword = process.env.FLUSH_PASSWORD;
    if (!configuredPassword) {
      console.error("FLUSH_PASSWORD environment variable is not configured on server.");
      return NextResponse.json(
        { error: "FLUSH_PASSWORD environment variable is not configured in the server environment." },
        { status: 500 }
      );
    }

    if (!password || typeof password !== "string" || password !== configuredPassword) {
      recordRateLimitFailure(rateKey);
      return NextResponse.json(
        { error: "Invalid flush password. Authentication failed." },
        { status: 403 }
      );
    }

    clearRateLimit(rateKey);

    // 5. Execute Flush scoped strictly to one event
    const resolved = await resolveEventIdFromRequest(req, body);
    if (resolved.error) return resolved.error;

    const result = await DataStore.flushData(resolved.eventId, {
      flushScores,
      flushPlayers,
      flushGames,
      flushAuditLogs,
    });

    return NextResponse.json({
      success: true,
      message: "Database entries flushed successfully. Table schemas and configuration remain intact.",
      flushed: result.flushed,
    });
  } catch (err: any) {
    console.error("Flush data API error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to flush database entries" },
      { status: 500 }
    );
  }
}
