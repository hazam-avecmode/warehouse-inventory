-- OPTIONAL hardening. Not required for the app to work.
-- Step 1: look for tags that are already used by more than one item. Fix any rows this returns before step 2.
select upper(trim(data->>'tag')) as tag, array_agg(id) as item_ids
from public.items
where coalesce(trim(data->>'tag'), '') <> ''
group by 1 having count(*) > 1;

-- Step 2: only once step 1 returns no rows, make the database refuse a second item with the same tag.
-- create unique index if not exists items_tag_unique on public.items (upper(trim(data->>'tag'))) where coalesce(trim(data->>'tag'), '') <> '';

-- Undo step 2: drop index if exists items_tag_unique;
