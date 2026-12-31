import { NextRequest, NextResponse } from "next/server";
import { requireVolunteer } from "@/lib/auth/session";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured on the server." },
      { status: 500 }
    );
  }

  const supa = createAdminClient();
  const slug = (params.slug || "").trim().toLowerCase();

  const { data: event, error: eventErr } = await supa
    .from("events")
    .select("id, name, slug, scoring_open")
    .eq("slug", slug)
    .maybeSingle();

  if (eventErr) {
    return NextResponse.json({ error: eventErr.message }, { status: 500 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const auth = requireVolunteer(event.id, req);
  if (auth.error) return auth.error;

  const [participantsRes, gamesRes] = await Promise.all([
    supa
      .from("event_players")
      .select("player:players(id, full_name, university_roll_number)")
      .eq("event_id", event.id)
      .eq("is_active", true),
    supa
      .from("games")
      .select("id, event_id, name, description, is_active, scoring_status, created_at, updated_at")
      .eq("event_id", event.id)
      .eq("is_active", true)
      .order("name"),
  ]);

  if (participantsRes.error) {
    return NextResponse.json({ error: participantsRes.error.message }, { status: 500 });
  }
  if (gamesRes.error) {
    return NextResponse.json({ error: gamesRes.error.message }, { status: 500 });
  }

  const players = (participantsRes.data || [])
    .map((row: any) => (Array.isArray(row.player) ? row.player[0] : row.player))
    .filter(Boolean)
    .map((p: { id: string; full_name: string; university_roll_number: string }) => ({
      id: p.id,
      full_name: p.full_name,
      university_roll_number: p.university_roll_number,
    }));

  const games = gamesRes.data || [];
  const gameIds = games.map((g) => g.id);

  let rules: Array<{
    id: string;
    game_id: string;
    rule_version: number;
    minimum_score: number;
    maximum_score: number;
    points_awarded: number;
    is_active: boolean;
    created_at: string;
  }> = [];

  if (gameIds.length > 0) {
    const { data: rulesData, error: rulesErr } = await supa
      .from("scoring_rules")
      .select("id, game_id, rule_version, minimum_score, maximum_score, points_awarded, is_active, created_at")
      .eq("is_active", true)
      .in("game_id", gameIds);

    if (rulesErr) {
      return NextResponse.json({ error: rulesErr.message }, { status: 500 });
    }
    rules = rulesData || [];
  }

  const response = NextResponse.json({
    success: true,
    event,
    volunteer: {
      id: auth.session.volunteerId,
      code: auth.session.volunteerCode,
      name: auth.session.volunteerName,
    },
    players,
    games,
    rules,
  });
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  return response;
}
