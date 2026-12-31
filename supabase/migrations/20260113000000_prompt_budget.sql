alter table public.chat_turns drop constraint demo_turns_question_check,
 add constraint chat_turns_question_check check(length(question) between 1 and 2000);
-- Only the server may read unpublished conditional material.
alter table public.chat_secrets
 add column lorebook jsonb not null default '[]',
 add column events jsonb not null default '[]',
 add column cast_data jsonb not null default '[]';
