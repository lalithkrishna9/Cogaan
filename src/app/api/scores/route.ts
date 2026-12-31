import { NextRequest, NextResponse } from "next/server";
import { scoreSubmissionSchema } from "@/lib/validation/schemas";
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
    const parsed = scoreSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstIssue, details: parsed.error.format() },
        { status: 400 }
      );
    }

    const targetEventId =
      typeof body?.event_id === "string" && body.event_id.trim()
        ? body.event_id.trim()
        : session.eventId || "";

    const auth = requireVolunteer(targetEventId, req);
    if (auth.error) return auth.error;

    const { player_id, game_id, scoring_method, raw_score, awarded_points, idempotency_key } = parsed.data;

    const attempt = await DataStore.submitScore(auth.session.eventId, {
      player_id,
      game_id,
      volunteer_id: auth.session.volunteerId,
      scoring_method,
      raw_score,
      awarded_points,
      idempotency_key,
    });

    return NextResponse.json({
      success: true,
      message: "Score successfully accepted and recorded!",
      attempt,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to submit score" },
      { status: 400 }
    );
  }
}
