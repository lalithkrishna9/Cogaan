import { NextRequest, NextResponse } from "next/server";
import { pinVerificationSchema } from "@/lib/validation/schemas";
import { verifyAdminPin, verifyVolunteerPin } from "@/lib/auth/pin";
import { setSessionCookie } from "@/lib/auth/session";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  recordRateLimitFailure,
} from "@/lib/auth/rate-limit";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = pinVerificationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid PIN payload", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { role, pin, eventSlug, eventId, volunteerName, volunteerCode } = parsed.data;
    const clientIp = getClientIp(req);
    const rateKey =
      role === "admin"
        ? `pin:admin:${clientIp}`
        : `pin:volunteer:${(eventId || eventSlug || "unknown").toLowerCase()}:${clientIp}`;

    const limit = checkRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed PIN attempts. Please wait ${limit.retryAfterMinutes} minute(s) before trying again.`,
        },
        { status: 429 }
      );
    }

    if (role === "admin") {
      let isValid = false;
      try {
        isValid = verifyAdminPin(pin);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Admin PIN is not configured.";
        return NextResponse.json({ error: message }, { status: 500 });
      }

      if (!isValid) {
        recordRateLimitFailure(rateKey);
        return NextResponse.json({ error: "Incorrect 6-digit Admin PIN" }, { status: 401 });
      }

      clearRateLimit(rateKey);
      const response = NextResponse.json({
        success: true,
        role: "admin",
        message: "Verified admin access PIN",
      });
      setSessionCookie(response, { role: "admin" });
      return response;
    }

    // Volunteer login: requires event reference, name, and staff code
    if (!eventId && !eventSlug) {
      return NextResponse.json(
        { error: "Event identifier is required for volunteer login." },
        { status: 400 }
      );
    }
    if (!volunteerName?.trim() || !volunteerCode?.trim()) {
      return NextResponse.json(
        { error: "Volunteer name and staff code are required." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured on the server." },
        { status: 500 }
      );
    }

    const supa = createAdminClient();
    const eventQuery = eventId
      ? supa.from("events").select("id, slug, name, volunteer_pin_hash").eq("id", eventId).maybeSingle()
      : supa
          .from("events")
          .select("id, slug, name, volunteer_pin_hash")
          .eq("slug", eventSlug!.trim().toLowerCase())
          .maybeSingle();

    const { data: event, error: eventErr } = await eventQuery;
    if (eventErr) {
      return NextResponse.json({ error: `Failed to look up event: ${eventErr.message}` }, { status: 500 });
    }
    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (!event.volunteer_pin_hash) {
      return NextResponse.json(
        { error: "Volunteer login is disabled for this event." },
        { status: 403 }
      );
    }

    const isValid = verifyVolunteerPin(pin, event.volunteer_pin_hash);
    if (!isValid) {
      recordRateLimitFailure(rateKey);
      return NextResponse.json({ error: "Incorrect 4-digit Volunteer PIN" }, { status: 401 });
    }

    clearRateLimit(rateKey);

    const normalizedCode = volunteerCode.trim().toUpperCase();
    const cleanName = volunteerName.trim();

    const { data: existingVol, error: volLookupErr } = await supa
      .from("volunteers")
      .select("id, event_id, volunteer_code, display_name, is_active")
      .eq("event_id", event.id)
      .eq("volunteer_code", normalizedCode)
      .maybeSingle();

    if (volLookupErr) {
      return NextResponse.json(
        { error: `Failed to look up volunteer: ${volLookupErr.message}` },
        { status: 500 }
      );
    }

    let volunteerRecord: { id: string; volunteer_code: string; display_name: string };

    if (existingVol) {
      if (!existingVol.is_active) {
        return NextResponse.json(
          { error: "This volunteer staff code is deactivated for this event." },
          { status: 403 }
        );
      }
      if (existingVol.display_name !== cleanName) {
        const { data: updatedVol, error: updateErr } = await supa
          .from("volunteers")
          .update({ display_name: cleanName })
          .eq("id", existingVol.id)
          .eq("event_id", event.id)
          .select("id, volunteer_code, display_name")
          .single();
        if (updateErr || !updatedVol) {
          return NextResponse.json(
            { error: `Failed to update volunteer record: ${updateErr?.message || "Unknown error"}` },
            { status: 500 }
          );
        }
        volunteerRecord = updatedVol;
      } else {
        volunteerRecord = {
          id: existingVol.id,
          volunteer_code: existingVol.volunteer_code,
          display_name: existingVol.display_name,
        };
      }
    } else {
      const { data: insertedVol, error: insertErr } = await supa
        .from("volunteers")
        .insert({
          event_id: event.id,
          volunteer_code: normalizedCode,
          display_name: cleanName,
          is_active: true,
        })
        .select("id, volunteer_code, display_name")
        .single();

      if (insertErr || !insertedVol) {
        return NextResponse.json(
          { error: `Failed to register volunteer: ${insertErr?.message || "Unknown error"}` },
          { status: 500 }
        );
      }
      volunteerRecord = insertedVol;
    }

    const volunteerData = {
      id: volunteerRecord.id,
      code: volunteerRecord.volunteer_code,
      name: volunteerRecord.display_name,
    };

    const response = NextResponse.json({
      success: true,
      role: "volunteer",
      eventId: event.id,
      eventSlug: event.slug,
      message: "Verified volunteer event access PIN",
      volunteer: volunteerData,
    });

    setSessionCookie(response, {
      role: "volunteer",
      eventId: event.id,
      volunteerId: volunteerData.id,
      volunteerCode: volunteerData.code,
      volunteerName: volunteerData.name,
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error during PIN verification";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
