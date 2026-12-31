import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { eventCreateSchema } from "@/lib/validation/schemas";
import { generateUniqueSlug } from "@/lib/events/slug";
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

export async function GET(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const events = await DataStore.getAdminEvents();
    const response = NextResponse.json({ success: true, data: events });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load events";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  let uploadedPosterPath: string | null = null;

  try {
    const contentType = req.headers.get("content-type") || "";
    let rawFields: Record<string, unknown> = {};
    let posterFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawFields = {
        name: String(formData.get("name") || ""),
        description: formData.has("description") ? String(formData.get("description") || "") : undefined,
        venue: formData.has("venue") ? String(formData.get("venue") || "") : undefined,
        event_date: formData.has("event_date") ? String(formData.get("event_date") || "") : undefined,
        volunteer_pin: formData.has("volunteer_pin") ? String(formData.get("volunteer_pin") || "") : undefined,
        scoring_open: parseOptionalBoolean(formData.get("scoring_open")),
        results_published: parseOptionalBoolean(formData.get("results_published")),
      };
      const maybeFile = formData.get("poster");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        posterFile = maybeFile;
      }
    } else {
      rawFields = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    }

    const parsed = eventCreateSchema.safeParse(rawFields);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstIssue, details: parsed.error.format() },
        { status: 400 }
      );
    }

    const slug = await generateUniqueSlug(parsed.data.name);

    if (posterFile) {
      const validated = await validateAndReadPosterFile(posterFile);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      uploadedPosterPath = await uploadEventPoster(
        slug,
        validated.buffer,
        validated.contentType,
        validated.ext
      );
    }

    const created = await DataStore.createEvent({
      ...parsed.data,
      slug,
      poster_path: uploadedPosterPath,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: unknown) {
    if (uploadedPosterPath) {
      await deleteEventPoster(uploadedPosterPath);
    }
    const message = err instanceof Error ? err.message : "Failed to create event";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
