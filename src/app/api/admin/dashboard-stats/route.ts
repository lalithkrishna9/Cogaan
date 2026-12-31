import { NextRequest, NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import { DataStore } from "@/services/data-store";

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

    const [players, games, attempts, pendingCorrections, activity] = await Promise.all([
      DataStore.getPlayers(resolved.eventId),
      DataStore.getGames(resolved.eventId),
      DataStore.getAllScoreAttempts(resolved.eventId),
      DataStore.getCorrectionRequests(resolved.eventId, "pending"),
      DataStore.getVolunteerActivity(resolved.eventId),
    ]);

    const response = NextResponse.json({
      success: true,
      stats: {
        totalPlayers: players.length,
        activePlayers: players.filter((p) => p.is_active).length,
        totalGames: games.length,
        activeGames: games.filter((g) => g.is_active && g.scoring_status === "open").length,
        totalAttempts: attempts.length,
        pendingCorrections: pendingCorrections.length,
        recentActivityCount: activity.length,
      },
      recentActivity: activity.slice(0, 5),
    });

    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load dashboard stats" }, { status: 500 });
  }
}
