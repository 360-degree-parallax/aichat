-- Aggregate-only facts remain with spend after the owner is detached.
alter table ai_spend
 add column response_model text,
 add column token_counts jsonb,
 add column charged integer check (charged >= 0),
 add column paid_krw integer check (paid_krw >= 0 and paid_krw <= charged);

update ai_spend s set token_counts=a.tokens
from model_attempts a where (s.owner_id,s.request_id,s.stage)=(a.owner_id,a.request_id,a.stage);
update ai_spend set response_model=model where stage='chat';
update ai_spend s set response_model=g.model,
 charged=case when s.stage='chat' and g.status='complete' then g.credits end
from generation_logs g where (s.owner_id,s.request_id)=(g.owner_id,g.request_id)
and s.stage in ('relationship','chat');
-- Legacy charges don't distinguish paid lots from grants. Never infer paid_krw.
