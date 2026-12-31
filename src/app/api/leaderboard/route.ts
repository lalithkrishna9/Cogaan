import { NextRequest, NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { DataStore } from "@/services/data-store";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: NextRequest) {
  noStore();
  try {
    const resolved = await resolveEventIdFromRequest(req);
    if (resolved.error) return resolved.error;

    const event = await DataStore.getEventById(resolved.eventId);
    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    if (!event.results_published) {
      const hiddenRes = NextResponse.json({
        success: true,
        event,
        published: false,
        leaderboard: [],
        games: [],
      });
      hiddenRes.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      return hiddenRes;
    }

    const [leaderboard, games] = await Promise.all([
      DataStore.getLeaderboard(event.id),
      DataStore.getGames(event.id),
    ]);

    // Sanitize fields - NEVER expose email or mobile phone to public
    const publicData = leaderboard.map((item) => ({
      rank: item.rank,
      player_id: item.player_id,
      full_name: item.full_name,
      university_roll_number: item.university_roll_number,
      total_points: item.total_points,
      games_played: item.games_played,
      game_scores: item.game_scores,
    }));

    const response = NextResponse.json({
      success: true,
      event,
      published: true,
      leaderboard: publicData,
      games: games.filter((g) => g.is_active),
    });

    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load leaderboard" }, { status: 500 });
  }
}
