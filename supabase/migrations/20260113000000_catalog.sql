-- Curation is set by a database administrator only; no API writes these columns.
alter table public.works
 add column lucid_only boolean not null default false,
 add column shelves text[] not null default '{}' check (shelves <@ array['starter','dawn']);

-- Play counts are the real, non-preview reader rooms of a work.
create index chats_work_plays on public.chats((opening->>'workId')) where opening->>'preview'='false';

-- Every image id a draft or edition refers to.
create function public.content_assets(content jsonb) returns text[]
language sql immutable set search_path='' as $$
 select array_remove(array[content->>'cover',content->>'playBackground'],null)
 || array(select jsonb_array_elements_text(coalesce(content->'gallery','[]'::jsonb)))
 || array(select v->>'asset' from jsonb_array_elements(coalesce(content->'teaser','[]'::jsonb)) v where v->>'asset' is not null)
 || array(select v->>'image' from jsonb_array_elements(coalesce(content->'cast','[]'::jsonb)) v where v->>'image' is not null)
 || array(select v->>'standing' from jsonb_array_elements(coalesce(content->'cast','[]'::jsonb)) v where v->>'standing' is not null)
 || array(select v->>'image' from jsonb_array_elements(coalesce(content->'starts','[]'::jsonb)) v where v->>'image' is not null)
$$;
revoke all on function public.content_assets(jsonb) from public,anon,authenticated;
