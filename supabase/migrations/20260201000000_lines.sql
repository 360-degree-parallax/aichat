-- How much a work is talked about: one for every line a reader was shown.
-- Blank lines and cues for pictures, screen and sound are not lines.
alter table public.chat_turns add column lines integer not null generated always as (
 regexp_count(coalesce(answer,''),
 '^[ \t]*(?!\[(?:배경|상황|연출|음악|효과음)\|[^|\[\]]{1,60}\][ \t\r]*$)[^\s]',1,'n')
) stored;
