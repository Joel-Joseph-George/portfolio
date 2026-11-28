// Copies the latest Instagram posts into Supabase so the static portfolio
// never depends on Instagram's (expiring) image links.
//
// Accepts two kinds of token:
//  - Instagram Login tokens ("IG…"): graph.instagram.com, expire after 60
//    days, renewed here automatically.
//  - Unified/Facebook Login tokens ("EAA…", e.g. a system-user token that
//    never expires): graph.facebook.com, which needs the Instagram account ID
//    in INSTAGRAM_USER_ID.
import type { SupabaseClient } from "@supabase/supabase-js";

// Kept in sync with packages/shared by hand: Vercel bundles these functions
// separately, so they don't import the workspace package.
const INSTAGRAM_POST_LIMIT = 12;
const MEDIA_BUCKET = "media";
const TABLES = { instagramPosts: "instagram_posts", instagramAuth: "instagram_auth" } as const;

const IG_GRAPH = "https://graph.instagram.com";
const FB_GRAPH = "https://graph.facebook.com/v21.0";
const DAY = 24 * 60 * 60 * 1000;

const isFacebookToken = (token: string) => token.startsWith("EAA");

interface IgMedia {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
  children?: { data: { media_type: string; media_url?: string; thumbnail_url?: string }[] };
}

export interface SyncResult {
  changed: boolean;
  added: number;
  removed: number;
  total: number;
  tokenRefreshed: boolean;
}

async function igFetch<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok || body.error) {
    throw new Error(`Instagram: ${body.error?.message ?? `request failed (${res.status})`}`);
  }
  return body;
}

/** The image to show for a post: a photo, a reel's cover, or a carousel's first image. */
function imageFor(m: IgMedia): string | undefined {
  if (m.media_type === "VIDEO") return m.thumbnail_url;
  if (m.media_type === "CAROUSEL_ALBUM") {
    const first = m.children?.data?.[0];
    return m.media_url ?? (first?.media_type === "VIDEO" ? first.thumbnail_url : first?.media_url);
  }
  return m.media_url;
}

/** Loads the token, renewing it when it's within 20 days of expiring. */
async function getToken(db: SupabaseClient): Promise<{ token: string; refreshed: boolean }> {
  const { data, error } = await db.from(TABLES.instagramAuth).select("access_token, expires_at, updated_at").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Couldn't read the Instagram token: ${error.message}`);

  const token = data?.access_token ?? process.env.INSTAGRAM_ACCESS_TOKEN;
  if (!token) throw new Error("Instagram isn't connected yet. Paste an access token on the CMS Instagram page.");

  // System-user (Facebook) tokens don't expire and can't be refreshed here.
  if (isFacebookToken(token)) {
    if (data?.expires_at) await db.from(TABLES.instagramAuth).update({ expires_at: null }).eq("id", 1);
    return { token, refreshed: false };
  }

  const expiresAt = data?.expires_at ? new Date(data.expires_at).getTime() : 0;
  const updatedAt = data?.updated_at ? new Date(data.updated_at).getTime() : 0;
  // Instagram only allows refreshing tokens that are at least a day old.
  const due = expiresAt - Date.now() < 20 * DAY && Date.now() - updatedAt > DAY;
  if (!due) return { token, refreshed: false };

  const r = await igFetch<{ access_token: string; expires_in: number }>(
    `${IG_GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`,
  );
  const { error: saveError } = await db.from(TABLES.instagramAuth).upsert({
    id: 1,
    access_token: r.access_token,
    expires_at: new Date(Date.now() + r.expires_in * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (saveError) throw new Error(`Couldn't save the renewed token: ${saveError.message}`);
  return { token: r.access_token, refreshed: true };
}

async function recordStatus(db: SupabaseClient, error: string | null) {
  await db.from(TABLES.instagramAuth).update({ last_sync_at: new Date().toISOString(), last_sync_error: error }).eq("id", 1);
}

export async function syncInstagram(db: SupabaseClient): Promise<SyncResult> {
  try {
    const result = await runSync(db);
    await recordStatus(db, null);
    return result;
  } catch (e) {
    await recordStatus(db, (e as Error).message).catch(() => {});
    throw e;
  }
}

async function runSync(db: SupabaseClient): Promise<SyncResult> {
  const { token, refreshed } = await getToken(db);

  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}";
  let mediaUrl: string;
  if (isFacebookToken(token)) {
    const igUserId = process.env.INSTAGRAM_USER_ID;
    if (!igUserId) throw new Error("This token needs INSTAGRAM_USER_ID (your Instagram account ID) set in Vercel.");
    mediaUrl = `${FB_GRAPH}/${encodeURIComponent(igUserId)}/media`;
  } else {
    mediaUrl = `${IG_GRAPH}/me/media`;
  }
  const feed = await igFetch<{ data: IgMedia[] }>(
    `${mediaUrl}?fields=${encodeURIComponent(fields)}&limit=${INSTAGRAM_POST_LIMIT}&access_token=${encodeURIComponent(token)}`,
  );
  const latest = feed.data.filter((m) => imageFor(m)).slice(0, INSTAGRAM_POST_LIMIT);

  const { data: existingRows, error: readError } = await db.from(TABLES.instagramPosts).select("id, image_path, sort_order, caption");
  if (readError) throw new Error(`Couldn't read saved posts: ${readError.message}`);
  const existing = new Map((existingRows ?? []).map((r) => [r.id as string, r]));

  let added = 0;
  const rows = [];
  for (const [i, m] of latest.entries()) {
    const saved = existing.get(m.id);
    let imagePath = saved?.image_path as string | undefined;

    if (!imagePath) {
      // New post: copy its image into our storage.
      const imgRes = await fetch(imageFor(m)!);
      if (!imgRes.ok) throw new Error(`Couldn't download the image for post ${m.id} (${imgRes.status}).`);
      const type = imgRes.headers.get("content-type") ?? "image/jpeg";
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      imagePath = `instagram/${m.id}.${ext}`;
      const { error: upError } = await db.storage
        .from(MEDIA_BUCKET)
        .upload(imagePath, await imgRes.arrayBuffer(), { contentType: type, upsert: true, cacheControl: "31536000" });
      if (upError) throw new Error(`Couldn't store the image for post ${m.id}: ${upError.message}`);
      added++;
    }

    rows.push({
      id: m.id,
      media_type: m.media_type,
      caption: (m.caption ?? "").slice(0, 2000),
      permalink: m.permalink,
      image_path: imagePath,
      taken_at: m.timestamp,
      sort_order: i,
      synced_at: new Date().toISOString(),
    });
  }

  if (rows.length) {
    const { error: upsertError } = await db.from(TABLES.instagramPosts).upsert(rows);
    if (upsertError) throw new Error(`Couldn't save posts: ${upsertError.message}`);
  }

  // Drop posts that fell out of the latest set, and their images.
  const keep = new Set(rows.map((r) => r.id));
  const stale = [...existing.values()].filter((r) => !keep.has(r.id as string));
  if (stale.length) {
    await db.from(TABLES.instagramPosts).delete().in("id", stale.map((r) => r.id as string));
    await db.storage.from(MEDIA_BUCKET).remove(stale.map((r) => r.image_path as string));
  }

  const reordered = rows.some((r) => {
    const old = existing.get(r.id);
    return old && (old.sort_order !== r.sort_order || old.caption !== r.caption);
  });

  return {
    changed: added > 0 || stale.length > 0 || reordered,
    added,
    removed: stale.length,
    total: rows.length,
    tokenRefreshed: refreshed,
  };
}
