import { useCallback, useEffect, useMemo, useState } from "react";
import type { ZodTypeAny } from "zod";
import { supabase } from "../lib/supabase";
import { Field, type FieldDef } from "../components/Fields";
import { notify } from "../components/Toast";

type Row = Record<string, unknown> & { id: string; sort_order?: number };

export interface CollectionConfig {
  table: string;
  title: string;
  description: string;
  schema: ZodTypeAny;
  fields: FieldDef[];
  newItem: () => Omit<Row, "id" | "sort_order">;
  /** Builds the id for a new row. Defaults to a random UUID. */
  makeId?: (draft: Row) => string;
  label: (row: Row) => string;
  meta?: (row: Row) => string;
}

export function CollectionEditor({ config }: { config: CollectionConfig }) {
  const { table, schema, fields } = config;
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Row | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from(table).select("*").order("sort_order", { ascending: true });
    setLoading(false);
    if (error) return notify(`Couldn't load ${config.title.toLowerCase()}: ${error.message}`, "error");
    setItems((data ?? []) as Row[]);
  }, [table, config.title]);

  useEffect(() => void load(), [load]);

  const original = useMemo(() => items.find((i) => i.id === selected) ?? null, [items, selected]);
  const dirty = isNew || (draft !== null && JSON.stringify(draft) !== JSON.stringify(original));

  function pick(row: Row) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setSelected(row.id);
    setDraft(structuredClone(row));
    setIsNew(false);
    setErrors({});
    setConfirmDelete(false);
  }

  function create() {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    const sort = items.length ? Math.max(...items.map((i) => i.sort_order ?? 0)) + 1 : 0;
    const row = { id: "", sort_order: sort, ...config.newItem() } as Row;
    setSelected(null);
    setDraft(row);
    setIsNew(true);
    setErrors({});
  }

  async function save() {
    if (!draft) return;
    const candidate = { ...draft, id: draft.id || (config.makeId?.(draft) ?? crypto.randomUUID()) };
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        errs[key] ??= issue.message;
      }
      setErrors(errs);
      return notify("Fix the highlighted fields first.", "error");
    }
    setSaving(true);
    const { data, error } = await supabase.from(table).upsert(parsed.data).select().single();
    setSaving(false);
    if (error) return notify(`Save failed: ${error.message}`, "error");
    const saved = data as Row;
    setItems((xs) => (isNew ? [...xs, saved] : xs.map((x) => (x.id === saved.id ? saved : x))));
    setSelected(saved.id);
    setDraft(structuredClone(saved));
    setIsNew(false);
    setErrors({});
    notify("Saved. Publish to update the live site.");
  }

  async function remove() {
    if (!original) return;
    const { error } = await supabase.from(table).delete().eq("id", original.id);
    if (error) return notify(`Delete failed: ${error.message}`, "error");
    setItems((xs) => xs.filter((x) => x.id !== original.id));
    setSelected(null);
    setDraft(null);
    setConfirmDelete(false);
    notify("Deleted.");
  }

  async function move(row: Row, d: -1 | 1) {
    const i = items.findIndex((x) => x.id === row.id);
    const j = i + d;
    const other = items[j];
    if (!other) return;
    const a = row.sort_order ?? i;
    const b = other.sort_order ?? j;
    // Swap positions; if both had the same order value, separate them.
    const [na, nb] = a === b ? [j, i] : [b, a];
    const next = [...items];
    next[i] = { ...other, sort_order: nb };
    next[j] = { ...row, sort_order: na };
    setItems(next);
    const results = await Promise.all([
      supabase.from(table).update({ sort_order: na }).eq("id", row.id),
      supabase.from(table).update({ sort_order: nb }).eq("id", other.id),
    ]);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      notify(`Reorder failed: ${failed.error.message}`, "error");
      void load();
    }
  }

  return (
    <section className="editor">
      <header className="editor-head">
        <div>
          <h1>{config.title}</h1>
          <p className="muted">{config.description}</p>
        </div>
        <button className="btn" type="button" onClick={create}>+ New</button>
      </header>

      <div className="split">
        <ul className="item-list" aria-label={config.title}>
          {loading && <li className="muted pad">Loading…</li>}
          {!loading && items.length === 0 && <li className="muted pad">Nothing here yet. Use “+ New” to add the first one.</li>}
          {items.map((row, i) => (
            <li key={row.id} className={row.id === selected ? "active" : ""}>
              <button type="button" className="item" onClick={() => pick(row)}>
                <span className="item-title">
                  {config.label(row)}
                  {row.published === false && <span className="pill draft">Draft</span>}
                </span>
                {config.meta && <span className="item-meta">{config.meta(row)}</span>}
              </button>
              <span className="row-actions">
                <button type="button" className="mini" aria-label="Move up" disabled={i === 0} onClick={() => move(row, -1)}>↑</button>
                <button type="button" className="mini" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(row, 1)}>↓</button>
              </span>
            </li>
          ))}
        </ul>

        <div className="form-pane">
          {!draft ? (
            <div className="empty">Pick an item on the left to edit it.</div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="form-grid">
                {fields.map((f) => (
                  <Field
                    key={f.key}
                    def={f}
                    idPrefix={`${table}-${draft.id || "new"}`}
                    value={draft[f.key]}
                    error={errors[f.key]}
                    onChange={(v) => setDraft({ ...draft, [f.key]: v })}
                  />
                ))}
              </div>
              <div className="form-actions">
                <button className="btn primary" type="submit" disabled={saving || !dirty}>
                  {saving ? "Saving…" : isNew ? "Create" : "Save changes"}
                </button>
                {dirty && !isNew && (
                  <button type="button" className="btn ghost" onClick={() => original && setDraft(structuredClone(original))}>Discard</button>
                )}
                <span className="spacer" />
                {!isNew && original &&
                  (confirmDelete ? (
                    <>
                      <span className="muted small">Delete permanently?</span>
                      <button type="button" className="btn danger" onClick={() => void remove()}>Yes, delete</button>
                      <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>Delete</button>
                  ))}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
