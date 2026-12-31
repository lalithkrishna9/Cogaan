import { NextRequest, NextResponse } from "next/server";
import { getSession, requireVolunteer } from "@/lib/auth/session";
import { DataStore } from "@/services/data-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: NextRequest) {
  try {
    const session = getSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Volunteer session required." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedEventId = searchParams.get("eventId")?.trim() || session.eventId || "";

    const auth = requireVolunteer(requestedEventId, req);
    if (auth.error) return auth.error;

    // Strictly scoped to the authenticated volunteer and event from the signed session
    const attempts = await DataStore.getRecentAttempts(
      auth.session.eventId,
      auth.session.volunteerId,
      50
    );

    const response = NextResponse.json({ success: true, data: attempts });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch scores" }, { status: 500 });
  }
}
