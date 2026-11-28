// Prints SQL that loads seedContent into Supabase. Usage: pnpm --filter @portfolio/shared seed:sql
import { seedContent } from "../src/seed.ts";

// Columns stored as Postgres text[]; every other array/object column is jsonb.
const TEXT_ARRAY_COLUMNS = new Set(["stack", "hero_paths"]);

const q = (v: unknown, column = ""): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (Array.isArray(v) && TEXT_ARRAY_COLUMNS.has(column)) {
    return `array[${v.map((x) => q(x)).join(", ")}]::text[]`;
  }
  if (typeof v === "object") return `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`;
  return `'${String(v).replaceAll("'", "''")}'`;
};

function upsert(table: string, rows: Record<string, unknown>[], key = "id"): string {
  if (rows.length === 0) return `-- ${table}: no rows\n`;
  const cols = Object.keys(rows[0]!);
  const values = rows.map((r) => `  (${cols.map((c) => q(r[c], c)).join(", ")})`).join(",\n");
  const updates = cols.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`).join(", ");
  return `insert into public.${table} (${cols.join(", ")}) values\n${values}\non conflict (${key}) do update set ${updates};\n`;
}

const c = seedContent;
const out = [
  "-- Generated from packages/shared/src/seed.ts. Safe to re-run: rows are upserted.",
  upsert("profile", [c.profile]),
  upsert("projects", c.projects),
  upsert("experience", c.experience),
  upsert("skill_groups", c.skillGroups),
  upsert("photos", c.photos),
  upsert("showcase", c.showcase),
  // Instagram posts come from the sync, not the seed.
].join("\n");

process.stdout.write(out);
