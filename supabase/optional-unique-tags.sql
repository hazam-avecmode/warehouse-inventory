-- Unique item tags. Run in Supabase: SQL Editor > New query.
-- Run STEP 1 first by itself. Only run STEP 2 if step 1 shows "No rows returned".

-- STEP 1: list tags used by more than one item (ignores upper/lower case and spaces).
select upper(trim(data->>'tag')) as tag, array_agg(id) as item_ids, array_agg(data->>'name') as names
from public.items
where coalesce(trim(data->>'tag'), '') <> ''
group by 1 having count(*) > 1;

-- STEP 2: make the database refuse a second item with the same tag.
create unique index if not exists items_tag_unique on public.items (upper(trim(data->>'tag'))) where coalesce(trim(data->>'tag'), '') <> '';

-- TO UNDO STEP 2 later: drop index if exists items_tag_unique;
