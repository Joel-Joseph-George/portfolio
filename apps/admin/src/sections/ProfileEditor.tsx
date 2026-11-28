import { useEffect, useState } from "react";
import { ProfileSchema, TABLES, type Profile } from "@portfolio/shared";
import { publicUrl, removeMedia, supabase, uploadMedia } from "../lib/supabase";
import { compressImage, formatBytes } from "../lib/image";
import { Field, type FieldDef } from "../components/Fields";
import { notify } from "../components/Toast";

const fields: FieldDef[] = [
  { key: "name", label: "Full name", type: "text" },
  { key: "short_name", label: "Short name", type: "text", hint: "Shown in the top-left corner." },
  { key: "role", label: "Role", type: "text" },
  { key: "headline", label: "Headline", type: "textarea", rows: 2, hint: "Wrap one word in *asterisks* to colour it purple." },
  { key: "intro", label: "Intro", type: "textarea", rows: 4, hint: "Use **double asterisks** for bold." },
  { key: "status_text", label: "Status line", type: "text", placeholder: "Open to new roles · remote or Kerala" },
  { key: "open_to_work", label: "Show the green “available” dot", type: "checkbox" },
  { key: "location", label: "Location", type: "text" },
  { key: "timezone", label: "Timezone", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "github_url", label: "GitHub URL", type: "url" },
  { key: "linkedin_url", label: "LinkedIn URL", type: "url" },
  { key: "instagram_url", label: "Instagram (personal)", type: "url", hint: "Shown in the Contact section." },
  { key: "photography_instagram_url", label: "Instagram (photography & video)", type: "url", hint: "Shown under your photos and in Contact." },
  { key: "beyond_intro", label: "“Beyond code” intro", type: "textarea", rows: 3 },
  { key: "contact_heading", label: "Contact heading", type: "text" },
];

