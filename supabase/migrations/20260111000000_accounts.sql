create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 nickname text not null, bio text not null
);
create unique index unique_nickname on public.profiles(lower(nickname));
create table public.personas(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 name text not null, description text not null
);
create index personas_owner on public.personas(owner_id);
create table public.blocks(
 owner_id uuid references auth.users on delete cascade,
 target uuid references auth.users on delete cascade,
 primary key(owner_id,target),check(owner_id<>target)
);
create table public.notifications(
 id uuid primary key default gen_random_uuid(),
 recipient uuid not null references auth.users on delete cascade,
 actor uuid references auth.users on delete cascade,
 kind text not null, work_id uuid references public.works on delete cascade,
 created_at timestamptz not null default now(),read_at timestamptz
);
create index inbox on public.notifications(recipient,created_at);
create table public.moderators(id uuid primary key references auth.users on delete cascade);
alter table public.reports add column decision text, add column resolved_at timestamptz,
 add column moderator uuid references auth.users on delete set null,add column edition integer;
alter table public.works add column suspended boolean not null default false;
alter table public.profiles enable row level security;
alter table public.personas enable row level security;
alter table public.blocks enable row level security;
alter table public.notifications enable row level security;
alter table public.moderators enable row level security;
revoke all on public.profiles,public.personas,public.blocks,public.notifications,public.moderators from anon,authenticated;

create function public.blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.blocks where (owner_id=a and target=b) or (owner_id=b and target=a))
$$;
revoke execute on function public.blocked(uuid,uuid) from public;
create function public.notify_social() returns trigger language plpgsql set search_path='' as $$
declare dest uuid; wid uuid; event text;
begin
 if tg_table_name='follows' then dest:=new.author; event:='follow';
 else
 wid:=new.work_id;
 select owner_id into dest from public.works where id=wid;
 if tg_table_name='marks' then
 if new.kind='bookmark' then return new; end if;
 event:='like';
 else event:=case when new.rating is null then 'comment' else 'review' end;
 end if;
 end if;
 if dest<>new.reader and not public.blocked(dest,new.reader) then
 insert into public.notifications(recipient,actor,kind,work_id) values(dest,new.reader,event,wid);
 end if;
 return new;
end $$;
create trigger follow_notice after insert on public.follows for each row execute function public.notify_social();
create trigger feedback_notice after insert on public.feedback for each row execute function public.notify_social();
create trigger mark_notice after insert on public.marks for each row execute function public.notify_social();
