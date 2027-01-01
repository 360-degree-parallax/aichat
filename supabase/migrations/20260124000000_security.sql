create table api_windows (
 subject text primary key, expires timestamptz not null, hits integer not null
);
create index api_expiry on api_windows(expires);
alter table api_windows enable row level security;
revoke all on api_windows from public,anon,authenticated;

alter table reports add column retention_hold boolean not null default false;
create index report_retention on reports(resolved_at) where not retention_hold;
