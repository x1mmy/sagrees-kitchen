-- Sagree's Kitchen: video clips and voice notes on recipes.
-- Files go straight from the phone to a private bucket through a one-time
-- signed upload URL, so they skip the app server's request size limit.

create table if not exists public.recipe_clips (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null,
  recipe_id uuid not null,
  kind text not null check (kind in ('video', 'audio')),
  mime text not null,
  storage_path text not null,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  duration_ms integer not null default 0 check (duration_ms >= 0 and duration_ms <= 3600000),
  caption text not null default '' check (char_length(caption) <= 240),
  status text not null default 'pending' check (status in ('pending', 'ready', 'rejected')),
  created_at timestamptz not null default now(),
  foreign key (book_id, recipe_id) references public.recipes (book_id, id) on delete cascade
);

create index if not exists recipe_clips_recipe_idx on public.recipe_clips (recipe_id, created_at);

alter table public.recipe_clips enable row level security;
alter table public.recipe_clips force row level security;
-- Same rule as every other table: only the server's service role.
revoke all on public.recipe_clips from public, anon, authenticated;
grant all on public.recipe_clips to service_role;

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'clips',
      'clips',
      false,
      52428800,
      array[
        'video/mp4', 'video/quicktime', 'video/webm',
        'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/mpeg',
        'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav'
      ]
    )
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;
