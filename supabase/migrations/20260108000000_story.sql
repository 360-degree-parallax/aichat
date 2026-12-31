alter table public.chats add column story boolean not null default false;
alter table public.chat_turns add column choices jsonb not null default '[]'::jsonb;
