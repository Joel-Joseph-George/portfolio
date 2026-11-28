import { createClient } from "@supabase/supabase-js";
import {
  MEDIA_BUCKET,
  SiteContentSchema,
  TABLES,
  seedContent,
  type SiteContent,
} from "@portfolio/shared";

const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;

export const contentSource: "supabase" | "seed" = url && anonKey ? "supabase" : "seed";

let cached: Promise<SiteContent> | undefined;

/**
 * Loads all site content once per production build. In dev it reloads on
 * every request so CMS edits show up on refresh. A failed load is never
 * cached, so fixing the cause and refreshing is enough.
 */
export function getContent(): Promise<SiteContent> {
  if (!import.meta.env.PROD) return load();
  cached ??= load().catch((err) => {
    cached = undefined;
    throw err;
  });
  return cached;
}

async function load(): Promise<SiteContent> {
  if (!url || !anonKey) {
    console.warn("[content] Supabase env not set, building from seed content.");
    // Same rule as the database queries: unpublished items stay hidden.
    const c = SiteContentSchema.parse(seedContent);
    return {
      ...c,
      projects: c.projects.filter((x) => x.published),
      experience: c.experience.filter((x) => x.published),
      photos: c.photos.filter((x) => x.published),
      showcase: c.showcase.filter((x) => x.published),
    };
  }

  const db = createClient(url, anonKey, { auth: { persistSession: false } });
  const ordered = (table: string) => db.from(table).select("*").order("sort_order", { ascending: true });

  const [profile, projects, experience, skillGroups, photos, showcase, instagram] = await Promise.all([
    db.from(TABLES.profile).select("*").eq("id", 1).single(),
    ordered(TABLES.projects).eq("published", true),
    ordered(TABLES.experience).eq("published", true),
    ordered(TABLES.skillGroups),
    ordered(TABLES.photos).eq("published", true),
    ordered(TABLES.showcase).eq("published", true),
    ordered(TABLES.instagramPosts),
  ]);

  for (const [name, res] of Object.entries({ profile, projects, experience, skillGroups, photos, showcase })) {
    if (res.error) throw new Error(`[content] Failed to load ${name}: ${res.error.message}`);
  }

  // The Instagram feed is optional: if its table isn't set up yet, build without it.
  let instagramPosts: unknown[] = instagram.data ?? [];
  if (instagram.error) {
    console.warn(`[content] Instagram feed skipped: ${instagram.error.message}`);
    instagramPosts = [];
  }

  // Parsing here means a bad row fails the build instead of shipping a broken page.
  return SiteContentSchema.parse({
    profile: profile.data,
    projects: projects.data,
    experience: experience.data,
    skillGroups: skillGroups.data,
    photos: photos.data,
    showcase: showcase.data,
    instagram: instagramPosts,
  });
}

/** Public URL for a file in the media bucket. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (!url) return null;
  return `${url}/storage/v1/object/public/${MEDIA_BUCKET}/${path.replace(/^\/+/, "")}`;
}

/** "@handle" from an Instagram URL, or null if it can't be read. */
export function instagramHandle(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  return m ? `@${m[1]}` : null;
}

const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * Tiny inline formatter for CMS text: **bold** and *emphasis* only.
 * Everything else is escaped, so CMS content can't inject HTML.
 */
export function inline(text: string): string {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>");
}
