import {
  AdminEventSummary,
  AuditLog,
  Event,
  EventParticipant,
  Game,
  LeaderboardEntry,
  Player,
  PublicEvent,
  ScoreAttempt,
  ScoreCorrectionRequest,
  ScoringRule,
  Volunteer,
  VolunteerActivityItem,
} from "../types/database";
import { createAdminClient } from "../lib/supabase/server";
import { getPosterPublicUrl } from "../lib/events/posters";
import { generateUniqueSlug } from "../lib/events/slug";
import { hashPin } from "../lib/auth/pin";
import { evaluateAutomaticScore } from "./scoring-service";
import { normalizeRollNumber } from "../lib/utils";

const PUBLIC_EVENT_COLUMNS =
  "id, name, slug, description, poster_path, venue, event_date, scoring_open, results_published, created_at, updated_at";

function assertEventId(eventId: string): string {
  const clean = (eventId || "").trim();
  if (!clean) {
    throw new Error("eventId is required for event data operations.");
  }
  return clean;
}

function emptyToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | undefined {
  if (!val) return undefined;
  return Array.isArray(val) ? val[0] : val;
}

function makeUnknownVolunteer(eventId: string, volunteerId: string, createdAt: string): Volunteer {
  return {
    id: volunteerId,
    event_id: eventId,
    volunteer_code: "N/A",
    display_name: "Unknown Volunteer",
    is_active: true,
    created_at: createdAt,
  };
}

async function loadEventEntityMaps(eventId: string): Promise<{
  players: Map<string, Player>;
  games: Map<string, Game>;
  volunteers: Map<string, Volunteer>;
}> {
  const supa = createAdminClient();
  const [epRes, gamesRes, volsRes] = await Promise.all([
    supa
      .from("event_players")
      .select("player:players(*)")
      .eq("event_id", eventId),
    supa.from("games").select("*").eq("event_id", eventId),
    supa.from("volunteers").select("*").eq("event_id", eventId),
  ]);

  if (epRes.error) throw new Error(`Failed to load event players: ${epRes.error.message}`);
  if (gamesRes.error) throw new Error(`Failed to load event games: ${gamesRes.error.message}`);
  if (volsRes.error) throw new Error(`Failed to load event volunteers: ${volsRes.error.message}`);

  const players = new Map<string, Player>();
  for (const row of epRes.data || []) {
    const p = unwrapSingle<Player>((row as any).player);
    if (p) players.set(p.id, p);
  }

  const games = new Map<string, Game>();
  for (const g of (gamesRes.data || []) as Game[]) {
    games.set(g.id, g);
  }

  const volunteers = new Map<string, Volunteer>();
  for (const v of (volsRes.data || []) as Volunteer[]) {
    volunteers.set(v.id, v);
  }

  return { players, games, volunteers };
}

