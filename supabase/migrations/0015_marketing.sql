begin;
alter table public.promotions add column if not exists title text, add column if not exists description text;
alter table public.reviews add column if not exists seller_response text;
create table public.favorite_stores(user_id uuid references auth.users on delete cascade,business_id uuid references public.businesses on delete cascade,created_at timestamptz default now(),primary key(user_id,business_id));
create table public.marketing_preferences(user_id uuid primary key references auth.users on delete cascade,email_opt_in boolean not null default false,sms_opt_in boolean not null default false,updated_at timestamptz not null default now());
create table public.marketing_announcements(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses,title text not null check(length(title) between 1 and 120),description text not null check(length(description)<=1000),starts_at timestamptz not null,ends_at timestamptz not null,active boolean not null default false,created_at timestamptz default now(),check(ends_at>starts_at));
alter table public.favorite_stores enable row level security;
alter table public.marketing_preferences enable row level security;
alter table public.marketing_announcements enable row level security;
revoke all on public.favorite_stores,public.marketing_preferences,public.marketing_announcements from public,anon,authenticated;
grant select,insert,update,delete on public.favorite_stores,public.marketing_preferences,public.marketing_announcements to service_role;
create function public.marketing_review(p_user uuid,p_item uuid,p_rating int,p_comment text) returns uuid language plpgsql set search_path='' as $$
declare v record; rid uuid; begin
select oi.id,p.id product_id,so.business_id into v from public.order_items oi join public.seller_orders so on so.id=oi.seller_order_id join public.orders o on o.id=so.order_id join public.product_variants pv on pv.id=oi.variant_id join public.products p on p.id=pv.product_id join public.payments pay on pay.order_id=o.id where oi.id=p_item and o.user_id=p_user and so.status in ('completed','delivered') and pay.status='success';
if not found then raise exception 'Completed paid purchase required'; end if;
insert into public.reviews(user_id,product_id,business_id,order_item_id,rating,comment,status) values(p_user,v.product_id,v.business_id,p_item,p_rating,p_comment,'pending') returning id into rid; return rid; end $$;
revoke all on function public.marketing_review(uuid,uuid,int,text) from public,anon,authenticated;
grant execute on function public.marketing_review(uuid,uuid,int,text) to service_role;
-- Existing review policies must not allow direct unverified submissions or moderation.
revoke insert,update,delete on public.reviews from anon,authenticated,public;
grant select,insert,update on public.reviews to service_role;
commit;
