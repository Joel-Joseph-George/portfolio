-- ConvertIt 1.0 (15 Dec 2026): new summary, headline numbers and a link to
-- the case study page (/work/convert-it). Safe to run more than once.
update public.projects set
  summary = 'A free, ad-free file toolkit for PDF, photos, video, audio and documents. Nearly every tool runs in the browser, so files never leave the device. It installs as an app, works offline, and is tested on desktop and phone. Version 1.0 shipped in December 2026.',
  stack = array['React', 'TypeScript', 'WebAssembly', 'WebCodecs', 'ONNX Runtime', 'FastAPI', 'Playwright']::text[],
  links = '[{"label":"Case study","url":"/work/convert-it"},{"label":"Open the app","url":"https://convert-it.site"},{"label":"Source","url":"https://github.com/Joel-Joseph-George/convert-it"}]'::jsonb,
  metrics = '[{"value":"On device","label":"nearly every tool, nothing uploaded"},{"value":"Offline","label":"installs as an app on laptops and phones"},{"value":"−75%","label":"first load, 1.85 MB to 463 kB"}]'::jsonb
where slug = 'convert-it';
