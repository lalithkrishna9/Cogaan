import { NextRequest, NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import { DataStore } from "@/services/data-store";
import { generatePlayerWisePointsReport } from "@/services/export-service";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: NextRequest) {
  noStore();
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;
  try {
    const resolved = await resolveEventIdFromRequest(req);
    if (resolved.error) return resolved.error;

    const [event, players, games, attempts] = await Promise.all([
      DataStore.getEventById(resolved.eventId),
      DataStore.getPlayers(resolved.eventId),
      DataStore.getGames(resolved.eventId),
      DataStore.getAllScoreAttempts(resolved.eventId),
    ]);
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });

    const acceptedAttempts = attempts.filter((a) => a.status === "accepted");
    const buffer = await generatePlayerWisePointsReport(players, games, acceptedAttempts);

    const today = new Date().toISOString().split("T")[0];
    const filename = `${event.slug}_player_points_${today}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to generate report" }, { status: 500 });
  }
}
