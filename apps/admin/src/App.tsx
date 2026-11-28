import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "./lib/supabase";
import { Toaster, notify } from "./components/Toast";
import { ProfileEditor } from "./sections/ProfileEditor";
import { PhotosEditor } from "./sections/PhotosEditor";
import { InstagramEditor } from "./sections/InstagramEditor";
import { CollectionEditor } from "./sections/CollectionEditor";
import { experienceConfig, projectsConfig, showcaseConfig, stackConfig } from "./sections/collections";

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "projects", label: "Projects" },
  { id: "experience", label: "Experience" },
  { id: "stack", label: "Stack & toolkit" },
  { id: "photos", label: "Photos" },
  { id: "instagram", label: "Instagram" },
  { id: "showcase", label: "Video & design" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

export function App() {
  if (!isConfigured) return <SetupNeeded />;
  return (
    <>
      <AuthGate />
      <Toaster />
    </>
  );
}

function AuthGate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return setIsAdmin(undefined);
    void supabase
      .from("admins")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle()
      .then(({ data }) => setIsAdmin(Boolean(data)));
  }, [session]);

  if (session === undefined) return <div className="center muted">Loading…</div>;
  if (!session) return <Login />;
  if (isAdmin === undefined) return <div className="center muted">Checking access…</div>;
  if (!isAdmin) return <NotAdmin email={session.user.email ?? ""} userId={session.user.id} />;
  return <Shell session={session} />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
  }

  return (
    <main className="center">
      <form className="login" onSubmit={submit}>
        <h1>Portfolio CMS</h1>
        <p className="muted">Sign in to edit your site.</p>
        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <p className="field-error">{error}</p>}
        <button className="btn primary wide" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}

function NotAdmin({ email, userId }: { email: string; userId: string }) {
  return (
    <main className="center">
      <div className="login">
        <h1>No edit access</h1>
        <p className="muted">
          You're signed in as {email}, but this account isn't an admin yet. Run this in the Supabase SQL editor, then reload:
        </p>
        <pre className="code">insert into public.admins (user_id) values ('{userId}');</pre>
        <button className="btn wide" type="button" onClick={() => void supabase.auth.signOut()}>Sign out</button>
      </div>
    </main>
  );
}

function SetupNeeded() {
  return (
    <main className="center">
      <div className="login">
        <h1>Connect Supabase</h1>
        <p className="muted">
          Copy <code>apps/admin/.env.example</code> to <code>apps/admin/.env</code>, fill in <code>VITE_SUPABASE_URL</code> and{" "}
          <code>VITE_SUPABASE_ANON_KEY</code>, then restart the dev server.
        </p>
      </div>
    </main>
  );
}

function Shell({ session }: { session: Session }) {
  const initial = (location.hash.slice(1) as SectionId) || "profile";
  const [section, setSection] = useState<SectionId>(SECTIONS.some((s) => s.id === initial) ? initial : "profile");
  const [publishing, setPublishing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (location.hash !== `#${section}`) history.replaceState(null, "", `#${section}`);
    setMenuOpen(false);
  }, [section]);

  // Follow the address bar too, so links and back/forward switch sections.
  useEffect(() => {
    const onHash = () => {
      const id = location.hash.slice(1);
      if (SECTIONS.some((s) => s.id === id)) setSection(id as SectionId);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  async function publish() {
    setPublishing(true);
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.status === 404) throw new Error("Publishing works once the CMS is deployed on Vercel.");
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? `Publish failed (${res.status}).`);
      notify("Publishing. The live site updates in about a minute.");
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setPublishing(false);
    }
  }

  function toggleTheme() {
    const root = document.documentElement;
    const cur = root.getAttribute("data-theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("cms-theme", next);
    } catch {}
  }

  return (
    <div className="shell">
      <aside className={`sidebar${menuOpen ? " open" : ""}`}>
        <div className="brand">
          <span className="mark">CMS<span>.</span></span>
          <button className="mini menu-btn" type="button" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>☰</button>
        </div>
        <nav aria-label="Sections">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" className={`nav-item${s.id === section ? " active" : ""}`} onClick={() => setSection(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button className="btn primary wide" type="button" onClick={() => void publish()} disabled={publishing}>
            {publishing ? "Publishing…" : "Publish site"}
          </button>
          <p className="hint">Saves go to the database right away. Publish rebuilds the public site.</p>
          <div className="foot-row">
            <span className="muted small ellipsis">{session.user.email}</span>
            <button className="mini" type="button" onClick={toggleTheme} aria-label="Switch colour theme">◐</button>
            <button className="mini" type="button" onClick={() => void supabase.auth.signOut()}>Sign out</button>
          </div>
        </div>
      </aside>
      <main className="content">
        {section === "profile" && <ProfileEditor />}
        {section === "projects" && <CollectionEditor key="projects" config={projectsConfig} />}
        {section === "experience" && <CollectionEditor key="experience" config={experienceConfig} />}
        {section === "stack" && <CollectionEditor key="stack" config={stackConfig} />}
        {section === "photos" && <PhotosEditor />}
        {section === "instagram" && <InstagramEditor session={session} />}
        {section === "showcase" && <CollectionEditor key="showcase" config={showcaseConfig} />}
      </main>
    </div>
  );
}