function toPublicEvent(row: Omit<Event, "volunteer_pin_hash">): PublicEvent {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    poster_path: row.poster_path,
    poster_url: getPosterPublicUrl(row.poster_path),
    venue: row.venue,
    event_date: row.event_date,
    scoring_open: row.scoring_open,
    results_published: row.results_published,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function toAdminEventSummary(row: Event): AdminEventSummary {
  return {
    ...toPublicEvent(row),
    has_volunteer_pin: Boolean(row.volunteer_pin_hash),
  };
}

export const DataStore = {
  // -------------------------------------------------------------
  // EVENTS
  // -------------------------------------------------------------
  async getEvents(): Promise<PublicEvent[]> {
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select(PUBLIC_EVENT_COLUMNS)
      .order("event_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to load events: ${error.message}`);
    return (data || []).map((row) => toPublicEvent(row as Omit<Event, "volunteer_pin_hash">));
  },

  async getAdminEvents(): Promise<AdminEventSummary[]> {
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select(`${PUBLIC_EVENT_COLUMNS}, volunteer_pin_hash`)
      .order("event_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to load events: ${error.message}`);
    return (data || []).map((row) => toAdminEventSummary(row as Event));
  },

  async getAdminEventById(eventId: string): Promise<AdminEventSummary | null> {
    const cleanId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select(`${PUBLIC_EVENT_COLUMNS}, volunteer_pin_hash`)
      .eq("id", cleanId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load event: ${error.message}`);
    return data ? toAdminEventSummary(data as Event) : null;
  },

  async getEventPosterPath(eventId: string): Promise<string | null> {
    const cleanId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select("poster_path")
      .eq("id", cleanId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load event poster: ${error.message}`);
    return (data?.poster_path as string | null) || null;
  },

  async getEventById(eventId: string): Promise<PublicEvent | null> {
    const cleanId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select(PUBLIC_EVENT_COLUMNS)
      .eq("id", cleanId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load event: ${error.message}`);
    return data ? toPublicEvent(data as Omit<Event, "volunteer_pin_hash">) : null;
  },

  async getEventBySlug(slug: string): Promise<PublicEvent | null> {
    const cleanSlug = (slug || "").trim().toLowerCase();
    if (!cleanSlug) return null;
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select(PUBLIC_EVENT_COLUMNS)
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (error) throw new Error(`Failed to load event: ${error.message}`);
    return data ? toPublicEvent(data as Omit<Event, "volunteer_pin_hash">) : null;
  },

  async createEvent(input: {
    name: string;
    slug?: string;
    description?: string | null;
    poster_path?: string | null;
    venue?: string | null;
    event_date?: string | null;
    volunteer_pin?: string | null;
    scoring_open?: boolean;
    results_published?: boolean;
  }): Promise<AdminEventSummary> {
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error("Event name is required.");
    }

    const slug = input.slug || (await generateUniqueSlug(cleanName));
    const cleanPin = emptyToNull(input.volunteer_pin);
    if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
      throw new Error("Volunteer PIN must be exactly 4 digits.");
    }

    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .insert({
        name: cleanName,
        slug,
        description: emptyToNull(input.description),
        poster_path: emptyToNull(input.poster_path),
        venue: emptyToNull(input.venue),
        event_date: emptyToNull(input.event_date),
        volunteer_pin_hash: cleanPin ? hashPin(cleanPin) : null,
        scoring_open: input.scoring_open ?? true,
        results_published: input.results_published ?? true,
      })
      .select(`${PUBLIC_EVENT_COLUMNS}, volunteer_pin_hash`)
      .single();

    if (error || !data) {
      throw new Error(`Failed to create event: ${error?.message || "Unknown error"}`);
    }

    await this.logAudit({
      event_id: data.id,
      actor_role: "admin",
      action_type: "event_created",
      entity_type: "events",
      entity_id: data.id,
      player_id: null,
      game_id: null,
      volunteer_id: null,
      old_values: null,
      new_values: toAdminEventSummary(data as Event) as unknown as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return toAdminEventSummary(data as Event);
  },

  async updateEvent(
    eventId: string,
    input: {
      name?: string;
      description?: string | null;
      poster_path?: string;
      venue?: string | null;
      event_date?: string | null;
      volunteer_pin?: string | null;
      scoring_open?: boolean;
      results_published?: boolean;
    }
  ): Promise<AdminEventSummary> {
    const cleanId = assertEventId(eventId);
    const existing = await this.getAdminEventById(cleanId);
    if (!existing) {
      throw new Error("Event not found.");
    }

    // Slug NEVER changes on edit
    const updates: Record<string, unknown> = {};

    if (input.name !== undefined) {
      const cleanName = input.name.trim();
      if (!cleanName) throw new Error("Event name cannot be empty.");
      updates.name = cleanName;
    }
    if (input.description !== undefined) updates.description = emptyToNull(input.description);
    if (input.venue !== undefined) updates.venue = emptyToNull(input.venue);
    if (input.event_date !== undefined) updates.event_date = emptyToNull(input.event_date);
    if (input.poster_path !== undefined) updates.poster_path = emptyToNull(input.poster_path);
    if (typeof input.scoring_open === "boolean") updates.scoring_open = input.scoring_open;
    if (typeof input.results_published === "boolean") updates.results_published = input.results_published;

    // Empty PIN keeps existing value
    const cleanPin = emptyToNull(input.volunteer_pin);
    if (cleanPin) {
      if (!/^\d{4}$/.test(cleanPin)) {
        throw new Error("Volunteer PIN must be exactly 4 digits.");
      }
      updates.volunteer_pin_hash = hashPin(cleanPin);
    }

    if (Object.keys(updates).length === 0) {
      return existing;
    }

    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .update(updates)
      .eq("id", cleanId)
      .select(`${PUBLIC_EVENT_COLUMNS}, volunteer_pin_hash`)
      .single();

    if (error || !data) {
      throw new Error(`Failed to update event: ${error?.message || "Unknown error"}`);
    }

    const summary = toAdminEventSummary(data as Event);

    await this.logAudit({
      event_id: cleanId,
      actor_role: "admin",
      action_type: "event_updated",
      entity_type: "events",
      entity_id: cleanId,
      player_id: null,
      game_id: null,
      volunteer_id: null,
      old_values: existing as unknown as Record<string, unknown>,
      new_values: summary as unknown as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return summary;
  },

  async getEventWithPinBySlug(slug: string): Promise<Event | null> {
    const cleanSlug = (slug || "").trim().toLowerCase();
    if (!cleanSlug) return null;
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("events")
      .select("*")
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (error) throw new Error(`Failed to load event: ${error.message}`);
    return (data as Event | null) || null;
  },

  // -------------------------------------------------------------
  // VOLUNTEERS (PER EVENT, NO SUPABASE AUTH)
  // -------------------------------------------------------------
  async getOrCreateVolunteer(
    eventId: string,
    params: { volunteerCode: string; displayName: string }
  ): Promise<Volunteer> {
    const cleanEventId = assertEventId(eventId);
    const normalizedCode = params.volunteerCode.trim().toUpperCase();
    const displayName = params.displayName.trim();
    const supa = createAdminClient();

    const { data: existing, error: lookupErr } = await supa
      .from("volunteers")
      .select("*")
      .eq("event_id", cleanEventId)
      .eq("volunteer_code", normalizedCode)
      .maybeSingle();

    if (lookupErr) throw new Error(`Failed to look up volunteer: ${lookupErr.message}`);

    if (existing) {
      if (!existing.is_active) {
        throw new Error("This volunteer staff code is deactivated for this event.");
      }
      if (displayName && existing.display_name !== displayName) {
        const { data: updated, error: updErr } = await supa
          .from("volunteers")
          .update({ display_name: displayName })
          .eq("id", existing.id)
          .eq("event_id", cleanEventId)
          .select("*")
          .single();
        if (updErr || !updated) {
          throw new Error(`Failed to update volunteer: ${updErr?.message || "Unknown error"}`);
        }
        return updated as Volunteer;
      }
      return existing as Volunteer;
    }

    const { data: inserted, error: insErr } = await supa
      .from("volunteers")
      .insert({
        event_id: cleanEventId,
        volunteer_code: normalizedCode,
        display_name: displayName || `Volunteer ${normalizedCode}`,
        is_active: true,
      })
      .select("*")
      .single();

    if (insErr || !inserted) {
      throw new Error(`Failed to create volunteer: ${insErr?.message || "Unknown error"}`);
    }
    return inserted as Volunteer;
  },

  async getVolunteerById(eventId: string, volunteerId: string): Promise<Volunteer | null> {
    const cleanEventId = assertEventId(eventId);
    if (!volunteerId) return null;
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("volunteers")
      .select("*")
      .eq("event_id", cleanEventId)
      .eq("id", volunteerId)
      .maybeSingle();

    if (error) throw new Error(`Failed to load volunteer: ${error.message}`);
    return (data as Volunteer | null) || null;
  },

  async getVolunteers(eventId: string): Promise<Volunteer[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("volunteers")
      .select("*")
      .eq("event_id", cleanEventId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to load volunteers: ${error.message}`);
    return (data || []) as Volunteer[];
  },

  // -------------------------------------------------------------
  // PLAYERS & EVENT REGISTRATIONS
  // -------------------------------------------------------------
  async getPlayers(eventId: string): Promise<EventParticipant[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("event_players")
      .select("event_id, player_id, is_active, registered_at, player:players(*)")
      .eq("event_id", cleanEventId)
      .order("registered_at", { ascending: false });

    if (error) throw new Error(`Failed to fetch event players: ${error.message}`);

    return (data || [])
      .map((row: any) => {
        const player = unwrapSingle<Player>(row.player);
        if (!player) return null;
        return {
          ...player,
          event_id: row.event_id,
          is_active: row.is_active,
          registered_at: row.registered_at,
        } satisfies EventParticipant;
      })
      .filter((x): x is EventParticipant => x !== null);
  },

  async getPlayerById(eventId: string, playerId: string): Promise<EventParticipant | null> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("event_players")
      .select("event_id, player_id, is_active, registered_at, player:players(*)")
      .eq("event_id", cleanEventId)
      .eq("player_id", playerId)
      .maybeSingle();

    if (error) throw new Error(`Failed to fetch player: ${error.message}`);
    if (!data) return null;
    const player = unwrapSingle<Player>((data as any).player);
    if (!player) return null;

    return {
      ...player,
      event_id: data.event_id,
      is_active: data.is_active,
      registered_at: data.registered_at,
    };
  },

  async createPlayer(
    eventId: string,
    playerData: {
      full_name: string;
      university_roll_number: string;
      university_email?: string | null;
      mobile_number?: string | null;
      discovery_source?: string | null;
      is_active?: boolean;
    }
  ): Promise<EventParticipant> {
    const cleanEventId = assertEventId(eventId);
    const normalizedRoll = normalizeRollNumber(playerData.university_roll_number);
    const email = emptyToNull(playerData.university_email);
    const mobile = emptyToNull(playerData.mobile_number);
    const source = emptyToNull(playerData.discovery_source);
    const isActive = playerData.is_active ?? true;
    const supa = createAdminClient();

    // Reuse existing global student row by normalized roll number
    const { data: existingPlayer, error: findErr } = await supa
      .from("players")
      .select("*")
      .eq("university_roll_number", normalizedRoll)
      .maybeSingle();

    if (findErr) throw new Error(`Failed to check existing player: ${findErr.message}`);

    let playerRow: Player;

    if (existingPlayer) {
      playerRow = existingPlayer as Player;

      // Only fill empty contact/discovery fields — never overwrite existing values
      const fillUpdates: Partial<Player> = {};
      if (!playerRow.university_email && email) fillUpdates.university_email = email;
      if (!playerRow.mobile_number && mobile) fillUpdates.mobile_number = mobile;
      if (!playerRow.discovery_source && source) fillUpdates.discovery_source = source;

      if (Object.keys(fillUpdates).length > 0) {
        const { data: filled, error: fillErr } = await supa
          .from("players")
          .update(fillUpdates)
          .eq("id", playerRow.id)
          .select("*")
          .single();
        if (fillErr) throw new Error(`Failed to update player details: ${fillErr.message}`);
        if (filled) playerRow = filled as Player;
      }

      // Check existing event membership
      const { data: existingMembership, error: memErr } = await supa
        .from("event_players")
        .select("*")
        .eq("event_id", cleanEventId)
        .eq("player_id", playerRow.id)
        .maybeSingle();

      if (memErr) throw new Error(`Failed to check event registration: ${memErr.message}`);
      if (existingMembership) {
        if (!existingMembership.is_active) {
          throw new Error(
            `Player ${normalizedRoll} is already registered for this event but is currently deactivated.`
          );
        }
        throw new Error(`Player with Roll Number ${normalizedRoll} is already registered in this event`);
      }
    } else {
      const { data: created, error: createErr } = await supa
        .from("players")
        .insert({
          full_name: playerData.full_name.trim(),
          university_roll_number: normalizedRoll,
          university_email: email,
          mobile_number: mobile,
          discovery_source: source,
        })
        .select("*")
        .single();

      if (createErr || !created) {
        throw new Error(`Failed to register player: ${createErr?.message || "Unknown error"}`);
      }
      playerRow = created as Player;
    }

    const { data: membership, error: linkErr } = await supa
      .from("event_players")
      .insert({
        event_id: cleanEventId,
        player_id: playerRow.id,
        is_active: isActive,
      })
      .select("*")
      .single();

    if (linkErr || !membership) {
      throw new Error(`Failed to add player to event: ${linkErr?.message || "Unknown error"}`);
    }

    const participant: EventParticipant = {
      ...playerRow,
      event_id: membership.event_id,
      is_active: membership.is_active,
      registered_at: membership.registered_at,
    };

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: existingPlayer ? "player_reused_for_event" : "player_registered",
      entity_type: "event_players",
      entity_id: playerRow.id,
      player_id: playerRow.id,
      game_id: null,
      volunteer_id: null,
      old_values: null,
      new_values: participant as unknown as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return participant;
  },

  async updatePlayer(
    eventId: string,
    playerId: string,
    updates: Partial<{
      full_name: string;
      university_roll_number: string;
      university_email: string | null;
      mobile_number: string | null;
      discovery_source: string | null;
      is_active: boolean;
    }>
  ): Promise<EventParticipant> {
    const cleanEventId = assertEventId(eventId);
    const existing = await this.getPlayerById(cleanEventId, playerId);
    if (!existing) throw new Error("Player is not registered in this event");

    const supa = createAdminClient();

    if (typeof updates.is_active === "boolean") {
      const { error: epErr } = await supa
        .from("event_players")
        .update({ is_active: updates.is_active })
        .eq("event_id", cleanEventId)
        .eq("player_id", playerId);

      if (epErr) throw new Error(`Failed to update player event status: ${epErr.message}`);
    }

    const playerUpdates: Partial<Player> = {};
    if (updates.full_name !== undefined) playerUpdates.full_name = updates.full_name.trim();
    if (updates.university_roll_number !== undefined) {
      playerUpdates.university_roll_number = normalizeRollNumber(updates.university_roll_number);
    }
    if (updates.university_email !== undefined) {
      playerUpdates.university_email = emptyToNull(updates.university_email);
    }
    if (updates.mobile_number !== undefined) {
      playerUpdates.mobile_number = emptyToNull(updates.mobile_number);
    }
    if (updates.discovery_source !== undefined) {
      playerUpdates.discovery_source = emptyToNull(updates.discovery_source);
    }

    if (Object.keys(playerUpdates).length > 0) {
      const { error: pErr } = await supa.from("players").update(playerUpdates).eq("id", playerId);
      if (pErr) throw new Error(`Failed to update player: ${pErr.message}`);
    }

    const updated = await this.getPlayerById(cleanEventId, playerId);
    if (!updated) throw new Error("Failed to reload updated player");

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: "player_updated",
      entity_type: "event_players",
      entity_id: playerId,
      player_id: playerId,
      game_id: null,
      volunteer_id: null,
      old_values: existing as unknown as Record<string, unknown>,
      new_values: updated as unknown as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return updated;
  },

  // -------------------------------------------------------------
  // GAMES & SCORING RULES
  // -------------------------------------------------------------
  async getGames(eventId: string): Promise<Game[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("games")
      .select("*")
      .eq("event_id", cleanEventId)
      .order("name");

    if (error) throw new Error(`Failed to fetch games: ${error.message}`);
    return (data || []) as Game[];
  },

  async getGameById(eventId: string, gameId: string): Promise<Game | null> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("games")
      .select("*")
      .eq("event_id", cleanEventId)
      .eq("id", gameId)
      .maybeSingle();

    if (error) throw new Error(`Failed to fetch game: ${error.message}`);
    return (data as Game | null) || null;
  },

  async createGame(
    eventId: string,
    gameData: Omit<Game, "id" | "event_id" | "created_at" | "updated_at">
  ): Promise<Game> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("games")
      .insert({
        event_id: cleanEventId,
        name: gameData.name.trim(),
        description: emptyToNull(gameData.description),
        is_active: gameData.is_active,
        scoring_status: gameData.scoring_status,
      })
      .select("*")
      .single();

    if (error || !data) throw new Error(error?.message || "Failed to create game");

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: "game_created",
      entity_type: "games",
      entity_id: data.id,
      player_id: null,
      game_id: data.id,
      volunteer_id: null,
      old_values: null,
      new_values: data as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return data as Game;
  },

  async updateGame(
    eventId: string,
    gameId: string,
    updates: Partial<Omit<Game, "id" | "event_id" | "created_at" | "updated_at">>
  ): Promise<Game> {
    const cleanEventId = assertEventId(eventId);
    const existing = await this.getGameById(cleanEventId, gameId);
    if (!existing) throw new Error("Game not found in this event");

    const supa = createAdminClient();
    const safeUpdates: Partial<Game> = {};
    if (updates.name !== undefined) safeUpdates.name = updates.name.trim();
    if (updates.description !== undefined) safeUpdates.description = emptyToNull(updates.description);
    if (updates.is_active !== undefined) safeUpdates.is_active = updates.is_active;
    if (updates.scoring_status !== undefined) safeUpdates.scoring_status = updates.scoring_status;

    const { data, error } = await supa
      .from("games")
      .update(safeUpdates)
      .eq("id", gameId)
      .eq("event_id", cleanEventId)
      .select("*")
      .single();

    if (error || !data) throw new Error(error?.message || "Failed to update game");

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: "game_updated",
      entity_type: "games",
      entity_id: gameId,
      player_id: null,
      game_id: gameId,
      volunteer_id: null,
      old_values: existing as unknown as Record<string, unknown>,
      new_values: data as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return data as Game;
  },

  async deleteGame(eventId: string, gameId: string): Promise<void> {
    const cleanEventId = assertEventId(eventId);
    const existing = await this.getGameById(cleanEventId, gameId);
    if (!existing) throw new Error("Game not found in this event");

    const supa = createAdminClient();

    const { error: e1 } = await supa
      .from("score_correction_history")
      .delete()
      .eq("event_id", cleanEventId)
      .or(`old_game_id.eq.${gameId},new_game_id.eq.${gameId}`);
    if (e1) throw new Error(`Failed to clear game correction history: ${e1.message}`);

    const { error: e2 } = await supa
      .from("score_correction_requests")
      .delete()
      .eq("event_id", cleanEventId)
      .or(`original_game_id.eq.${gameId},requested_game_id.eq.${gameId}`);
    if (e2) throw new Error(`Failed to clear game correction requests: ${e2.message}`);

    const { error: e3 } = await supa
      .from("score_attempts")
      .delete()
      .eq("event_id", cleanEventId)
      .eq("game_id", gameId);
    if (e3) throw new Error(`Failed to clear game score attempts: ${e3.message}`);

    const { error: e4 } = await supa.from("scoring_rules").delete().eq("game_id", gameId);
    if (e4) throw new Error(`Failed to clear game scoring rules: ${e4.message}`);

    const { error: e5 } = await supa
      .from("games")
      .delete()
      .eq("id", gameId)
      .eq("event_id", cleanEventId);
    if (e5) throw new Error(e5.message);

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: "game_deleted",
      entity_type: "games",
      entity_id: gameId,
      player_id: null,
      game_id: gameId,
      volunteer_id: null,
      old_values: existing as unknown as Record<string, unknown>,
      new_values: null,
      reason: null,
      request_id: null,
    });
  },

  async getScoringRules(eventId: string, gameId?: string): Promise<ScoringRule[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    if (gameId) {
      const game = await this.getGameById(cleanEventId, gameId);
      if (!game) throw new Error("Game not found in this event");

      const { data, error } = await supa
        .from("scoring_rules")
        .select("*")
        .eq("game_id", gameId)
        .eq("is_active", true)
        .order("minimum_score");

      if (error) throw new Error(`Failed to fetch scoring rules: ${error.message}`);
      return (data || []) as ScoringRule[];
    }

    const games = await this.getGames(cleanEventId);
    const gameIds = games.map((g) => g.id);
    if (gameIds.length === 0) return [];

    const { data, error } = await supa
      .from("scoring_rules")
      .select("*")
      .in("game_id", gameIds)
      .eq("is_active", true)
      .order("minimum_score");

    if (error) throw new Error(`Failed to fetch scoring rules: ${error.message}`);
    return (data || []) as ScoringRule[];
  },

  async addScoringRule(
    eventId: string,
    rule: Omit<ScoringRule, "id" | "created_at">
  ): Promise<ScoringRule> {
    const cleanEventId = assertEventId(eventId);
    const game = await this.getGameById(cleanEventId, rule.game_id);
    if (!game) throw new Error("Game not found in this event");

    const supa = createAdminClient();
    const { data, error } = await supa
      .from("scoring_rules")
      .insert({
        game_id: rule.game_id,
        rule_version: rule.rule_version,
        minimum_score: rule.minimum_score,
        maximum_score: rule.maximum_score,
        points_awarded: rule.points_awarded,
        is_active: rule.is_active,
      })
      .select("*")
      .single();

    if (error || !data) throw new Error(error?.message || "Failed to add scoring rule");

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "admin",
      action_type: "scoring_rule_added",
      entity_type: "scoring_rules",
      entity_id: data.id,
      player_id: null,
      game_id: rule.game_id,
      volunteer_id: null,
      old_values: null,
      new_values: data as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return data as ScoringRule;
  },

  async deleteScoringRule(eventId: string, gameId: string, ruleId: string): Promise<void> {
    const cleanEventId = assertEventId(eventId);
    const game = await this.getGameById(cleanEventId, gameId);
    if (!game) throw new Error("Game not found in this event");

    const supa = createAdminClient();
    const { data: existing } = await supa
      .from("scoring_rules")
      .select("*")
      .eq("id", ruleId)
      .eq("game_id", gameId)
      .maybeSingle();

    const { error } = await supa
      .from("scoring_rules")
      .delete()
      .eq("id", ruleId)
      .eq("game_id", gameId);

    if (error) throw new Error(error.message);

    if (existing) {
      await this.logAudit({
        event_id: cleanEventId,
        actor_role: "admin",
        action_type: "scoring_rule_deleted",
        entity_type: "scoring_rules",
        entity_id: ruleId,
        player_id: null,
        game_id: gameId,
        volunteer_id: null,
        old_values: existing as Record<string, unknown>,
        new_values: null,
        reason: null,
        request_id: null,
      });
    }
  },

  // -------------------------------------------------------------
  // SCORE ATTEMPTS
  // -------------------------------------------------------------
  async submitScore(
    eventId: string,
    params: {
      player_id: string;
      game_id: string;
      volunteer_id: string;
      scoring_method: "manual" | "automatic";
      raw_score?: number | null;
      awarded_points?: number;
      idempotency_key: string;
    }
  ): Promise<ScoreAttempt> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    // Idempotency check scoped to this event
    const { data: existingAttempt, error: idemErr } = await supa
      .from("score_attempts")
      .select("*")
      .eq("event_id", cleanEventId)
      .eq("idempotency_key", params.idempotency_key)
      .maybeSingle();

    if (idemErr) throw new Error(`Idempotency check failed: ${idemErr.message}`);
    if (existingAttempt) {
      const [player, game, volunteer] = await Promise.all([
        this.getPlayerById(cleanEventId, existingAttempt.player_id),
        this.getGameById(cleanEventId, existingAttempt.game_id),
        this.getVolunteerById(cleanEventId, existingAttempt.volunteer_id),
      ]);
      return {
        ...(existingAttempt as ScoreAttempt),
        player: player || undefined,
        game: game || undefined,
        volunteer: volunteer || makeUnknownVolunteer(cleanEventId, existingAttempt.volunteer_id, existingAttempt.created_at),
      };
    }

    // Verify event scoring is open
    const event = await this.getEventById(cleanEventId);
    if (!event) throw new Error("Event not found");
    if (!event.scoring_open) throw new Error(`Scoring is currently closed for ${event.name}`);

    // Verify game belongs to this event and is open
    const game = await this.getGameById(cleanEventId, params.game_id);
    if (!game || !game.is_active || game.scoring_status === "closed") {
      throw new Error(`Scoring is currently closed for ${game?.name || "this game"}`);
    }

    // Verify player is registered & active in this event
    const player = await this.getPlayerById(cleanEventId, params.player_id);
    if (!player || !player.is_active) {
      throw new Error("Selected player is not active or registered for this event");
    }

    // Verify volunteer belongs to this event and is active (never auto-create)
    const volunteer = await this.getVolunteerById(cleanEventId, params.volunteer_id);
    if (!volunteer || !volunteer.is_active) {
      throw new Error("Authenticated volunteer is not active for this event");
    }

    let finalPoints: number;
    let ruleId: string | null = null;
    let ruleVersion: number | null = null;

    if (params.scoring_method === "automatic") {
      if (params.raw_score === undefined || params.raw_score === null) {
        throw new Error("Raw score is required in Automatic Mode");
      }
      const activeRules = await this.getScoringRules(cleanEventId, params.game_id);
      const evalRes = evaluateAutomaticScore(params.raw_score, activeRules);
      if (!evalRes.success || evalRes.points === undefined) {
        throw new Error(evalRes.errorMessage || "Unable to calculate points for this score");
      }
      finalPoints = evalRes.points;
      ruleId = evalRes.ruleId || null;
      ruleVersion = evalRes.ruleVersion || 1;
    } else {
      if (!params.awarded_points || params.awarded_points < 1 || params.awarded_points > 100) {
        throw new Error("Points must be an integer between 1 and 100");
      }
      finalPoints = params.awarded_points;
    }

    const { data, error } = await supa
      .from("score_attempts")
      .insert({
        event_id: cleanEventId,
        player_id: params.player_id,
        game_id: params.game_id,
        volunteer_id: volunteer.id,
        scoring_method: params.scoring_method,
        raw_score: params.raw_score !== undefined ? params.raw_score : null,
        awarded_points: finalPoints,
        scoring_rule_id: ruleId,
        rule_version: ruleVersion,
        idempotency_key: params.idempotency_key,
        status: "accepted",
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to save score: ${error?.message || "Unknown error"}`);
    }

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "volunteer",
      action_type: "score_submitted",
      entity_type: "score_attempts",
      entity_id: data.id,
      player_id: data.player_id,
      game_id: data.game_id,
      volunteer_id: volunteer.id,
      old_values: null,
      new_values: data as Record<string, unknown>,
      reason: null,
      request_id: null,
    });

    return {
      ...(data as ScoreAttempt),
      player,
      game,
      volunteer,
    };
  },

  async getRecentAttempts(
    eventId: string,
    volunteerId?: string,
    limit: number = 50
  ): Promise<ScoreAttempt[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    let q = supa
      .from("score_attempts")
      .select("*")
      .eq("event_id", cleanEventId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (volunteerId) {
      q = q.eq("volunteer_id", volunteerId);
    }

    const [{ data, error }, maps] = await Promise.all([q, loadEventEntityMaps(cleanEventId)]);
    if (error) throw new Error(`Failed to fetch score attempts: ${error.message}`);

    return ((data || []) as ScoreAttempt[]).map((att) => ({
      ...att,
      player: maps.players.get(att.player_id),
      game: maps.games.get(att.game_id),
      volunteer:
        maps.volunteers.get(att.volunteer_id) ||
        makeUnknownVolunteer(cleanEventId, att.volunteer_id, att.created_at),
    }));
  },

  async getAllScoreAttempts(eventId: string): Promise<ScoreAttempt[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const [{ data, error }, maps] = await Promise.all([
      supa
        .from("score_attempts")
        .select("*")
        .eq("event_id", cleanEventId)
        .order("created_at", { ascending: false }),
      loadEventEntityMaps(cleanEventId),
    ]);

    if (error) throw new Error(`Failed to fetch score attempts: ${error.message}`);

    return ((data || []) as ScoreAttempt[]).map((att) => ({
      ...att,
      player: maps.players.get(att.player_id),
      game: maps.games.get(att.game_id),
      volunteer:
        maps.volunteers.get(att.volunteer_id) ||
        makeUnknownVolunteer(cleanEventId, att.volunteer_id, att.created_at),
    }));
  },

  // -------------------------------------------------------------
  // CORRECTION REQUESTS
  // -------------------------------------------------------------
  async createCorrectionRequest(
    eventId: string,
    params: {
      original_attempt_id: string;
      requested_player_id: string;
      requested_game_id: string;
      requested_scoring_method: "manual" | "automatic";
      requested_raw_score?: number | null;
      requested_points: number;
      reason: string;
      requested_by: string;
    }
  ): Promise<ScoreCorrectionRequest> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    const { data: orig, error: origErr } = await supa
      .from("score_attempts")
      .select("*")
      .eq("id", params.original_attempt_id)
      .eq("event_id", cleanEventId)
      .maybeSingle();

    if (origErr) throw new Error(`Failed to load original attempt: ${origErr.message}`);
    if (!orig) throw new Error("Original score attempt not found in this event");

    // Volunteers can only request corrections for their own submissions
    if (orig.volunteer_id !== params.requested_by) {
      throw new Error("You can only request corrections for your own score submissions");
    }

    const [volunteer, targetPlayer, targetGame] = await Promise.all([
      this.getVolunteerById(cleanEventId, params.requested_by),
      this.getPlayerById(cleanEventId, params.requested_player_id),
      this.getGameById(cleanEventId, params.requested_game_id),
    ]);

    if (!volunteer || !volunteer.is_active) {
      throw new Error("Authenticated volunteer is not active for this event");
    }
    if (!targetPlayer || !targetPlayer.is_active) {
      throw new Error("Target player is not active in this event");
    }
    if (!targetGame || !targetGame.is_active) {
      throw new Error("Target game is not active in this event");
    }

    const { data: inserted, error: insErr } = await supa
      .from("score_correction_requests")
      .insert({
        event_id: cleanEventId,
        original_attempt_id: orig.id,
        original_player_id: orig.player_id,
        original_game_id: orig.game_id,
        original_raw_score_snapshot: orig.raw_score,
        original_points_snapshot: orig.awarded_points,
        original_scoring_method: orig.scoring_method,
        requested_player_id: params.requested_player_id,
        requested_game_id: params.requested_game_id,
        requested_scoring_method: params.requested_scoring_method,
        requested_raw_score: params.requested_raw_score !== undefined ? params.requested_raw_score : null,
        requested_points: params.requested_points,
        reason: params.reason.trim(),
        requested_by: volunteer.id,
        status: "pending",
      })
      .select("*")
      .single();

    if (insErr || !inserted) {
      throw new Error(`Failed to submit correction request: ${insErr?.message || "Unknown error"}`);
    }

    await this.logAudit({
      event_id: cleanEventId,
      actor_role: "volunteer",
      action_type: "correction_requested",
      entity_type: "score_correction_requests",
      entity_id: inserted.id,
      player_id: inserted.requested_player_id,
      game_id: inserted.requested_game_id,
      volunteer_id: volunteer.id,
      old_values: null,
      new_values: inserted as Record<string, unknown>,
      reason: inserted.reason,
      request_id: inserted.id,
    });

    const maps = await loadEventEntityMaps(cleanEventId);
    return {
      ...(inserted as ScoreCorrectionRequest),
      original_attempt: orig as ScoreAttempt,
      original_player: maps.players.get(inserted.original_player_id),
      original_game: maps.games.get(inserted.original_game_id),
      requested_player: maps.players.get(inserted.requested_player_id),
      requested_game: maps.games.get(inserted.requested_game_id),
      volunteer,
    };
  },

  async getCorrectionRequests(
    eventId: string,
    status?: "pending" | "approved" | "rejected"
  ): Promise<ScoreCorrectionRequest[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    let q = supa
      .from("score_correction_requests")
      .select("*")
      .eq("event_id", cleanEventId)
      .order("created_at", { ascending: false });

    if (status) {
      q = q.eq("status", status);
    }

    const [{ data, error }, maps] = await Promise.all([q, loadEventEntityMaps(cleanEventId)]);
    if (error) throw new Error(`Failed to load correction requests: ${error.message}`);

    return ((data || []) as ScoreCorrectionRequest[]).map((r) => ({
      ...r,
      original_player: maps.players.get(r.original_player_id),
      original_game: maps.games.get(r.original_game_id),
      requested_player: maps.players.get(r.requested_player_id),
      requested_game: maps.games.get(r.requested_game_id),
      volunteer:
        maps.volunteers.get(r.requested_by) ||
        makeUnknownVolunteer(cleanEventId, r.requested_by, r.created_at),
    }));
  },

  async reviewCorrectionRequest(
    eventId: string,
    params: {
      request_id: string;
      admin_name?: string;
      decision: "approved" | "rejected";
      decision_reason?: string;
    }
  ): Promise<ScoreCorrectionRequest> {
    const cleanEventId = assertEventId(eventId);
    const adminName = (params.admin_name || "admin").trim() || "admin";
    const supa = createAdminClient();

    const { data: req, error: lookupErr } = await supa
      .from("score_correction_requests")
      .select("*")
      .eq("id", params.request_id)
      .eq("event_id", cleanEventId)
      .maybeSingle();

    if (lookupErr) throw new Error(`Failed to load correction request: ${lookupErr.message}`);
    if (!req) throw new Error("Correction request not found in this event");
    if (req.status !== "pending") throw new Error("This request has already been reviewed");

    if (params.decision === "approved") {
      if (req.requested_points < 1 || req.requested_points > 100) {
        throw new Error(`Requested points must be between 1 and 100 (got ${req.requested_points})`);
      }

      const { data: rpcData, error: rpcErr } = await supa.rpc("approve_score_correction", {
        p_request_id: req.id,
        p_admin: adminName,
        p_decision_reason: params.decision_reason || "Approved by administrator",
      });

      if (rpcErr || !rpcData?.success) {
        throw new Error(rpcErr?.message || "Failed to approve score correction");
      }
    } else {
      const reason = params.decision_reason || "Rejected by administrator";
      const { error: rejErr } = await supa
        .from("score_correction_requests")
        .update({
          status: "rejected",
          reviewed_by: adminName,
          reviewed_at: new Date().toISOString(),
          decision_reason: reason,
        })
        .eq("id", req.id)
        .eq("event_id", cleanEventId)
        .eq("status", "pending");

      if (rejErr) throw new Error(`Failed to reject correction request: ${rejErr.message}`);

      await this.logAudit({
        event_id: cleanEventId,
        actor_role: "admin",
        action_type: "correction_rejected",
        entity_type: "score_correction_requests",
        entity_id: req.id,
        player_id: req.requested_player_id,
        game_id: req.requested_game_id,
        volunteer_id: req.requested_by,
        old_values: null,
        new_values: null,
        reason,
        request_id: req.id,
      });
    }

    const { data: updated, error: reloadErr } = await supa
      .from("score_correction_requests")
      .select("*")
      .eq("id", req.id)
      .eq("event_id", cleanEventId)
      .single();

    if (reloadErr || !updated) {
      throw new Error(`Failed to reload correction request: ${reloadErr?.message || "Unknown error"}`);
    }

    const maps = await loadEventEntityMaps(cleanEventId);
    return {
      ...(updated as ScoreCorrectionRequest),
      original_player: maps.players.get(updated.original_player_id),
      original_game: maps.games.get(updated.original_game_id),
      requested_player: maps.players.get(updated.requested_player_id),
      requested_game: maps.games.get(updated.requested_game_id),
      volunteer:
        maps.volunteers.get(updated.requested_by) ||
        makeUnknownVolunteer(cleanEventId, updated.requested_by, updated.created_at),
    };
  },

  // -------------------------------------------------------------
  // VOLUNTEER ACTIVITY & LEADERBOARD
  // -------------------------------------------------------------
  async getVolunteerActivity(eventId: string): Promise<VolunteerActivityItem[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    const [attemptsRes, requestsRes, maps] = await Promise.all([
      supa
        .from("score_attempts")
        .select("*")
        .eq("event_id", cleanEventId)
        .order("created_at", { ascending: false })
        .limit(200),
      supa
        .from("score_correction_requests")
        .select("*")
        .eq("event_id", cleanEventId)
        .order("created_at", { ascending: false })
        .limit(200),
      loadEventEntityMaps(cleanEventId),
    ]);

    if (attemptsRes.error) throw new Error(`Failed to fetch score attempts: ${attemptsRes.error.message}`);
    if (requestsRes.error) throw new Error(`Failed to fetch correction requests: ${requestsRes.error.message}`);

    const activities: VolunteerActivityItem[] = [];

    for (const att of (attemptsRes.data || []) as ScoreAttempt[]) {
      const p = maps.players.get(att.player_id);
      const g = maps.games.get(att.game_id);
      const v = maps.volunteers.get(att.volunteer_id);
      activities.push({
        id: att.id,
        volunteer_id: att.volunteer_id,
        volunteer_name: v?.display_name || "Unknown Volunteer",
        volunteer_code: v?.volunteer_code || "N/A",
        player_roll_number: p?.university_roll_number || "Unknown",
        player_name: p?.full_name || "Unknown",
        game_name: g?.name || "Unknown",
        action: "Score Submitted",
        score_change: att.raw_score !== null && att.raw_score !== undefined ? String(att.raw_score) : "Direct Manual",
        points_change: `${att.awarded_points} pts`,
        timestamp: att.created_at,
        status: att.status,
      });
    }

    for (const req of (requestsRes.data || []) as ScoreCorrectionRequest[]) {
      const p = maps.players.get(req.requested_player_id);
      const g = maps.games.get(req.requested_game_id);
      const v = maps.volunteers.get(req.requested_by);
      activities.push({
        id: req.id,
        volunteer_id: req.requested_by,
        volunteer_name: v?.display_name || "Unknown Volunteer",
        volunteer_code: v?.volunteer_code || "N/A",
        player_roll_number: p?.university_roll_number || "Unknown",
        player_name: p?.full_name || "Unknown",
        game_name: g?.name || "Unknown",
        action: `Correction ${
          req.status === "approved" ? "Approved" : req.status === "rejected" ? "Rejected" : "Requested"
        }`,
        score_change: `${req.original_raw_score_snapshot ?? "Manual"} -> ${req.requested_raw_score ?? "Manual"}`,
        points_change: `${req.original_points_snapshot} -> ${req.requested_points} pts`,
        timestamp: req.updated_at || req.created_at,
        status: req.status,
        correction_details: `Reason: ${req.reason}${
          req.decision_reason ? ` | Admin note: ${req.decision_reason}` : ""
        }`,
      });
    }

    return activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  },

  async getLeaderboard(eventId: string): Promise<LeaderboardEntry[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();

    const [lbRes, bestRes] = await Promise.all([
      supa
        .from("event_leaderboard")
        .select("*")
        .eq("event_id", cleanEventId)
        .order("rank", { ascending: true })
        .order("total_points", { ascending: false })
        .order("earliest_entry_at", { ascending: true, nullsFirst: false }),
      supa
        .from("player_game_best_scores")
        .select("*")
        .eq("event_id", cleanEventId),
    ]);

    if (lbRes.error) throw new Error(`Failed to fetch leaderboard: ${lbRes.error.message}`);
    if (bestRes.error) throw new Error(`Failed to fetch best scores: ${bestRes.error.message}`);

    const scoresByPlayer = new Map<string, Record<string, { raw_score: number | null; points: number }>>();
    for (const row of bestRes.data || []) {
      if (!scoresByPlayer.has(row.player_id)) {
        scoresByPlayer.set(row.player_id, {});
      }
      scoresByPlayer.get(row.player_id)![row.game_id] = {
        raw_score: row.raw_score,
        points: Number(row.awarded_points),
      };
    }

    return (lbRes.data || []).map((row: any) => ({
      event_id: row.event_id,
      player_id: row.player_id,
      full_name: row.full_name,
      university_roll_number: row.university_roll_number,
      total_points: Number(row.total_points || 0),
      games_played: Number(row.games_played || 0),
      earliest_entry_at: row.earliest_entry_at || null,
      rank: Number(row.rank || 0),
      game_scores: scoresByPlayer.get(row.player_id) || {},
    }));
  },

  // -------------------------------------------------------------
  // AUDIT LOGS
  // -------------------------------------------------------------
  async logAudit(log: Omit<AuditLog, "id" | "created_at">): Promise<void> {
    const supa = createAdminClient();
    const { error } = await supa.from("audit_logs").insert({
      event_id: log.event_id ?? null,
      actor_role: log.actor_role ?? null,
      action_type: log.action_type,
      entity_type: log.entity_type,
      entity_id: log.entity_id ?? null,
      player_id: log.player_id ?? null,
      game_id: log.game_id ?? null,
      volunteer_id: log.volunteer_id ?? null,
      old_values: log.old_values ?? null,
      new_values: log.new_values ?? null,
      reason: log.reason ?? null,
      request_id: log.request_id ?? null,
    });

    if (error) {
      console.error("Failed to write audit log:", error.message);
    }
  },

  async getAuditLogs(eventId: string): Promise<AuditLog[]> {
    const cleanEventId = assertEventId(eventId);
    const supa = createAdminClient();
    const { data, error } = await supa
      .from("audit_logs")
      .select("*")
      .eq("event_id", cleanEventId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) throw new Error(`Failed to fetch audit logs: ${error.message}`);
    return (data || []) as AuditLog[];
  },

  // -------------------------------------------------------------
  // FLUSH ONE EVENT ONLY (NEVER GLOBAL PLAYERS OR OTHER EVENTS)
  // -------------------------------------------------------------
  async flushData(
    eventId: string,
    options?: {
      flushScores?: boolean;
      flushPlayers?: boolean;
      flushGames?: boolean;
      flushAuditLogs?: boolean;
    }
  ) {
    const cleanEventId = assertEventId(eventId);
    const flushScores = options?.flushScores ?? true;
    const flushPlayers = options?.flushPlayers ?? true;
    const flushGames = options?.flushGames ?? false;
    const flushAuditLogs = options?.flushAuditLogs ?? true;
    const supa = createAdminClient();

    // Delete in strict FK order, strictly scoped to this single event
    if (flushScores || flushPlayers || flushGames) {
      const { error: e1 } = await supa
        .from("score_correction_history")
        .delete()
        .eq("event_id", cleanEventId);
      if (e1) throw new Error(`Failed to flush score_correction_history: ${e1.message}`);

      const { error: e2 } = await supa
        .from("score_correction_requests")
        .delete()
        .eq("event_id", cleanEventId);
      if (e2) throw new Error(`Failed to flush score_correction_requests: ${e2.message}`);

      const { error: e3 } = await supa
        .from("score_attempts")
        .delete()
        .eq("event_id", cleanEventId);
      if (e3) throw new Error(`Failed to flush score_attempts: ${e3.message}`);
    }

    if (flushAuditLogs) {
      const { error: e4 } = await supa.from("audit_logs").delete().eq("event_id", cleanEventId);
      if (e4) throw new Error(`Failed to flush audit_logs: ${e4.message}`);
    }

    if (flushPlayers) {
      // Remove only event registrations — NEVER delete global players rows
      const { error: e5 } = await supa
        .from("event_players")
        .delete()
        .eq("event_id", cleanEventId);
      if (e5) throw new Error(`Failed to flush event_players: ${e5.message}`);
    }

    if (flushGames) {
      const { data: eventGames, error: fetchGamesErr } = await supa
        .from("games")
        .select("id")
        .eq("event_id", cleanEventId);
      if (fetchGamesErr) throw new Error(`Failed to list event games: ${fetchGamesErr.message}`);

      const gameIds = (eventGames || []).map((g) => g.id);
      if (gameIds.length > 0) {
        const { error: e6 } = await supa.from("scoring_rules").delete().in("game_id", gameIds);
        if (e6) throw new Error(`Failed to flush scoring_rules: ${e6.message}`);
      }

      const { error: e7 } = await supa.from("games").delete().eq("event_id", cleanEventId);
      if (e7) throw new Error(`Failed to flush games: ${e7.message}`);
    }

    return {
      success: true,
      eventId: cleanEventId,
      flushed: {
        scores: flushScores || flushPlayers || flushGames,
        players: flushPlayers,
        games: flushGames,
        auditLogs: flushAuditLogs,
      },
    };
  },
};
