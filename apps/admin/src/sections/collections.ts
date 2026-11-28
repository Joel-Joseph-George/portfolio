import {
  ExperienceKind,
  ExperienceSchema,
  ProjectKind,
  ProjectSchema,
  ProjectStatus,
  ShowcaseKind,
  ShowcaseSchema,
  SkillGroupIcon,
  SkillGroupSection,
  SkillGroupSchema,
  TABLES,
} from "@portfolio/shared";
import { slugify } from "../lib/image";
import type { CollectionConfig } from "./CollectionEditor";

export const projectsConfig: CollectionConfig = {
  table: TABLES.projects,
  title: "Projects",
  description: "The featured project shows as the big card; the rest are listed below it.",
  schema: ProjectSchema,
  label: (r) => String(r.title || "Untitled"),
  meta: (r) => [r.period, r.featured ? "Featured" : "", r.status !== "live" ? String(r.status) : ""].filter(Boolean).join(" · "),
  makeId: (r) => slugify(String(r.slug || r.title || "")) || crypto.randomUUID(),
  newItem: () => ({
    slug: "",
    title: "",
    kind: "personal",
    status: "live",
    role: "",
    period: String(new Date().getFullYear()),
    summary: "",
    stack: [],
    links: [],
    metrics: [],
    featured: false,
    published: false,
  }),
  fields: [
    { key: "title", label: "Title", type: "text" },
    { key: "slug", label: "Slug", type: "text", hint: "Lowercase and hyphens, e.g. convert-it. Used in links." },
    { key: "kind", label: "Type", type: "select", options: ProjectKind.options },
    { key: "status", label: "Status", type: "select", options: ProjectStatus.options },
    { key: "role", label: "Role line", type: "text", hint: "Shown under the title, e.g. “Personal · with 1 contributor”." },
    { key: "period", label: "Period", type: "text", placeholder: "2025 – now" },
    { key: "summary", label: "Summary", type: "textarea", rows: 5 },
    { key: "stack", label: "Stack", type: "tags", placeholder: "React, FastAPI, Postgres" },
    {
      key: "links",
      label: "Links",
      type: "rows",
      hint: "The first link is used when someone clicks the project title.",
      columns: [
        { key: "label", label: "Label", placeholder: "Source", width: "10rem" },
        { key: "url", label: "URL", placeholder: "https://…" },
      ],
    },
    {
      key: "metrics",
      label: "Key numbers",
      type: "rows",
      hint: "Shown only on the featured project. Up to three.",
      columns: [
        { key: "value", label: "Value", placeholder: "−75%", width: "8rem" },
        { key: "label", label: "What it means", placeholder: "smaller initial bundle" },
      ],
    },
    { key: "featured", label: "Featured project", type: "checkbox", hint: "Only one project should be featured." },
    { key: "published", label: "Published", type: "checkbox", hint: "Unpublished projects stay hidden on the site." },
  ],
};

export const experienceConfig: CollectionConfig = {
  table: TABLES.experience,
  title: "Experience",
  description: "Jobs and education, newest first. Type decides the section: “job” shows under Experience, “education” under Education.",
  schema: ExperienceSchema,
  label: (r) => String(r.title || "Untitled"),
  meta: (r) => [r.org, r.period].filter(Boolean).join(" · "),
  newItem: () => ({ title: "", org: "", location: "", period: "", kind: "job", summary: "", published: true }),
  fields: [
    { key: "title", label: "Title", type: "text", placeholder: "Software Engineer" },
    { key: "org", label: "Organisation", type: "text" },
    { key: "location", label: "Location", type: "text" },
    { key: "period", label: "Period", type: "text", placeholder: "05/2023 – now" },
    { key: "kind", label: "Type", type: "select", options: ExperienceKind.options },
    { key: "summary", label: "Summary", type: "textarea" },
    { key: "published", label: "Published", type: "checkbox" },
  ],
};

export const stackConfig: CollectionConfig = {
  table: TABLES.skillGroups,
  title: "Stack & toolkit",
  description: "Tool groups. “stack” shows in the Stack section; “creative” shows as the toolkit under your photos. Icons come from simpleicons.org; use the slug from the icon's page.",
  schema: SkillGroupSchema,
  label: (r) => String(r.name || "Untitled"),
  meta: (r) => `${r.section === "creative" ? "Toolkit" : "Stack"} · ${Array.isArray(r.items) ? r.items.length : 0} items`,
  makeId: (r) => slugify(String(r.name || "")) || crypto.randomUUID(),
  newItem: () => ({ name: "", icon: "code", section: "stack", description: "", items: [] }),
  fields: [
    { key: "name", label: "Group name", type: "text" },
    { key: "icon", label: "Group icon", type: "select", options: SkillGroupIcon.options },
    { key: "section", label: "Shows in", type: "select", options: SkillGroupSection.options, hint: "stack = Stack section · creative = toolkit under the photos" },
    { key: "description", label: "One-line description", type: "text", hint: "Shown under the name on toolkit cards." },
    {
      key: "items",
      label: "Tools",
      type: "rows",
      hint: "Leave the icon empty to show the short letters instead. Colour is any CSS colour, e.g. #3178c6.",
      columns: [
        { key: "name", label: "Name", placeholder: "TypeScript" },
        { key: "icon", label: "Icon slug", placeholder: "optional", width: "8rem" },
        { key: "short", label: "Letters", placeholder: "TS", width: "4.5rem" },
        { key: "color", label: "Colour", placeholder: "optional", width: "6.5rem" },
      ],
    },
  ],
};

export const showcaseConfig: CollectionConfig = {
  table: TABLES.showcase,
  title: "Video & design",
  description: "Link cards under the photos, for your reel, design work or anything else.",
  schema: ShowcaseSchema,
  label: (r) => String(r.title || "Untitled"),
  meta: (r) => String(r.kind),
  newItem: () => ({ kind: "video", title: "", subtitle: "", url: "", published: true }),
  fields: [
    { key: "title", label: "Title", type: "text" },
    { key: "subtitle", label: "Subtitle", type: "text" },
    { key: "kind", label: "Type", type: "select", options: ShowcaseKind.options },
    { key: "url", label: "Link", type: "url", placeholder: "https://youtube.com/…" },
    { key: "published", label: "Published", type: "checkbox" },
  ],
};
