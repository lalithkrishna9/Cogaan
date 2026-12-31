import { NextRequest, NextResponse } from "next/server";
import { gameSchema } from "@/lib/validation/schemas";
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

    const games = await DataStore.getGames(resolved.eventId);
    const response = NextResponse.json({ success: true, data: games });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch games" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const resolved = await resolveEventIdFromRequest(req, body);
    if (resolved.error) return resolved.error;

    const parsed = gameSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const newGame = await DataStore.createGame(resolved.eventId, {
      ...parsed.data,
      description: parsed.data.description ?? null,
    });
    return NextResponse.json({ success: true, data: newGame }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create game" }, { status: 400 });
  }
}
