import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const session = getSession(req);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, session: null },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      session: {
        role: session.role,
        eventId: session.eventId || null,
        volunteerId: session.volunteerId || null,
        volunteerCode: session.volunteerCode || null,
        volunteerName: session.volunteerName || null,
        exp: session.exp,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
}
