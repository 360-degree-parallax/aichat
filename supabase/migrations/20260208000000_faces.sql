-- Rooms opened while nobody stood on a stage kept no faces. They take those of
-- the edition they were opened from, and their answers name a feeling again.
with found as (
  select c.id,
    (select jsonb_agg(p || jsonb_build_object('expressions', coalesce((
        select k->'visuals'->'expressions' from jsonb_array_elements(e.content->'cast') k
        where k->>'name' = p->>'name' limit 1), '[]'::jsonb)) order by n)
      from jsonb_array_elements(c.visuals->'cast') with ordinality x(p, n)) as people,
    coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(e.content->'emotions', '[]'::jsonb)) m
      where exists (select 1 from jsonb_array_elements(e.content->'cast') k,
        jsonb_array_elements(coalesce(k->'visuals'->'expressions', '[]'::jsonb)) f
        where f->'mood' = m)), '[]'::jsonb) as moods
  from public.chats c
  join public.editions e on e.work_id::text = lower(c.opening->>'workId')
    and e.version::text = c.opening->>'version'
  where jsonb_typeof(c.visuals->'cast') = 'array'
    and coalesce(c.opening->>'preview', 'false') <> 'true'
    and not jsonb_path_exists(c.visuals, '$.cast[*].expressions[*]')
    and jsonb_path_exists(e.content, '$.cast[*].visuals.expressions[*]')
), rooms as (
  update public.chats c
  set visuals = c.visuals || jsonb_build_object('cast', f.people, 'expressions', f.people->0->'expressions')
  from found f where f.id = c.id
)
update public.chat_secrets s
set settings = jsonb_set(s.settings, '{emotions}', f.moods)
from found f where f.id = s.chat_id and s.settings ? 'emotions';
