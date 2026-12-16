begin;
create table public.fulfilment_dispatch_jobs(id uuid primary key default gen_random_uuid(),seller_order_id uuid not null unique references public.seller_orders,provider_id uuid not null references public.delivery_providers,status text not null default 'queued' check(status in ('queued','sending','unknown','booked')),attempted_at timestamptz,created_at timestamptz not null default now());
create table public.fulfilment_issues(id uuid primary key default gen_random_uuid(),seller_order_id uuid not null references public.seller_orders,reported_by uuid references auth.users,reason text not null,status text not null default 'open' check(status in ('open','resolved')),created_at timestamptz not null default now());
create table public.delivery_event_receipts(provider_id uuid not null references public.delivery_providers,event_id text not null,created_at timestamptz not null default now(),primary key(provider_id,event_id));
create unique index fulfilment_external_ref on public.fulfillments(provider_id,external_reference) where external_reference is not null;
alter table public.seller_orders add column fulfilment_updated_at timestamptz not null default now();
alter table public.pickup_details add column failed_attempts int not null default 0;
alter table public.fulfilment_dispatch_jobs enable row level security;
alter table public.fulfilment_issues enable row level security;
alter table public.delivery_event_receipts enable row level security;
revoke all on public.fulfilment_dispatch_jobs,public.fulfilment_issues,public.delivery_event_receipts from anon,authenticated;
grant all on public.fulfilment_dispatch_jobs,public.fulfilment_issues,public.delivery_event_receipts to service_role;
-- Pickup codes must not be exposed by existing customer table policies.
revoke select on public.seller_orders from anon,authenticated;
grant select(id,order_id,business_id,location_id,status,fulfillment_method,address_snapshot,subtotal_kobo,delivery_kobo,commission_kobo,created_at,delivery_quote_id,fulfilment_updated_at) on public.seller_orders to authenticated;
create function public.fulfilment_transition(p_id uuid,p_actor uuid,p_next text,p_code_hash text default null,p_provider uuid default null) returns jsonb language plpgsql set search_path='' as $$
declare s public.seller_orders%rowtype; o public.orders%rowtype; old text; allowed boolean; aggregate_status public.order_state; begin
select * into s from public.seller_orders where id=p_id; if not found then raise exception 'Order unavailable'; end if;
select * into o from public.orders where id=s.order_id for update;
select * into s from public.seller_orders where id=p_id for update;
if o.status not in ('paid','processing','partially_completed','completed') then raise exception 'Order not paid or unavailable'; end if;
if p_actor is not null then
if not exists(select 1 from public.business_members where business_id=s.business_id and user_id=p_actor and role in ('owner','manager','staff')) and not exists(select 1 from public.user_roles where user_id=p_actor and role='admin') then raise exception 'Order unavailable'; end if;
if p_next in ('out_for_delivery','delivered') and exists(select 1 from public.delivery_quotes where id=s.delivery_quote_id and provider_id is not null) then raise exception 'Courier controls delivery status'; end if;
else
if p_provider is null or not exists(select 1 from public.fulfillments where seller_order_id=s.id and provider_id=p_provider) or p_next not in ('out_for_delivery','delivered') then raise exception 'Invalid courier transition'; end if;
end if;
old:=s.status; if old=p_next then return jsonb_build_object('status',old,'reused',true); end if;
allowed:= (old='pending' and p_next='accepted') or (old='accepted' and p_next='preparing') or (old='preparing' and ((s.fulfillment_method='pickup' and p_next='ready_for_pickup') or (s.fulfillment_method='delivery' and p_next='ready_for_fulfillment'))) or (old='ready_for_fulfillment' and p_next='awaiting_dispatch') or (old='awaiting_dispatch' and p_next='out_for_delivery') or (old='out_for_delivery' and p_next='delivered') or (old='delivered' and p_next='completed') or (old='ready_for_pickup' and p_next='completed');
if not allowed then raise exception 'Invalid order transition'; end if;
if p_next='ready_for_pickup' then insert into public.pickup_details(seller_order_id,ready_at) values(s.id,now()) on conflict do nothing; end if;
if old='ready_for_pickup' then
if s.pickup_code_hash is null or p_code_hash is distinct from s.pickup_code_hash or exists(select 1 from public.pickup_details where seller_order_id=s.id and failed_attempts>=10) then update public.pickup_details set failed_attempts=failed_attempts+1 where seller_order_id=s.id; return jsonb_build_object('status','invalid_pickup_code'); end if;
update public.pickup_details set collected_at=now(),confirmed_by=p_actor where seller_order_id=s.id;
end if;
update public.seller_orders set status=p_next,fulfilment_updated_at=now() where id=s.id;
if p_next in ('out_for_delivery','delivered') then update public.fulfillments set status=p_next,updated_at=now() where seller_order_id=s.id; end if;
insert into public.order_status_history(order_id,seller_order_id,old_status,new_status,actor_id) values(o.id,s.id,old,p_next,p_actor);
select case when bool_and(status in ('completed','delivered')) then 'completed' when bool_or(status in ('completed','delivered')) then 'partially_completed' else 'processing' end::public.order_state into aggregate_status from public.seller_orders where order_id=o.id;
update public.orders set status=aggregate_status where id=o.id;
if o.status<>aggregate_status then insert into public.order_status_history(order_id,old_status,new_status,actor_id) values(o.id,o.status::text,aggregate_status::text,p_actor); end if;
insert into public.notifications(user_id,kind,title,body) values(o.user_id,'order_update','Order updated',o.reference||': '||replace(p_next,'_',' '));
return jsonb_build_object('status',p_next,'order_status',aggregate_status); end $$;
create function public.fulfilment_pickup_code(p_id uuid,p_user uuid,p_hash text) returns boolean language plpgsql set search_path='' as $$ begin
update public.seller_orders s set pickup_code_hash=p_hash where s.id=p_id and s.status='ready_for_pickup' and exists(select 1 from public.orders o where o.id=s.order_id and o.user_id=p_user); return found; end $$;
create function public.fulfilment_claim_dispatch(p_id uuid,p_actor uuid) returns jsonb language plpgsql set search_path='' as $$ declare s public.seller_orders%rowtype; j public.fulfilment_dispatch_jobs%rowtype; pid uuid; begin
select * into s from public.seller_orders where id=p_id for update;
if not found or not exists(select 1 from public.business_members where business_id=s.business_id and user_id=p_actor and role in ('owner','manager','staff')) or s.status<>'awaiting_dispatch' or s.fulfillment_method<>'delivery' then raise exception 'Dispatch unavailable'; end if;
select provider_id into pid from public.delivery_quotes where id=s.delivery_quote_id;
if pid is null or not exists(select 1 from public.delivery_providers where id=pid and enabled) then raise exception 'Courier unavailable'; end if;
insert into public.fulfilment_dispatch_jobs(seller_order_id,provider_id) values(s.id,pid) on conflict(seller_order_id) do nothing;
update public.fulfilment_dispatch_jobs set status='sending',attempted_at=now() where seller_order_id=s.id and status='queued' returning * into j;
if not found then raise exception 'Dispatch already attempted; reconcile before retry'; end if;
return to_jsonb(j); end $$;
create function public.fulfilment_book_dispatch(p_job uuid,p_reference text,p_tracking text) returns void language plpgsql set search_path='' as $$ declare j public.fulfilment_dispatch_jobs%rowtype; begin
select * into j from public.fulfilment_dispatch_jobs where id=p_job for update; if not found or j.status not in ('sending','unknown') then raise exception 'Dispatch unavailable'; end if;
insert into public.fulfillments(seller_order_id,provider_id,external_reference,tracking_url,status) values(j.seller_order_id,j.provider_id,p_reference,p_tracking,'awaiting_dispatch');
update public.fulfilment_dispatch_jobs set status='booked' where id=j.id; end $$;
create function public.fulfilment_courier_event(p_provider uuid,p_event text,p_reference text,p_status text) returns jsonb language plpgsql set search_path='' as $$ declare f public.fulfillments%rowtype; r jsonb; begin
select * into f from public.fulfillments where provider_id=p_provider and external_reference=p_reference; if not found then raise exception 'Unknown delivery'; end if;
insert into public.delivery_event_receipts values(p_provider,p_event,now()) on conflict do nothing; if not found then return jsonb_build_object('reused',true); end if;
if p_status='failed' then insert into public.fulfilment_issues(seller_order_id,reason) values(f.seller_order_id,'Courier reported delivery failure'); else r:=public.fulfilment_transition(f.seller_order_id,null,p_status,null,p_provider); end if;
insert into public.delivery_tracking_events(fulfillment_id,status) values(f.id,p_status); return coalesce(r,jsonb_build_object('status',p_status)); end $$;
revoke all on function public.fulfilment_transition(uuid,uuid,text,text,uuid),public.fulfilment_pickup_code(uuid,uuid,text),public.fulfilment_claim_dispatch(uuid,uuid),public.fulfilment_book_dispatch(uuid,text,text),public.fulfilment_courier_event(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.fulfilment_transition(uuid,uuid,text,text,uuid),public.fulfilment_pickup_code(uuid,uuid,text),public.fulfilment_claim_dispatch(uuid,uuid),public.fulfilment_book_dispatch(uuid,text,text),public.fulfilment_courier_event(uuid,text,text,text) to service_role;
commit;
notify pgrst,'reload schema';
