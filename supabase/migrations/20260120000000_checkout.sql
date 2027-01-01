alter table payment_orders add column review_at timestamptz;
create index payment_reviews on payment_orders(owner_id) where review_at is not null;