export function ProfileEditor() {
  const [saved, setSaved] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase.from(TABLES.profile).select("*").eq("id", 1).maybeSingle();
      if (error) return notify(`Couldn't load profile: ${error.message}`, "error");
      if (!data) return notify("No profile row yet. Run supabase/seed.sql first.", "error");
      setSaved(data as Profile);
      setDraft(data as Profile);
    })();
  }, []);

  if (!draft) return <section className="editor"><p className="muted">Loading…</p></section>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  async function persist(next: Profile, message: string) {
    const clean = { ...next, github_url: next.github_url || null, linkedin_url: next.linkedin_url || null, instagram_url: next.instagram_url || null, photography_instagram_url: next.photography_instagram_url || null };
    const parsed = ProfileSchema.safeParse(clean);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      notify("Fix the highlighted fields first.", "error");
      return false;
    }
    const { data, error } = await supabase.from(TABLES.profile).update(parsed.data).eq("id", 1).select().single();
    if (error) {
      notify(`Save failed: ${error.message}`, "error");
      return false;
    }
    setSaved(data as Profile);
    setDraft(data as Profile);
    setErrors({});
    notify(message);
    return true;
  }

  async function uploadPortrait(file: File) {
    setBusy("portrait");
    try {
      // The desktop hero shows the portrait ~700px tall; 2000px keeps it sharp on 2× (Retina) screens.
      const img = await compressImage(file, 2000, 0.9);
      const path = `profile/portrait-${Date.now()}.webp`;
      await uploadMedia(path, img.blob, "image/webp");
      const old = draft!.portrait_path;
      if (await persist({ ...draft!, portrait_path: path }, `Portrait uploaded (${formatBytes(img.blob.size)}).`) && old) {
        await removeMedia([old]).catch(() => {});
      }
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function uploadCv(file: File) {
    if (file.type !== "application/pdf") return notify("The CV must be a PDF.", "error");
    setBusy("cv");
    try {
      const path = `profile/cv-${Date.now()}.pdf`;
      await uploadMedia(path, file, "application/pdf");
      const old = draft!.cv_path;
      if (await persist({ ...draft!, cv_path: path }, "CV uploaded.") && old) await removeMedia([old]).catch(() => {});
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  const MAX_SLIDES = 4;
  const slides = draft.hero_paths ?? [];

  async function addSlides(files: FileList) {
    const room = MAX_SLIDES - slides.length;
    const picked = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (picked.length === 0) return notify(room === 0 ? "The slideshow already has 4 photos. Remove one first." : "Pick image files.", "error");
    if (files.length > room) notify(`Only ${room} more photo${room === 1 ? "" : "s"} fit; the rest were skipped.`, "error");
    setBusy("slides");
    const uploaded: string[] = [];
    try {
      for (const [i, file] of picked.entries()) {
        const img = await compressImage(file, 2000, 0.9);
        const path = `profile/hero-${Date.now()}-${i}.webp`;
        await uploadMedia(path, img.blob, "image/webp");
        uploaded.push(path);
      }
      const ok = await persist({ ...draft!, hero_paths: [...slides, ...uploaded] }, `Added ${uploaded.length} slideshow photo${uploaded.length === 1 ? "" : "s"}.`);
      if (!ok) await removeMedia(uploaded).catch(() => {});
    } catch (e) {
      notify((e as Error).message, "error");
      await removeMedia(uploaded).catch(() => {});
    } finally {
      setBusy(null);
    }
  }

  async function removeSlide(path: string) {
    setBusy("slides");
    if (await persist({ ...draft!, hero_paths: slides.filter((p) => p !== path) }, "Photo removed from the slideshow.")) {
      await removeMedia([path]).catch(() => {});
    }
    setBusy(null);
  }

  async function moveSlide(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= slides.length) return;
    const next = [...slides];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setBusy("slides");
    await persist({ ...draft!, hero_paths: next }, "Slideshow order saved.");
    setBusy(null);
  }

  const portrait = publicUrl(draft.portrait_path);
  const cv = publicUrl(draft.cv_path);

  return (
    <section className="editor">
      <header className="editor-head">
        <div>
          <h1>Profile</h1>
          <p className="muted">Your name, intro, contact details, photos and CV.</p>
        </div>
      </header>

      <div className="media-row">
        <div className="media-card">
          <span className="label">Profile picture</span>
          <div className="avatar">{portrait ? <img src={portrait} alt="Current profile picture" /> : <span>No photo</span>}</div>
          <label className="btn small">
            {busy === "portrait" ? "Uploading…" : portrait ? "Replace picture" : "Upload picture"}
            <input type="file" accept="image/*" hidden disabled={busy !== null} onChange={(e) => e.target.files?.[0] && void uploadPortrait(e.target.files[0])} />
          </label>
          <p className="hint">The small round photo on phones, like a LinkedIn picture. A face-centred crop works best.</p>
        </div>
        <div className="media-card">
          <span className="label">CV</span>
          <div className="doc">{cv ? <a href={cv} target="_blank" rel="noopener">View current CV ↗</a> : <span>No CV uploaded</span>}</div>
          <label className="btn small">
            {busy === "cv" ? "Uploading…" : cv ? "Replace CV" : "Upload CV (PDF)"}
            <input type="file" accept="application/pdf" hidden disabled={busy !== null} onChange={(e) => e.target.files?.[0] && void uploadCv(e.target.files[0])} />
          </label>
          <p className="hint">Shown as “Download CV” on the site.</p>
        </div>
      </div>

      <div className="media-card slideshow">
        <div className="slideshow-head">
          <div>
            <span className="label">Hero slideshow</span>
            <p className="hint">2–4 upright photos that crossfade on tablet and desktop. Without any, the profile picture is used.</p>
          </div>
          <label className={`btn small${slides.length >= MAX_SLIDES ? " disabled" : ""}`}>
            {busy === "slides" ? "Working…" : `Add photos (${slides.length}/${MAX_SLIDES})`}
            <input type="file" accept="image/*" multiple hidden disabled={busy !== null || slides.length >= MAX_SLIDES} onChange={(e) => { if (e.target.files) void addSlides(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
        {slides.length > 0 && (
          <div className="slide-grid">
            {slides.map((path, i) => (
              <figure key={path} className="slide-thumb">
                <img src={publicUrl(path) ?? ""} alt={`Slideshow photo ${i + 1}`} />
                <figcaption>
                  <span className="muted small">{i + 1}</span>
                  <span className="spacer" />
                  <button type="button" className="mini" aria-label="Move earlier" disabled={i === 0 || busy !== null} onClick={() => void moveSlide(i, -1)}>←</button>
                  <button type="button" className="mini" aria-label="Move later" disabled={i === slides.length - 1 || busy !== null} onClick={() => void moveSlide(i, 1)}>→</button>
                  <button type="button" className="mini danger" aria-label="Remove photo" disabled={busy !== null} onClick={() => void removeSlide(path)}>Remove</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>

      <form
        className="form-pane solo"
        onSubmit={(e) => {
          e.preventDefault();
          void persist(draft, "Profile saved. Publish to update the live site.");
        }}
      >
        <div className="form-grid">
          {fields.map((f) => (
            <Field
              key={f.key}
              def={f}
              idPrefix="profile"
              value={draft[f.key as keyof Profile]}
              error={errors[f.key]}
              onChange={(v) => setDraft({ ...draft, [f.key]: v })}
            />
          ))}
        </div>
        <div className="form-actions">
          <button className="btn primary" type="submit" disabled={!dirty}>Save changes</button>
          {dirty && <button type="button" className="btn ghost" onClick={() => setDraft(saved)}>Discard</button>}
        </div>
      </form>
    </section>
  );
}
