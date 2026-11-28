-- Creative toolkit: photography, video and design tools shown under the photos.
-- They reuse skill_groups, marked with section = 'creative'.
-- Also hides the placeholder "Video reel" and "Design work" cards.

alter table public.skill_groups
  add column if not exists section text not null default 'stack';

alter table public.skill_groups
  drop constraint if exists skill_groups_section_check;
alter table public.skill_groups
  add constraint skill_groups_section_check check (section in ('stack', 'creative'));

alter table public.skill_groups
  add column if not exists description text not null default '';

-- Starting content. "do nothing" so re-running never overwrites edits made in the CMS.
insert into public.skill_groups (id, name, icon, section, description, sort_order, items) values
  ('creative-photo', 'Photography', 'camera', 'creative', 'Culling, colour grading and retouching', 0,
   '[{"name":"Adobe Lightroom","icon":"","short":"Lr","color":"#31a8ff"},
     {"name":"VSCO","icon":"vsco","short":"VS","color":""},
     {"name":"Snapseed","icon":"","short":"Sn","color":"#1fa463"}]'::jsonb),
  ('creative-video', 'Video', 'film', 'creative', 'Editing, colour and sound for reels and short films', 1,
   '[{"name":"CapCut","icon":"","short":"Cc","color":""},
     {"name":"DaVinci Resolve","icon":"davinciresolve","short":"Da","color":"#e2574c"},
     {"name":"Final Cut Pro","icon":"","short":"Fc","color":"#8e5bd8"},
     {"name":"Adobe Premiere Pro","icon":"","short":"Pr","color":"#9999ff"},
     {"name":"Adobe After Effects","icon":"","short":"Ae","color":"#9a8cff"}]'::jsonb),
  ('creative-design', 'Design', 'pen', 'creative', 'Posters, social posts and brand pieces', 2,
   '[{"name":"Adobe Photoshop","icon":"","short":"Ps","color":"#31a8ff"},
     {"name":"Canva","icon":"canva","short":"Ca","color":"#00a8b5"},
     {"name":"Figma","icon":"figma","short":"Fi","color":"#f24e1e"},
     {"name":"Adobe Illustrator","icon":"","short":"Ai","color":"#ff9a00"}]'::jsonb)
on conflict (id) do nothing;

-- The reel and design cards had nothing to link to; hide them (re-enable in the CMS any time).
update public.showcase set published = false where id in ('reel', 'design');
