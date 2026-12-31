import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { eventUpdateSchema } from "@/lib/validation/schemas";
import {
  deleteEventPoster,
  uploadEventPoster,
  validateAndReadPosterFile,
} from "@/lib/events/posters";
import { DataStore } from "@/services/data-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true" || value === "1" || value === "on") return true;
    if (value === "false" || value === "0") return false;
  }
  return undefined;
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const event = await DataStore.getAdminEventById(params.id);
    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    const response = NextResponse.json({ success: true, data: event });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  let uploadedPosterPath: string | null = null;

  try {
    const existing = await DataStore.getAdminEventById(params.id);
    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    let rawFields: Record<string, unknown> = {};
    let posterFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawFields = {};
      if (formData.has("name")) rawFields.name = String(formData.get("name") || "");
      if (formData.has("description")) rawFields.description = String(formData.get("description") || "");
      if (formData.has("venue")) rawFields.venue = String(formData.get("venue") || "");
      if (formData.has("event_date")) rawFields.event_date = String(formData.get("event_date") || "");
      if (formData.has("volunteer_pin")) rawFields.volunteer_pin = String(formData.get("volunteer_pin") || "");
      const scoringOpen = parseOptionalBoolean(formData.get("scoring_open"));
      if (scoringOpen !== undefined) rawFields.scoring_open = scoringOpen;
      const resultsPublished = parseOptionalBoolean(formData.get("results_published"));
      if (resultsPublished !== undefined) rawFields.results_published = resultsPublished;

      const maybeFile = formData.get("poster");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        posterFile = maybeFile;
      }
    } else {
      rawFields = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    }

    const parsed = eventUpdateSchema.safeParse(rawFields);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstIssue, details: parsed.error.format() },
        { status: 400 }
      );
    }

    const previousPosterPath = existing.poster_path;

    if (posterFile) {
      const validated = await validateAndReadPosterFile(posterFile);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      uploadedPosterPath = await uploadEventPoster(
        existing.slug,
        validated.buffer,
        validated.contentType,
        validated.ext
      );
    }

    // Empty poster keeps existing value; empty volunteer_pin keeps existing value; slug never changes
    const updated = await DataStore.updateEvent(params.id, {
      ...parsed.data,
      poster_path: uploadedPosterPath ?? undefined,
    });

    // Delete old poster only AFTER the database update succeeds
    if (uploadedPosterPath && previousPosterPath && previousPosterPath !== uploadedPosterPath) {
      await deleteEventPoster(previousPosterPath);
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (err: unknown) {
    if (uploadedPosterPath) {
      await deleteEventPoster(uploadedPosterPath);
    }
    const message = err instanceof Error ? err.message : "Failed to update event";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
