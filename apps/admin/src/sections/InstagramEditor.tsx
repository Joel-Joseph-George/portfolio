import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { TABLES, type InstagramPost } from "@portfolio/shared";
import { publicUrl, supabase } from "../lib/supabase";
import { notify } from "../components/Toast";

interface Status {
  connected: boolean;
  expires_at: string | null;
  last_sync_at: string | null;
  last_sync_error: string | null;
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "never";

const daysLeft = (iso: string | null) => (iso ? Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000) : null);

export function InstagramEditor({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [posts, setPosts] = useState<InstagramPost[]>([]);
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([
      supabase.rpc("instagram_status"),
      supabase.from(TABLES.instagramPosts).select("*").order("sort_order"),
    ]);
    if (s.error) {
      notify(
        s.error.message.includes("instagram_status")
          ? "Run supabase/migrations/0005_instagram.sql in Supabase first."
          : `Couldn't load the Instagram status: ${s.error.message}`,
        "error",
      );
    } else {
      setStatus((s.data as Status[])[0] ?? null);
    }
    if (!p.error) setPosts((p.data ?? []) as InstagramPost[]);
  }, []);

  useEffect(() => void load(), [load]);

  async function saveToken(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc("set_instagram_token", { token });
    setSaving(false);
    if (error) return notify(error.message, "error");
    setToken("");
    notify("Instagram connected. Press Sync now to pull your posts.");
    void load();
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const res = await fetch("/api/instagram-sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.status === 404) throw new Error("Sync runs on Vercel. It works once the CMS is deployed.");
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        added?: number;
        removed?: number;
        total?: number;
        deployed?: boolean;
      };
      if (!res.ok) throw new Error(body.error ?? `Sync failed (${res.status}).`);
      const parts = [`${body.total} posts`, body.added ? `${body.added} new` : "", body.removed ? `${body.removed} removed` : ""].filter(Boolean);
      notify(`Synced: ${parts.join(", ")}.${body.deployed ? " The site is rebuilding." : body.added || body.removed ? "" : " Nothing changed."}`);
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setSyncing(false);
      void load();
    }
  }

  const left = daysLeft(status?.expires_at ?? null);

  return (
    <section className="editor">
      <header className="editor-head">
        <div>
          <h1>Instagram</h1>
          <p className="muted">
            Your latest posts from the photography account appear on the site automatically. A daily job pulls new posts, renews the
            connection and rebuilds the site when something changed.
          </p>
        </div>
        <button className="btn primary" type="button" onClick={() => void syncNow()} disabled={syncing || !status?.connected}>
          {syncing ? "Syncing…" : "Sync now"}
        </button>
      </header>

      <div className="media-row">
        <div className="media-card">
          <span className="label">Connection</span>
          {status === null ? (
            <p className="muted small">Loading…</p>
          ) : status.connected ? (
            <dl className="status-list">
              <div><dt>Status</dt><dd className={status.last_sync_error ? "bad" : "good"}>{status.last_sync_error ? "Last sync failed" : "Connected"}</dd></div>
              <div><dt>Last sync</dt><dd>{fmt(status.last_sync_at)}</dd></div>
              <div><dt>Token expires</dt><dd>{status.expires_at ? `${fmt(status.expires_at)} (${left} days, renewed automatically)` : "Never"}</dd></div>
            </dl>
          ) : (
            <p className="muted small">Not connected yet. Follow the steps and paste your token below.</p>
          )}
          {status?.last_sync_error && <p className="field-error">{status.last_sync_error}</p>}
        </div>

        <form className="media-card" onSubmit={saveToken}>
          <label className="label" htmlFor="ig-token">{status?.connected ? "Replace access token" : "Access token"}</label>
          <input
            id="ig-token"
            className="token-input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste the token from Meta"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <button className="btn small" type="submit" disabled={saving || token.trim().length < 20}>
            {saving ? "Saving…" : "Save token"}
          </button>
          <p className="hint">Stored in a locked table only the server can read. It's never shown again here.</p>
        </form>
      </div>

      <details className="setup">
        <summary>How to get an access token (one time, about 15 minutes)</summary>
        <ol>
          <li>In the Instagram app, open your photography account → Settings → <b>Account type and tools</b> → switch to a <b>Creator</b> account. It's free and you can switch back.</li>
          <li>Go to <b>developers.facebook.com</b> → My Apps → <b>Create app</b>. Pick the use case for managing content on Instagram, then finish creating the app.</li>
          <li>In the app, open <b>Instagram → API setup with Instagram login</b>. Under “Generate access tokens”, click <b>Add account</b> and sign in with the photography account.</li>
          <li>If Instagram asks, accept the tester invite: Instagram app → Settings → Website permissions → Apps and websites → Tester invites.</li>
          <li>Click <b>Generate token</b> next to the account, copy it, paste it above and press <b>Save token</b>. Then press <b>Sync now</b>.</li>
        </ol>
      </details>

      <div>
        <h2 className="sub-head">On the site now ({posts.length})</h2>
        {posts.length === 0 ? (
          <p className="muted">No posts synced yet.</p>
        ) : (
          <div className="ig-grid">
            {posts.map((p) => (
              <a key={p.id} className="ig-thumb" href={p.permalink} target="_blank" rel="noopener" title={p.caption}>
                <img src={publicUrl(p.image_path) ?? ""} alt={p.caption.slice(0, 80) || "Instagram post"} loading="lazy" />
                {p.media_type !== "IMAGE" && <span className="ig-badge">{p.media_type === "VIDEO" ? "▶ Reel" : "▦ Album"}</span>}
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
