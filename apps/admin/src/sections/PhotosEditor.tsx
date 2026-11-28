import { useCallback, useEffect, useState } from "react";
import { PhotoLayout, PhotoSchema, TABLES, type Photo } from "@portfolio/shared";
import { publicUrl, removeMedia, supabase, uploadMedia } from "../lib/supabase";
import { compressImage, formatBytes } from "../lib/image";
import { notify } from "../components/Toast";

export function PhotosEditor() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from(TABLES.photos).select("*").order("sort_order");
    setLoading(false);
    if (error) return notify(`Couldn't load photos: ${error.message}`, "error");
    setPhotos((data ?? []) as Photo[]);
  }, []);
  useEffect(() => void load(), [load]);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) return notify("Pick image files (JPG, PNG, HEIC, WebP).", "error");
    let order = photos.length ? Math.max(...photos.map((p) => p.sort_order)) + 1 : 0;
    let savedBytes = 0;
    let uploaded = 0;
    for (const [i, file] of list.entries()) {
      setProgress(`Compressing and uploading ${i + 1} of ${list.length}…`);
      try {
        const img = await compressImage(file, 2400, 0.86);
        const id = crypto.randomUUID();
        const path = `photos/${id}.webp`;
        await uploadMedia(path, img.blob, "image/webp");
        const row = PhotoSchema.parse({
          id,
          storage_path: path,
          caption: "",
          alt: "",
          width: img.width,
          height: img.height,
          layout: img.height > img.width * 1.2 ? "tall" : img.width > img.height * 1.6 ? "wide" : "normal",
          sort_order: order++,
          published: true,
        });
        const { error } = await supabase.from(TABLES.photos).insert(row);
        if (error) {
          await removeMedia([path]).catch(() => {});
          throw new Error(error.message);
        }
        savedBytes += Math.max(0, file.size - img.blob.size);
        uploaded++;
        setPhotos((xs) => [...xs, row]);
      } catch (e) {
        notify(`${file.name}: ${(e as Error).message}`, "error");
      }
    }
    setProgress(null);
    if (uploaded) notify(`Uploaded ${uploaded} photo${uploaded > 1 ? "s" : ""}, saved ${formatBytes(savedBytes)} by compressing.`);
  }

  async function patch(p: Photo, changes: Partial<Photo>) {
    const next = { ...p, ...changes };
    setPhotos((xs) => xs.map((x) => (x.id === p.id ? next : x)));
    const { error } = await supabase.from(TABLES.photos).update(changes).eq("id", p.id);
    if (error) {
      notify(`Save failed: ${error.message}`, "error");
      void load();
    }
  }

  async function remove(p: Photo) {
    const { error } = await supabase.from(TABLES.photos).delete().eq("id", p.id);
    if (error) return notify(`Delete failed: ${error.message}`, "error");
    await removeMedia([p.storage_path]).catch((e) => notify((e as Error).message, "error"));
    setPhotos((xs) => xs.filter((x) => x.id !== p.id));
    setConfirmId(null);
    notify("Photo deleted.");
  }

  async function move(i: number, d: -1 | 1) {
    const a = photos[i];
    const b = photos[i + d];
    if (!a || !b) return;
    const next = [...photos];
    next[i] = { ...b, sort_order: a.sort_order };
    next[i + d] = { ...a, sort_order: b.sort_order };
    setPhotos(next);
    await Promise.all([
      supabase.from(TABLES.photos).update({ sort_order: b.sort_order }).eq("id", a.id),
      supabase.from(TABLES.photos).update({ sort_order: a.sort_order }).eq("id", b.id),
    ]);
  }

  const photoCount = photos.length;

  return (
    <section className="editor">
      <header className="editor-head">
        <div>
          <h1>Photos</h1>
          <p className="muted">Images are resized to 2400px and converted to WebP in your browser before upload. Captions save when you leave the field.</p>
        </div>
      </header>

      <label
        className={`dropzone${dragOver ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void upload(e.dataTransfer.files);
        }}
      >
        <input type="file" accept="image/*" multiple hidden disabled={progress !== null} onChange={(e) => e.target.files && void upload(e.target.files)} />
        <strong>{progress ?? "Drop photos here or click to choose"}</strong>
        <span className="muted small">{photoCount} photo{photoCount === 1 ? "" : "s"} in the gallery</span>
      </label>

      {loading ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <figure key={p.id} className={`photo-card${p.published ? "" : " is-draft"}`}>
              <img src={publicUrl(p.storage_path) ?? ""} alt={p.alt || p.caption || ""} loading="lazy" />
              <figcaption>
                <input
                  id={`cap-${p.id}`}
                  aria-label="Caption"
                  placeholder="Caption, e.g. Alappuzha"
                  defaultValue={p.caption}
                  onBlur={(e) => e.target.value !== p.caption && void patch(p, { caption: e.target.value })}
                />
                <input
                  id={`alt-${p.id}`}
                  aria-label="Description for screen readers"
                  placeholder="Describe the photo (for screen readers)"
                  defaultValue={p.alt}
                  onBlur={(e) => e.target.value !== p.alt && void patch(p, { alt: e.target.value })}
                />
                <div className="photo-actions">
                  <select id={`layout-${p.id}`} aria-label="Size in grid" value={p.layout} onChange={(e) => void patch(p, { layout: e.target.value as Photo["layout"] })}>
                    {PhotoLayout.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                  <label className="tiny-check">
                    <input type="checkbox" checked={p.published} onChange={(e) => void patch(p, { published: e.target.checked })} />
                    Shown
                  </label>
                  <span className="spacer" />
                  <button type="button" className="mini" aria-label="Move earlier" disabled={i === 0} onClick={() => void move(i, -1)}>←</button>
                  <button type="button" className="mini" aria-label="Move later" disabled={i === photos.length - 1} onClick={() => void move(i, 1)}>→</button>
                  {confirmId === p.id ? (
                    <button type="button" className="mini danger" onClick={() => void remove(p)}>Confirm</button>
                  ) : (
                    <button type="button" className="mini" aria-label="Delete photo" onClick={() => setConfirmId(p.id)}>🗑</button>
                  )}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
