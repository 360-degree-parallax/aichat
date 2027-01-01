-- Author-defined stats. Definitions are secrets, so only values sit on the room.
alter table public.chats
 add column initial_stats jsonb,
 add column media jsonb not null default '[]';
alter table public.chat_turns
 add column stats jsonb,
 add column detail jsonb;
alter table public.chat_secrets add column settings jsonb not null default '{}';
-- Images a published edition shows before anyone starts playing.
alter table public.editions add column assets jsonb not null default '[]',
-- Where each opening takes place, for browsing by place.
 add column places jsonb not null default '[]';
create index edition_places on public.editions using gin(places jsonb_path_ops);
create index edition_assets on public.editions using gin(assets jsonb_path_ops);

alter table public.assets drop constraint assets_kind_check,
 add constraint assets_kind_check check(kind in ('portrait','expression','background','cover','media'));
alter table public.model_attempts drop constraint model_attempts_stage_check,
 add constraint model_attempts_stage_check check(stage in ('chat','relationship','summary','import'));
