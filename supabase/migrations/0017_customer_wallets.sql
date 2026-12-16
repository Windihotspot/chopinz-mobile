begin;
create table public.customer_wallets(user_id uuid primary key references auth.users, balance_kobo bigint not null default 0 check(balance_kobo>=0), currency text not null default 'NGN' check(currency='NGN'), updated_at timestamptz not null default now());
create table public.wallet_transactions(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.customer_wallets,kind text not null check(kind in ('funding','order_payment','refund')),amount_kobo bigint not null check(amount_kobo<>0),reference text not null unique,balance_after_kobo bigint not null check(balance_after_kobo>=0),created_at timestamptz not null default now());
create table public.wallet_funding_requests(reference text primary key,user_id uuid not null references auth.users,provider text not null check(provider in ('paystack','flutterwave')),amount_kobo bigint not null check(amount_kobo>0),status text not null default 'pending' check(status in ('pending','success')),gateway_id text,checkout_url text,created_at timestamptz not null default now(),unique(provider,gateway_id));
create table public.wallet_settings(id boolean primary key default true check(id),enabled boolean not null default false,minimum_kobo bigint not null default 10000,maximum_kobo bigint not null default 50000000,check(minimum_kobo>0 and maximum_kobo>=minimum_kobo));
insert into public.wallet_settings default values;
insert into public.payment_providers(code,name,enabled) values('wallet','Chopinz Wallet',false) on conflict do nothing;
alter table public.customer_wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.wallet_funding_requests enable row level security;
alter table public.wallet_settings enable row level security;
revoke all on public.customer_wallets,public.wallet_transactions,public.wallet_funding_requests,public.wallet_settings from public,anon,authenticated;
grant select,insert,update on public.customer_wallets,public.wallet_funding_requests,public.wallet_settings to service_role;
grant select,insert on public.wallet_transactions to service_role;
create function public.wallet_credit_funding(p_provider text,p_reference text,p_gateway_id text,p_amount bigint,p_currency text) returns jsonb language plpgsql set search_path='' as $$
declare f public.wallet_funding_requests%rowtype; b bigint; begin
select * into f from public.wallet_funding_requests where reference=p_reference and provider=p_provider for update;
if not found or p_amount is distinct from f.amount_kobo or p_currency is distinct from 'NGN' or coalesce(p_gateway_id,'')='' then raise exception 'Funding verification mismatch'; end if;
if f.status='success' then return jsonb_build_object('status','success','reused',true); end if;
insert into public.customer_wallets(user_id) values(f.user_id) on conflict do nothing;
update public.customer_wallets set balance_kobo=balance_kobo+f.amount_kobo,updated_at=now() where user_id=f.user_id returning balance_kobo into b;
insert into public.wallet_transactions(user_id,kind,amount_kobo,reference,balance_after_kobo) values(f.user_id,'funding',f.amount_kobo,f.reference,b);
update public.wallet_funding_requests set status='success',gateway_id=p_gateway_id where reference=f.reference;
return jsonb_build_object('status','success','balance_kobo',b); end $$;
create function public.wallet_pay_order(p_user uuid,p_order uuid) returns jsonb language plpgsql set search_path='' as $$
declare o public.orders%rowtype; b bigint; pid uuid; ref text; result jsonb; begin
select * into o from public.orders where id=p_order and user_id=p_user and checkout for update;
if not found then raise exception 'Order unavailable'; end if;
ref:='CZW-ORDER-'||o.id;
if exists(select 1 from public.wallet_transactions where reference=ref and user_id=p_user) then return jsonb_build_object('status','success','reused',true); end if;
if not (select enabled from public.wallet_settings) or o.status<>'pending_payment' or o.expires_at<=now() or o.currency<>'NGN' or o.total_kobo<=0 then raise exception 'Wallet payment unavailable'; end if;
-- Avoid charging a wallet while an external payment may still be in flight.
if exists(select 1 from public.payment_transactions t join public.payments p on p.id=t.payment_id where p.order_id=o.id and t.provider<>'wallet') then raise exception 'External payment already initiated; reconcile before using wallet'; end if;
update public.customer_wallets set balance_kobo=balance_kobo-o.total_kobo,updated_at=now() where user_id=p_user and balance_kobo>=o.total_kobo returning balance_kobo into b;
if not found then raise exception 'Insufficient wallet balance'; end if;
insert into public.payments(order_id,provider,amount_kobo,currency) values(o.id,'wallet',o.total_kobo,o.currency) on conflict(order_id) do nothing;
select id into pid from public.payments where order_id=o.id;
insert into public.payment_transactions(payment_id,provider_reference,provider) values(pid,ref,'wallet');
result:=public.checkout_settle('wallet',ref,ref,o.total_kobo,o.currency);
if result->>'status' is distinct from 'success' then raise exception 'Order settlement failed'; end if;
insert into public.wallet_transactions(user_id,kind,amount_kobo,reference,balance_after_kobo) values(p_user,'order_payment',-o.total_kobo,ref,b);
return result||jsonb_build_object('balance_kobo',b); end $$;
revoke all on function public.wallet_credit_funding(text,text,text,bigint,text),public.wallet_pay_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.wallet_credit_funding(text,text,text,bigint,text),public.wallet_pay_order(uuid,uuid) to service_role;
-- Existing finance confirmation atomically credits wallet-funded refunds.
create or replace function public.finance_transition(p_actor uuid,p_entity text,p_id uuid,p_action text,p_reference text,p_note text) returns jsonb language plpgsql set search_path='' as $$
declare bid uuid; st text; a bigint; sid uuid; pid uuid; oid uuid; total bigint; refunded bigint; dest jsonb; bank uuid; begin
if not exists(select 1 from public.user_roles where user_id=p_actor and role='admin') then raise exception 'Admin required'; end if;
if p_entity='payout' then select business_id into bid from public.seller_payouts where id=p_id; elsif p_entity='refund' then select s.business_id into bid from public.refunds r join public.seller_orders s on s.id=r.seller_order_id where r.id=p_id; else raise exception 'Invalid entity'; end if;
if bid is null then raise exception 'Request not found'; end if;
perform pg_advisory_xact_lock(hashtextextended('finance:'||bid::text,0));
if p_entity='payout' then select status,amount_kobo,destination,bank_account_id into st,a,dest,bank from public.seller_payouts where id=p_id for update;
else select r.status,r.seller_debit_kobo,r.seller_order_id,r.payment_id,p.order_id into st,a,sid,pid,oid from public.refunds r join public.payments p on p.id=r.payment_id where r.id=p_id; perform 1 from public.orders where id=oid for update; perform 1 from public.refunds where id=p_id for update; end if;
if p_action='approve' and st='requested' then st:='approved';
elsif p_action='reject' and st in ('requested','approved') then st:='rejected';
elsif p_action='claim' and st='approved' then
 if p_entity='payout' then
 if not (select payouts_enabled from public.finance_settings) or not exists(select 1 from public.businesses where id=bid and verification_status='approved') or not exists(select 1 from public.business_bank_accounts where id=bank and status='verified' and recipient_reference=dest->>'recipient_reference') or (public.finance_balance(bid)->>'deficit_kobo')::bigint>0 then raise exception 'Payout no longer eligible'; end if;
 else if not (select refunds_enabled from public.finance_settings) then raise exception 'Refunds disabled'; end if; end if;
 st:='processing';
