import crypto from "crypto";
import { createAdminClient } from "../supabase/server";

export const POSTER_BUCKET = "event-posters";
export const MAX_POSTER_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function hasMatchingMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function getPosterPublicUrl(posterPath: string | null | undefined): string | null {
  if (!posterPath) return null;
  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  if (!supabaseUrl) return null;
  return `${supabaseUrl}/storage/v1/object/public/${POSTER_BUCKET}/${posterPath}`;
}

export async function validateAndReadPosterFile(
  file: File
): Promise<{ ok: true; buffer: Buffer; contentType: string; ext: string } | { ok: false; error: string }> {
  const contentType = (file.type || "").toLowerCase();
  const ext = ALLOWED_TYPES[contentType];
  if (!ext) {
    return {
      ok: false,
      error: "Poster must be a JPG, PNG, or WebP image.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: "Poster file is empty.",
    };
  }

  if (file.size > MAX_POSTER_SIZE_BYTES) {
    return {
      ok: false,
      error: "Poster file must be 2 MB or smaller.",
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasMatchingMagicBytes(buffer, contentType)) {
    return {
      ok: false,
      error: "Uploaded file contents do not match a valid JPG, PNG, or WebP image.",
    };
  }

  return { ok: true, buffer, contentType, ext };
}

export async function uploadEventPoster(
  eventSlug: string,
  buffer: Buffer,
  contentType: string,
  ext: string
): Promise<string> {
  const supa = createAdminClient();
  const filename = `${eventSlug}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

  const { error } = await supa.storage.from(POSTER_BUCKET).upload(filename, buffer, {
    contentType,
    cacheControl: "3600",
    upsert: false,
  });

  if (error) {
    throw new Error(`Failed to upload event poster: ${error.message}`);
  }

  return filename;
}

export async function deleteEventPoster(posterPath: string | null | undefined): Promise<void> {
  if (!posterPath) return;
  try {
    const supa = createAdminClient();
    const { error } = await supa.storage.from(POSTER_BUCKET).remove([posterPath]);
    if (error) {
      console.warn(`Failed to delete old poster "${posterPath}":`, error.message);
    }
  } catch (err) {
    console.warn(`Failed to delete old poster "${posterPath}":`, err);
  }
}
