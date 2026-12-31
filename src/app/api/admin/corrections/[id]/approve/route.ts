import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import { DataStore } from "@/services/data-store";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json().catch(() => ({}));
    const resolved = await resolveEventIdFromRequest(req, body);
    if (resolved.error) return resolved.error;

    const decisionReason =
      typeof body?.reason === "string" && body.reason.trim()
        ? body.reason.trim()
        : "Approved by tournament administrator";

    const updated = await DataStore.reviewCorrectionRequest(resolved.eventId, {
      request_id: params.id,
      admin_name: "admin",
      decision: "approved",
      decision_reason: decisionReason,
    });

    return NextResponse.json({
      success: true,
      message: "Score correction approved and applied successfully!",
      data: updated,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to approve correction" }, { status: 400 });
  }
}