elsif p_action='unknown' and st='processing' then st:='unknown';
elsif p_action in ('confirm','fail') and st in ('processing','unknown') then
 if coalesce(length(trim(p_note)),0)<10 or coalesce(length(trim(p_reference)),0)<3 then raise exception 'External evidence and reference required'; end if;
 st:=case when p_action='confirm' then 'success' else 'failed' end;
else raise exception 'Invalid financial transition'; end if;
if p_entity='payout' then
 update public.seller_payouts set status=st,updated_at=now(),approved_by=case when p_action='approve' then p_actor else approved_by end,provider_reference=case when p_action in ('confirm','fail') then p_reference else provider_reference end where id=p_id;
 if st='success' then insert into public.seller_ledger(business_id,kind,amount_kobo,reference) values(bid,'payout',-a,'finance-payout:'||p_id); end if;
else
 update public.refunds set status=st,updated_at=now(),provider_reference=case when p_action in ('confirm','fail') then p_reference else provider_reference end where id=p_id;
 if st='success' then
 if exists(select 1 from public.payments where id=pid and provider='wallet') then
  insert into public.customer_wallets(user_id) select user_id from public.orders where id=oid on conflict do nothing;
  update public.customer_wallets set balance_kobo=balance_kobo+(select amount_kobo from public.refunds where id=p_id),updated_at=now() where user_id=(select user_id from public.orders where id=oid);
  insert into public.wallet_transactions(user_id,kind,amount_kobo,reference,balance_after_kobo) select w.user_id,'refund',r.amount_kobo,'CZW-REFUND-'||r.id,w.balance_kobo from public.customer_wallets w join public.orders o on o.user_id=w.user_id join public.refunds r on r.id=p_id where o.id=oid;
 end if;
 insert into public.seller_ledger(business_id,seller_order_id,kind,amount_kobo,reference) values(bid,sid,'refund',-a,'finance-refund:'||p_id);
 select amount_kobo into total from public.payments where id=pid;
 select coalesce(sum(amount_kobo),0) into refunded from public.refunds where payment_id=pid and status='success';
 update public.payments set status=case when refunded=total then 'refunded' else 'partially_refunded' end where id=pid;
 -- Keep fulfilment lifecycle separate; full refund requires operations review before any restock/cancellation.
 end if;
end if;
insert into public.finance_audit(actor_id,entity,entity_id,action,note) values(p_actor,p_entity,p_id,p_action,p_note);
return jsonb_build_object('id',p_id,'status',st); end $$;
commit;
notify pgrst,'reload schema';
