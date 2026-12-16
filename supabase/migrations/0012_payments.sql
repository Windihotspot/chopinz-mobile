begin;
alter table public.payment_transactions add column verified_at timestamptz, add column gateway_transaction_id text;
create unique index checkout_gateway_transaction on public.payment_transactions(provider,gateway_transaction_id) where gateway_transaction_id is not null;
create function public.checkout_attempt(p_user uuid,p_order uuid,p_provider text) returns jsonb language plpgsql set search_path='' as $$
declare o record; pid uuid; t record; begin
select * into o from public.orders where id=p_order and user_id=p_user and checkout for update;
if not found or o.status<>'pending_payment' or o.expires_at<=now() then raise exception 'Order unavailable for payment'; end if;
if not exists(select 1 from public.payment_providers where code=p_provider and enabled) then raise exception 'Gateway disabled'; end if;
insert into public.payments(order_id,provider,amount_kobo,currency) values(o.id,p_provider,o.total_kobo,o.currency) on conflict(order_id) do nothing;
select id into pid from public.payments where order_id=o.id;
select * into t from public.payment_transactions where payment_id=pid and provider=p_provider and status in ('initialized','ready','unknown') order by created_at desc limit 1;
if found then return jsonb_build_object('id',t.id,'reference',t.provider_reference,'checkout_url',t.checkout_url,'status',t.status,'amount_kobo',o.total_kobo,'reused',true); end if;
insert into public.payment_transactions(payment_id,provider_reference,provider) values(pid,'CZP-'||gen_random_uuid()::text,p_provider) returning * into t;
return jsonb_build_object('id',t.id,'reference',t.provider_reference,'amount_kobo',o.total_kobo,'reused',false); end $$;
create function public.checkout_close(p_order uuid,p_user uuid default null) returns boolean language plpgsql set search_path='' as $$
declare o record; r record; begin
select * into o from public.orders where id=p_order and checkout for update;
if not found or o.status<>'pending_payment' or (p_user is not null and o.user_id<>p_user) or (p_user is null and o.expires_at>now()) then return false; end if;
for r in select * from public.checkout_reservations where order_id=o.id and state='held' order by location_id,variant_id for update loop
update public.inventory set reserved=reserved-r.quantity where location_id=r.location_id and variant_id=r.variant_id and reserved>=r.quantity; if not found then raise exception 'Reservation invariant failed'; end if;
end loop;
update public.checkout_reservations set state='released' where order_id=o.id and state='held';
update public.orders set status='cancelled' where id=o.id;
update public.seller_orders set status='cancelled' where order_id=o.id;
update public.payments set status='failed' where order_id=o.id and status='pending';
insert into public.order_status_history(order_id,old_status,new_status,actor_id) values(o.id,'pending_payment','cancelled',p_user);
return true; end $$;
create function public.checkout_settle(p_provider text,p_reference text,p_gateway_id text,p_amount bigint,p_currency text) returns jsonb language plpgsql set search_path='' as $$
declare t record; o record; r record; s record; reason text; begin
select pt.*,p.order_id into t from public.payment_transactions pt join public.payments p on p.id=pt.payment_id where pt.provider=p_provider and pt.provider_reference=p_reference;
if not found then raise exception 'Unknown payment reference'; end if;
select * into o from public.orders where id=t.order_id and checkout for update; if not found then raise exception 'Unknown Phase 4 order'; end if;
select * into t from public.payment_transactions where id=t.id for update;
if t.verified_at is not null then return jsonb_build_object('status',t.status,'reused',true); end if;
if p_amount is distinct from o.total_kobo or p_currency is distinct from o.currency then reason:='amount_or_currency_mismatch';
elsif o.status<>'pending_payment' then reason:='late_or_duplicate_payment';
elsif o.expires_at<=now() then perform public.checkout_close(o.id,null); reason:='late_payment'; end if;
if reason is not null then
update public.payment_transactions set status='review',verified_at=now(),gateway_transaction_id=p_gateway_id where id=t.id;
insert into public.payment_exceptions(transaction_id,reason) values(t.id,reason) on conflict do nothing;
return jsonb_build_object('status','review','reason',reason); end if;
for r in select * from public.checkout_reservations where order_id=o.id and state='held' order by location_id,variant_id for update loop
update public.inventory set reserved=reserved-r.quantity,on_hand=on_hand-r.quantity where location_id=r.location_id and variant_id=r.variant_id and reserved>=r.quantity and on_hand>=r.quantity; if not found then raise exception 'Reservation invariant failed'; end if;
insert into public.inventory_movements(location_id,variant_id,delta,reason,reference_id) values(r.location_id,r.variant_id,-r.quantity,'sale',o.id);
end loop;
update public.checkout_reservations set state='consumed' where order_id=o.id and state='held';
update public.payment_transactions set status='success',verified_at=now(),gateway_transaction_id=p_gateway_id where id=t.id;
update public.payments set status='success',provider=p_provider where id=t.payment_id;
update public.orders set status='paid' where id=o.id;
for s in select * from public.seller_orders where order_id=o.id loop
insert into public.seller_ledger(business_id,seller_order_id,kind,amount_kobo,reference) values(s.business_id,s.id,'sale',s.subtotal_kobo,'sale:'||s.id), (s.business_id,s.id,'commission',-s.commission_kobo,'commission:'||s.id);
end loop;
insert into public.order_status_history(order_id,old_status,new_status) values(o.id,'pending_payment','paid');
insert into public.notifications(user_id,kind,title,body) values(o.user_id,'order_paid','Payment received','Your order '||o.reference||' has been paid.');
return jsonb_build_object('status','success','order_id',o.id); end $$;
create function public.checkout_expire() returns integer language plpgsql set search_path='' as $$ declare r record; n int:=0; begin for r in select id from public.orders where checkout and status='pending_payment' and expires_at<=now() order by expires_at limit 100 for update skip locked loop if public.checkout_close(r.id,null) then n:=n+1; end if; end loop; return n; end $$;
revoke all on function public.checkout_attempt(uuid,uuid,text),public.checkout_close(uuid,uuid),public.checkout_settle(text,text,text,bigint,text),public.checkout_expire() from public,anon,authenticated;
grant execute on function public.checkout_attempt(uuid,uuid,text),public.checkout_close(uuid,uuid),public.checkout_settle(text,text,text,bigint,text),public.checkout_expire() to service_role;
-- Retire legacy RPC entry points; do not deploy old checkout/webhook functions alongside this package.
revoke execute on function public.checkout_create(uuid,text,jsonb,jsonb),public.payment_confirm(text,text,bigint,text,text,jsonb),public.expire_orders() from service_role,public,anon,authenticated;
commit;
notify pgrst,'reload schema';
