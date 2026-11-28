// Helpers shared by the /api functions. Files under api/_lib aren't routes.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const env = (name: string): string | undefined => process.env[name] ?? process.env[`VITE_${name}`];

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * Supabase client with the service role (secret) key. It bypasses row-level
 * security, so it only ever runs here on the server.
 */
export function serviceClient(): SupabaseClient {
  const url = env("SUPABASE_URL");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Returns an error Response unless the request carries a signed-in admin's token. */
export async function requireAdmin(request: Request): Promise<Response | null> {
  const supabaseUrl = env("SUPABASE_URL");
  const anonKey = env("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return json(500, { error: "Add SUPABASE_URL and SUPABASE_ANON_KEY in Vercel." });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "Sign in again, then retry." });

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, authorization: `Bearer ${token}` },
  });
  const user = userRes.ok ? ((await userRes.json()) as { id?: string }) : {};
  if (!user.id) return json(401, { error: "Your session expired. Sign in again." });

  // RLS only lets a user read their own admins row.
  const adminRes = await fetch(`${supabaseUrl}/rest/v1/admins?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`, {
    headers: { apikey: anonKey, authorization: `Bearer ${token}` },
  });
  const rows = adminRes.ok ? ((await adminRes.json()) as unknown[]) : [];
  if (rows.length === 0) return json(403, { error: "This account isn't an admin." });
  return null;
}

/** Triggers a rebuild of the public portfolio. */
export async function triggerDeploy(): Promise<void> {
  const hook = process.env.DEPLOY_HOOK_URL;
  if (!hook) throw new Error("Add DEPLOY_HOOK_URL in Vercel.");
  const res = await fetch(hook, { method: "POST" });
  if (!res.ok) throw new Error(`Vercel didn't accept the deploy (${res.status}).`);
}
