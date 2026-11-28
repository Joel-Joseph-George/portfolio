import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET } from "@portfolio/shared";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anonKey);

/**
 * The browser talks to Supabase directly with the public anon key.
 * Row-level security (supabase/migrations/0001_init.sql) is what stops
 * anyone but an admin from writing.
 */
export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, anonKey!)
  : (null as unknown as SupabaseClient);

export function publicUrl(path: string | null | undefined): string | null {
  if (!path || !url) return null;
  return `${url}/storage/v1/object/public/${MEDIA_BUCKET}/${path}`;
}

export async function uploadMedia(path: string, file: Blob, contentType: string): Promise<string> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    contentType,
    upsert: true,
    cacheControl: "31536000",
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

export async function removeMedia(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(paths);
  if (error) throw new Error(`Couldn't delete file: ${error.message}`);
}
