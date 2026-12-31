-- One private demo thread per anonymous account.
create table public.demo_turns (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  question text not null check (length(question) between 1 and 1500),
  answer text,
  status text not null default 'pending' check (status in ('pending','complete','failed','aborted')),
  created_at timestamptz not null default now(),
  unique (owner_id,request_id)
);
create index demo_history on public.demo_turns(owner_id,id desc);
alter table public.demo_turns enable row level security;
revoke all on public.demo_turns from anon, authenticated;
grant select on public.demo_turns to authenticated;
create policy own_history on public.demo_turns for select to authenticated using (owner_id = auth.uid());
