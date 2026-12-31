create table public.chat_secrets(
 chat_id uuid primary key references public.chats on delete cascade,
 prompt text not null
);
create table public.marks(
 work_id uuid references public.works on delete cascade,
 reader uuid references auth.users on delete cascade,
 kind text check(kind in ('like','bookmark')),
 created_at timestamptz not null default now(),
 primary key(work_id,reader,kind)
);
create index marks_reader on public.marks(reader,kind);
create table public.follows(
 reader uuid references auth.users on delete cascade,
 author uuid references auth.users on delete cascade,
 primary key(reader,author), check(reader<>author)
);
create table public.feedback(
 id uuid primary key default gen_random_uuid(),
 work_id uuid not null references public.works on delete cascade,
 reader uuid not null references auth.users on delete cascade,
 body text not null,
 rating integer check(rating between 1 and 5),
 created_at timestamptz not null default now()
);
create unique index single_review on public.feedback(work_id,reader) where rating is not null;
create index feedback_work on public.feedback(work_id,created_at);
create table public.reports(
 id uuid primary key default gen_random_uuid(),
 reader uuid not null references auth.users on delete cascade,
 work_id uuid not null,
 feedback_id uuid,
 reason text not null,
 evidence text,
 created_at timestamptz not null default now(),
 unique nulls not distinct(reader,work_id,feedback_id)
);
alter table public.chat_secrets enable row level security;
alter table public.marks enable row level security;
alter table public.follows enable row level security;
alter table public.feedback enable row level security;
alter table public.reports enable row level security;
revoke all on public.chat_secrets,public.marks,public.follows,public.feedback,public.reports from anon,authenticated;
