-- PULSE is gone. Only LINK stays, and nobody there needs a handle.
create function pg_temp.link_only(s jsonb) returns jsonb language sql as $$
 select jsonb_set(s-'pulse','{people}',(
  select jsonb_agg(p-'handle' order by n)
  from jsonb_array_elements(s->'people') with ordinality as x(p,n)))
$$;
update public.sns set draft=pg_temp.link_only(draft),live=pg_temp.link_only(live);
alter table public.sns_marks drop column liked;
