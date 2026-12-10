-- Run this once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.items (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.log   (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.packs (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create index if not exists log_updated_at on public.log (updated_at desc);

-- Let signed-in users reach the tables (newer Supabase projects don't grant this automatically).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.items, public.log, public.packs to authenticated;

-- Only signed-in team members can read or change anything.
alter table public.items enable row level security;
alter table public.log   enable row level security;
alter table public.packs enable row level security;
create policy "team can do everything" on public.items for all to authenticated using (true) with check (true);
create policy "team can do everything" on public.log   for all to authenticated using (true) with check (true);
create policy "team can do everything" on public.packs for all to authenticated using (true) with check (true);

-- Live updates, so every phone sees changes right away.
alter publication supabase_realtime add table public.items, public.log, public.packs;

-- Photos (top-down Ropak photos, item photos). Private bucket; only signed-in team members can see or add.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
create policy "team photos read"   on storage.objects for select to authenticated using (bucket_id = 'photos');
create policy "team photos add"    on storage.objects for insert to authenticated with check (bucket_id = 'photos');
create policy "team photos change" on storage.objects for update to authenticated using (bucket_id = 'photos');
create policy "team photos remove" on storage.objects for delete to authenticated using (bucket_id = 'photos');
