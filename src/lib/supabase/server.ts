import { createClient as createSupabaseClient, SupabaseClient } from "@supabase/supabase-js";

function getSupabaseEnv(): { url: string; secretKey: string } {
  const url = (process.env.SUPABASE_URL || "").trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY || "").trim();

  if (!url || !secretKey || url.includes("placeholder-app") || secretKey.includes("placeholder-")) {
    throw new Error(
      "Missing Supabase environment variables: SUPABASE_URL and SUPABASE_SECRET_KEY must be configured on the server."
    );
  }

  return { url, secretKey };
}

export function isSupabaseConfigured(): boolean {
  try {
    getSupabaseEnv();
    return true;
  } catch {
    return false;
  }
}

/**
 * Privileged Server Client - Strictly for server-side trusted operations.
 * RLS is enabled with no public policies, so all DB access goes through here.
 * NEVER import or use in Client Components.
 */
export function createAdminClient(): SupabaseClient {
  const { url, secretKey } = getSupabaseEnv();

  return createSupabaseClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: (input: RequestInfo | URL, init: RequestInit = {}) => {
        return fetch(input, {
          ...init,
          cache: "no-store",
        });
      },
    },
  });
}
