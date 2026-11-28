import { useEffect, useState, type ReactNode } from "react";

/** Declarative field config used by the generic editors. */
export type FieldDef =
  | { key: string; label: string; type: "text" | "url" | "email"; hint?: string; placeholder?: string }
  | { key: string; label: string; type: "textarea"; hint?: string; rows?: number }
  | { key: string; label: string; type: "number"; hint?: string }
  | { key: string; label: string; type: "checkbox"; hint?: string }
  | { key: string; label: string; type: "select"; options: readonly string[]; hint?: string }
  | { key: string; label: string; type: "tags"; hint?: string; placeholder?: string }
  | {
      key: string;
      label: string;
      type: "rows";
      hint?: string;
      columns: { key: string; label: string; placeholder?: string; width?: string }[];
    };

type Row = Record<string, unknown>;

interface FieldProps {
  def: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  idPrefix: string;
  error?: string;
}

function Wrap({ id, label, hint, error, wide, children }: { id: string; label: string; hint?: string; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`field${wide ? " wide" : ""}${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function Field({ def, value, onChange, idPrefix, error }: FieldProps) {
  const id = `${idPrefix}-${def.key}`;
  switch (def.type) {
    case "text":
    case "url":
    case "email":
      return (
        <Wrap id={id} label={def.label} hint={def.hint} error={error}>
          <input id={id} type={def.type} value={(value as string) ?? ""} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} />
        </Wrap>
      );
    case "textarea":
      return (
        <Wrap id={id} label={def.label} hint={def.hint} error={error}>
          <textarea id={id} rows={def.rows ?? 4} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
        </Wrap>
      );
    case "number":
      return (
        <Wrap id={id} label={def.label} hint={def.hint} error={error}>
          <input id={id} type="number" value={(value as number) ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
        </Wrap>
      );
    case "checkbox":
      return (
        <div className="field check">
          <label htmlFor={id}>
            <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
            {def.label}
          </label>
          {def.hint && <p className="hint">{def.hint}</p>}
        </div>
      );
    case "select":
      return (
        <Wrap id={id} label={def.label} hint={def.hint} error={error}>
          <select id={id} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
            {def.options.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </Wrap>
      );
    case "tags":
      return (
        <Wrap id={id} label={def.label} hint={def.hint ?? "Separate with commas"} error={error} wide>
          <TagsInput id={id} placeholder={def.placeholder} value={value} onChange={onChange} />
        </Wrap>
      );
    case "rows":
      return <RowsField def={def} value={value} onChange={onChange} id={id} error={error} />;
  }
}

/**
 * Keeps the raw text while typing so commas and spaces aren't eaten,
 * and turns it into a list on every change.
 */
function TagsInput({ id, placeholder, value, onChange }: { id: string; placeholder?: string; value: unknown; onChange: (v: unknown) => void }) {
  const list = Array.isArray(value) ? (value as string[]) : [];
  const [text, setText] = useState(list.join(", "));
  const parse = (t: string) => t.split(",").map((s) => s.trim()).filter(Boolean);

  // Pick up outside changes (switching items, Discard) without fighting the user's typing.
  useEffect(() => {
    if (parse(text).join("\u0000") !== list.join("\u0000")) setText(list.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.join("\u0000")]);

  return (
    <input
      id={id}
      type="text"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parse(e.target.value));
      }}
      onBlur={() => setText(parse(text).join(", "))}
    />
  );
}

function RowsField({ def, value, onChange, id, error }: { def: Extract<FieldDef, { type: "rows" }>; value: unknown; onChange: (v: unknown) => void; id: string; error?: string }) {
  const rows = (Array.isArray(value) ? value : []) as Row[];
  const update = (i: number, key: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const blank = Object.fromEntries(def.columns.map((c) => [c.key, ""]));
  // Fixed action column so the header row lines up with the rows below it.
  const template = def.columns.map((c) => c.width ?? "minmax(0, 1fr)").join(" ") + " 96px";

  return (
    <div className={`field${error ? " has-error" : ""}`}>
      <span className="label" id={`${id}-label`}>{def.label}</span>
      <div className="rows" role="group" aria-labelledby={`${id}-label`}>
        {rows.length > 0 && (
          <div className="rows-head" style={{ gridTemplateColumns: template }}>
            {def.columns.map((c) => <span key={c.key}>{c.label}</span>)}
            <span />
          </div>
        )}
        {rows.map((r, i) => (
          <div className="rows-row" key={i} style={{ gridTemplateColumns: template }}>
            {def.columns.map((c) => (
              <input
                key={c.key}
                id={`${id}-${i}-${c.key}`}
                aria-label={`${c.label} ${i + 1}`}
                value={(r[c.key] as string) ?? ""}
                placeholder={c.placeholder}
                onChange={(e) => update(i, c.key, e.target.value)}
              />
            ))}
            <span className="row-actions">
              <button type="button" className="mini" onClick={() => move(i, -1)} aria-label="Move up" disabled={i === 0}>↑</button>
              <button type="button" className="mini" onClick={() => move(i, 1)} aria-label="Move down" disabled={i === rows.length - 1}>↓</button>
              <button type="button" className="mini danger" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove row">✕</button>
            </span>
          </div>
        ))}
        <button type="button" className="btn ghost small" onClick={() => onChange([...rows, blank])}>+ Add row</button>
      </div>
      {error ? <p className="field-error">{error}</p> : def.hint ? <p className="hint">{def.hint}</p> : null}
    </div>
  );
}
