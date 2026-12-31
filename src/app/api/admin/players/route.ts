import { NextRequest, NextResponse } from "next/server";
import { playerSchema } from "@/lib/validation/schemas";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import { DataStore } from "@/services/data-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;
  try {
    const resolved = await resolveEventIdFromRequest(req);
    if (resolved.error) return resolved.error;

    const players = await DataStore.getPlayers(resolved.eventId);
    const response = NextResponse.json({ success: true, data: players });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch players" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const resolved = await resolveEventIdFromRequest(req, body);
    if (resolved.error) return resolved.error;

    const parsed = playerSchema.safeParse(body);

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstError, details: parsed.error.format() },
        { status: 400 }
      );
    }

    const newPlayer = await DataStore.createPlayer(resolved.eventId, parsed.data);
    return NextResponse.json({ success: true, data: newPlayer }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to register player" }, { status: 400 });
  }
}
