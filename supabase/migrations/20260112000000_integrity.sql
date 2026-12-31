-- Deduplicate pending reports only. A later edition can be reported separately.
alter table public.reports drop constraint reports_reader_work_id_feedback_id_key;
create unique index pending_report on public.reports(reader,work_id,feedback_id,edition)
 nulls not distinct where resolved_at is null;
create index moderation_queue on public.reports(created_at) where resolved_at is null;
create index generation_window on public.generation_logs(owner_id,created_at);
create index pending_turns on public.chat_turns(chat_id,created_at) where status='pending';
create index published_author on public.works(owner_id) where published is not null;
create index feedback_reader on public.feedback(reader);
create index follows_author on public.follows(author);
create index block_target on public.blocks(target);
create index notice_actor on public.notifications(actor);
create index notice_work on public.notifications(work_id);
