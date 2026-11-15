insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'job-feed',
  'job-feed',
  true,
  104857600,
  array['application/gzip']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
