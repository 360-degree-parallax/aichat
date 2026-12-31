create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = public, extensions;

-- Exact per-path cosine ranking. Dimensions may vary with the local model.
create table public.memory_vectors (
  chat_id uuid not null,
  end_id uuid not null,
  level smallint not null default 1 check (level=1),
  ordinal smallint not null check (ordinal between 0 and 11),
  model text not null,
  embedding vector not null,
  primary key(chat_id,model,end_id,ordinal),
  foreign key(chat_id,end_id,level)
    references public.memory_segments(chat_id,end_id,level) on delete cascade
);
alter table public.memory_vectors enable row level security;
revoke all on public.memory_vectors from anon, authenticated;
