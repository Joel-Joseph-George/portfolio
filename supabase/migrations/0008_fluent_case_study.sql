-- Fluent case study (/work/fluent): link to it from the home row, and word the
-- summary to match the role (a software developer on the team, not a lead).
-- Safe to run more than once.
update public.projects set
  summary = 'An open-source, audio-first Bible translation suite. Translators record on a phone in the field, often offline, and project managers review on the web. As a software developer on the team I built the move from Auth0 to Better Auth, mobile data sync, the pericope view and audio review with conflict handling, audio players, and the YouVersion and Aquifer integrations.',
  links = '[{"label":"Case study","url":"/work/fluent"},{"label":"Site","url":"https://fluent.bible"},{"label":"Repos","url":"https://github.com/eten-tech-foundation"}]'::jsonb
where slug = 'fluent';
