import { z } from "zod";

/**
 * Content model shared by the portfolio (reads) and the CMS (writes).
 * Field names match the Supabase columns in supabase/migrations exactly,
 * so rows can be parsed straight from the database.
 */

const url = z.string().url();
const optionalUrl = z.union([url, z.literal("")]).nullable().default(null);

export const LinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().min(1),
});
export type Link = z.infer<typeof LinkSchema>;

export const MetricSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type Metric = z.infer<typeof MetricSchema>;

export const ProfileSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  short_name: z.string().min(1),
  role: z.string().min(1),
  /** Headline sentence. Wrap the word to highlight in *asterisks*. */
  headline: z.string().min(1),
  intro: z.string().min(1),
  status_text: z.string().default(""),
  open_to_work: z.boolean().default(true),
  location: z.string().default(""),
  timezone: z.string().default(""),
  email: z.string().email(),
  github_url: optionalUrl,
  linkedin_url: optionalUrl,
  /** Personal Instagram. */
  instagram_url: optionalUrl,
  /** Photography & video Instagram. */
  photography_instagram_url: optionalUrl,
  beyond_intro: z.string().default(""),
  contact_heading: z.string().default(""),
  /** Storage paths inside the "media" bucket. */
  /** Small round profile picture, shown on phones. */
  portrait_path: z.string().nullable().default(null),
  /** Hero slideshow on tablet and desktop, up to 4 photos in order. */
  hero_paths: z.array(z.string()).max(4, "Use up to 4 slideshow photos").default([]),
  cv_path: z.string().nullable().default(null),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const ProjectStatus = z.enum(["live", "paused", "archived", "in-progress"]);
export const ProjectKind = z.enum(["personal", "work"]);

export const ProjectSchema = z.object({
  id: z.string(),
  slug: z.string().regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens"),
  title: z.string().min(1),
  kind: ProjectKind,
  status: ProjectStatus,
  /** Shown under the title, e.g. "Bridge Connectivity Solutions · backend". */
  role: z.string().default(""),
  period: z.string().default(""),
  summary: z.string().min(1),
  stack: z.array(z.string()).default([]),
  links: z.array(LinkSchema).default([]),
  metrics: z.array(MetricSchema).default([]),
  featured: z.boolean().default(false),
  sort_order: z.number().int().default(0),
  published: z.boolean().default(true),
});
export type Project = z.infer<typeof ProjectSchema>;

export const ExperienceKind = z.enum(["job", "education"]);

export const ExperienceSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  org: z.string().min(1),
  location: z.string().default(""),
  period: z.string().min(1),
  kind: ExperienceKind,
  summary: z.string().default(""),
  sort_order: z.number().int().default(0),
  published: z.boolean().default(true),
});
export type Experience = z.infer<typeof ExperienceSchema>;

export const SkillSchema = z.object({
  name: z.string().min(1),
  /** Simple Icons slug, e.g. "typescript". Falls back to `short` when missing. */
  icon: z.string().default(""),
  short: z.string().max(3).default(""),
  color: z.string().default(""),
});
export type Skill = z.infer<typeof SkillSchema>;

export const SkillGroupIcon = z.enum(["code", "layout", "server", "lock", "database", "mobile", "sparkle", "terminal", "flask", "camera", "film", "pen"]);

/** "stack" groups show in the Stack section; "creative" ones in the toolkit under the photos. */
export const SkillGroupSection = z.enum(["stack", "creative"]);

export const SkillGroupSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  icon: SkillGroupIcon,
  section: SkillGroupSection.default("stack"),
  /** One line under the group name (used by toolkit cards). */
  description: z.string().default(""),
  items: z.array(SkillSchema).default([]),
  sort_order: z.number().int().default(0),
});
export type SkillGroup = z.infer<typeof SkillGroupSchema>;

export const PhotoLayout = z.enum(["normal", "tall", "wide"]);

export const PhotoSchema = z.object({
  id: z.string(),
  storage_path: z.string().min(1),
  caption: z.string().default(""),
  alt: z.string().default(""),
  width: z.number().int().nullable().default(null),
  height: z.number().int().nullable().default(null),
  layout: PhotoLayout,
  sort_order: z.number().int().default(0),
  published: z.boolean().default(true),
});
export type Photo = z.infer<typeof PhotoSchema>;

export const ShowcaseKind = z.enum(["video", "design", "other"]);

export const ShowcaseSchema = z.object({
  id: z.string(),
  kind: ShowcaseKind,
  title: z.string().min(1),
  subtitle: z.string().default(""),
  url: z.string().default(""),
  sort_order: z.number().int().default(0),
  published: z.boolean().default(true),
});
export type Showcase = z.infer<typeof ShowcaseSchema>;

export const InstagramMediaType = z.enum(["IMAGE", "VIDEO", "CAROUSEL_ALBUM"]);

/** A post copied from Instagram by the daily sync. */
export const InstagramPostSchema = z.object({
  id: z.string(),
  media_type: InstagramMediaType,
  caption: z.string().default(""),
  permalink: z.string().url(),
  image_path: z.string().min(1),
  taken_at: z.string(),
  sort_order: z.number().int().default(0),
});
export type InstagramPost = z.infer<typeof InstagramPostSchema>;

export const SiteContentSchema = z.object({
  profile: ProfileSchema,
  projects: z.array(ProjectSchema),
  experience: z.array(ExperienceSchema),
  skillGroups: z.array(SkillGroupSchema),
  photos: z.array(PhotoSchema),
  showcase: z.array(ShowcaseSchema),
  instagram: z.array(InstagramPostSchema).default([]),
});
export type SiteContent = z.infer<typeof SiteContentSchema>;

/** Supabase table names, in one place so both apps agree. */
export const TABLES = {
  profile: "profile",
  projects: "projects",
  experience: "experience",
  skillGroups: "skill_groups",
  photos: "photos",
  showcase: "showcase",
  instagramPosts: "instagram_posts",
  instagramAuth: "instagram_auth",
} as const;

/** How many recent Instagram posts the sync keeps. */
export const INSTAGRAM_POST_LIMIT = 12;

export const MEDIA_BUCKET = "media";
