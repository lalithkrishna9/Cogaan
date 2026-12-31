import { NextRequest, NextResponse } from "next/server";
import { DataStore } from "@/services/data-store";

/**
 * Resolves eventId from query params (`eventId` / `eventSlug` / `slug`) or optional body.
 * Returns a 400/404 NextResponse error if missing or not found.
 */
export async function resolveEventIdFromRequest(
  req: NextRequest,
  body?: Record<string, unknown> | null
): Promise<{ eventId: string; error?: never } | { eventId?: never; error: NextResponse }> {
  const { searchParams } = new URL(req.url);

  const rawEventId =
    (typeof body?.event_id === "string" && body.event_id.trim()) ||
    (typeof body?.eventId === "string" && body.eventId.trim()) ||
    searchParams.get("eventId")?.trim() ||
    searchParams.get("event_id")?.trim() ||
    "";

  if (rawEventId) {
    return { eventId: rawEventId };
  }

  const rawSlug =
    (typeof body?.eventSlug === "string" && body.eventSlug.trim()) ||
    (typeof body?.slug === "string" && body.slug.trim()) ||
    searchParams.get("eventSlug")?.trim() ||
    searchParams.get("slug")?.trim() ||
    "";

  if (rawSlug) {
    const event = await DataStore.getEventBySlug(rawSlug);
    if (!event) {
      return {
        error: NextResponse.json({ error: "Event not found." }, { status: 404 }),
      };
    }
    return { eventId: event.id };
  }

  return {
    error: NextResponse.json(
      { error: "Missing required eventId or eventSlug parameter." },
      { status: 400 }
    ),
  };
}
