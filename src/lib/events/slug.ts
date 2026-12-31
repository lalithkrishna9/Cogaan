import { createAdminClient } from "../supabase/server";

/**
 * Generates a URL-safe slug matching schema.sql: ^[a-z0-9]+(-[a-z0-9]+)*$
 */
export function slugifyEventName(name: string): string {
  const base = (name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  return base || "event";
}

/**
 * Generates a unique event slug by appending -2, -3, ... if already taken.
 */
export async function generateUniqueSlug(name: string): Promise<string> {
  const supa = createAdminClient();
  const base = slugifyEventName(name);

  let candidate = base;
  let suffix = 2;

  while (true) {
    const { data, error } = await supa
      .from("events")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to check slug uniqueness: ${error.message}`);
    }

    if (!data) {
      return candidate;
    }

    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}
