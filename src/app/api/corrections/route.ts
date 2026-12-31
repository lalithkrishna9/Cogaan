import { NextRequest, NextResponse } from "next/server";
import { scoreCorrectionSchema } from "@/lib/validation/schemas";
import { getSession, requireVolunteer } from "@/lib/auth/session";
import { DataStore } from "@/services/data-store";

export async function POST(req: NextRequest) {
  try {
    const session = getSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Volunteer session required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = scoreCorrectionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const targetEventId =
      typeof body?.event_id === "string" && body.event_id.trim()
        ? body.event_id.trim()
        : session.eventId || "";

    const auth = requireVolunteer(targetEventId, req);
    if (auth.error) return auth.error;

    const {
      original_attempt_id,
      requested_player_id,
      requested_game_id,
      requested_scoring_method,
      requested_raw_score,
      requested_points,
      reason,
    } = parsed.data;

    const correction = await DataStore.createCorrectionRequest(auth.session.eventId, {
      original_attempt_id,
      requested_player_id,
      requested_game_id,
      requested_scoring_method,
      requested_raw_score,
      requested_points,
      reason,
      requested_by: auth.session.volunteerId,
    });

    return NextResponse.json({
      success: true,
      message: "Correction request submitted successfully! Awaiting admin review.",
      data: correction,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to submit correction request" },
      { status: 400 }
    );
  }
}
