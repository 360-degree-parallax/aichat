-- Rooms opened from a work carry its author's settings. Readers go through the
-- API, which strips them, so the table itself is no longer readable directly.
drop policy own_rooms on public.chats;
revoke all on public.chats from anon,authenticated;
