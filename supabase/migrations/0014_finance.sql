begin;
-- Existing ledger remains the source of sale and commission entries.
-- Refuse ambiguous historical financial operations rather than double count them.
do $$ begin if exists(select 1 from public.refunds) or exists(select 1 from public.seller_payouts) then raise exception 'Reconcile existing refunds and payouts before installing finance'; end if; end $$;
create table public.finance_settings(id boolean primary key default true check(id), hold_days integer not null default 7 check(hold_days between 0 and 90), minimum_payout_kobo bigint not null default 100000 check(minimum_payout_kobo>0), payouts_enabled boolean not null default false, refunds_enabled boolean not null default false);
insert into public.finance_settings default values;
alter table public.seller_payouts add column bank_account_id uuid references public.business_bank_accounts, add column requested_by uuid references auth.users, add column request_key text, add column destination jsonb, add column updated_at timestamptz not null default now();
alter table public.refunds add column requested_by uuid references auth.users, add column request_key text, add column updated_at timestamptz not null default now(), add column seller_debit_kobo bigint not null default 0;
create unique index finance_payout_key on public.seller_payouts(business_id,request_key);
create unique index finance_refund_key on public.refunds(requested_by,request_key);
create unique index finance_payout_reference on public.seller_payouts(provider,provider_reference) where provider_reference is not null;
create unique index finance_refund_reference on public.refunds(provider_reference) where provider_reference is not null;
create table public.finance_audit(id bigint generated always as identity primary key, actor_id uuid not null references auth.users, entity text not null, entity_id uuid not null, action text not null, note text, created_at timestamptz not null default now());
alter table public.finance_settings enable row level security;
alter table public.finance_audit enable row level security;
revoke all on public.finance_settings,public.finance_audit,public.seller_payouts,public.refunds,public.seller_ledger from anon,authenticated;
grant select,insert,update on public.finance_settings,public.finance_audit,public.seller_payouts,public.refunds,public.seller_ledger to service_role;
grant usage,select on sequence public.finance_audit_id_seq,public.seller_ledger_id_seq to service_role;
create function public.finance_balance(p_business uuid) returns jsonb language sql stable set search_path='' as $$
with credits as (select coalesce(sum(l.amount_kobo),0) total,coalesce(sum(l.amount_kobo) filter(where l.kind in ('sale','commission') and (s.status not in ('completed','delivered') or s.fulfilment_updated_at + make_interval(days=>f.hold_days)>now() or exists(select 1 from public.fulfilment_issues i where i.seller_order_id=s.id and i.status='open'))),0) held from public.seller_ledger l left join public.seller_orders s on s.id=l.seller_order_id cross join public.finance_settings f where l.business_id=p_business),
reserved as (select coalesce(sum(amount_kobo),0) amount from public.seller_payouts where business_id=p_business and status in ('requested','approved','processing','unknown')),
refund_hold as (select coalesce(sum(r.seller_debit_kobo),0) amount from public.refunds r join public.seller_orders s on s.id=r.seller_order_id where s.business_id=p_business and r.status in ('requested','approved','processing','unknown'))
select jsonb_build_object('currency','NGN','ledger_balance_kobo',total,'pending_kobo',held,'withdrawal_reserved_kobo',reserved.amount,'refund_reserved_kobo',refund_hold.amount,'available_kobo',greatest(0,total-held-reserved.amount-refund_hold.amount),'deficit_kobo',greatest(0,-(total-held-reserved.amount-refund_hold.amount))) from credits,reserved,refund_hold $$;
create function public.finance_request_payout(p_actor uuid,p_business uuid,p_bank uuid,p_amount bigint,p_key text) returns jsonb language plpgsql set search_path='' as $$
declare b record; a record; f record; r public.seller_payouts%rowtype; begin
perform pg_advisory_xact_lock(hashtextextended('finance:'||p_business::text,0));
select * into b from public.businesses where id=p_business for update;
if not found or not exists(select 1 from public.business_members where business_id=p_business and user_id=p_actor and role='owner') then raise exception 'Business access denied'; end if;
select * into r from public.seller_payouts where business_id=p_business and request_key=p_key;
if found then if r.amount_kobo<>p_amount or r.bank_account_id<>p_bank then raise exception 'Idempotency key conflict'; end if; return jsonb_build_object('id',r.id,'status',r.status,'reused',true); end if;
select * into f from public.finance_settings;
if not f.payouts_enabled or b.verification_status<>'approved' then raise exception 'Withdrawals unavailable'; end if;
if p_amount is null or p_amount<f.minimum_payout_kobo or p_amount>(public.finance_balance(p_business)->>'available_kobo')::bigint then raise exception 'Insufficient available balance or below minimum'; end if;
select * into a from public.business_bank_accounts where id=p_bank and business_id=p_business and status='verified'; if not found then raise exception 'Verified bank account required'; end if;
insert into public.seller_payouts(business_id,amount_kobo,bank_account_id,requested_by,request_key,provider,destination) values(p_business,p_amount,p_bank,p_actor,p_key,a.provider,jsonb_build_object('recipient_reference',a.recipient_reference,'account_last4',a.account_last4,'bank_code',a.bank_code,'account_name',a.account_name)) returning * into r;
insert into public.finance_audit(actor_id,entity,entity_id,action) values(p_actor,'payout',r.id,'requested'); return jsonb_build_object('id',r.id,'status',r.status); end $$;
create function public.finance_request_refund(p_actor uuid,p_seller_order uuid,p_amount bigint,p_reason text,p_key text) returns jsonb language plpgsql set search_path='' as $$
declare s record; o record; p record; r public.refunds%rowtype; used bigint; begin
select * into s from public.seller_orders where id=p_seller_order; if not found then raise exception 'Order unavailable'; end if;
perform pg_advisory_xact_lock(hashtextextended('finance:'||s.business_id::text,0));
select * into o from public.orders where id=s.order_id for update;
if o.user_id<>p_actor and not exists(select 1 from public.business_members where business_id=s.business_id and user_id=p_actor and role='owner') and not exists(select 1 from public.user_roles where user_id=p_actor and role='admin') then raise exception 'Order access denied'; end if;
select * into r from public.refunds where requested_by=p_actor and request_key=p_key; if found then if r.seller_order_id<>p_seller_order or r.amount_kobo<>p_amount then raise exception 'Idempotency key conflict'; end if; return jsonb_build_object('id',r.id,'status',r.status,'reused',true); end if;
if not (select refunds_enabled from public.finance_settings) then raise exception 'Refund requests disabled'; end if;
select * into p from public.payments where order_id=o.id and status in ('success','partially_refunded'); if not found or o.currency<>'NGN' or o.discount_kobo<>0 then raise exception 'Payment not eligible'; end if;
if not exists(select 1 from public.payment_transactions where payment_id=p.id and status='success' and verified_at is not null) then raise exception 'Verified payment required'; end if;
select coalesce(sum(amount_kobo),0) into used from public.refunds where seller_order_id=s.id and status not in ('rejected','failed');
if p_amount is null or p_amount<=0 or p_amount>s.subtotal_kobo+s.delivery_kobo-used then raise exception 'Refund exceeds seller order balance'; end if;
select coalesce(sum(amount_kobo),0) into used from public.refunds where payment_id=p.id and status not in ('rejected','failed'); if p_amount>p.amount_kobo-used then raise exception 'Refund exceeds payment balance'; end if;
-- Conservative seller debit: merchandise first, commission not reversed until separate reviewed adjustment.
select coalesce(sum(seller_debit_kobo),0) into used from public.refunds where seller_order_id=s.id and status not in ('rejected','failed');
insert into public.refunds(payment_id,seller_order_id,amount_kobo,reason,requested_by,request_key,seller_debit_kobo) values(p.id,s.id,p_amount,p_reason,p_actor,p_key,least(p_amount,greatest(0,s.subtotal_kobo-used))) returning * into r;
insert into public.finance_audit(actor_id,entity,entity_id,action) values(p_actor,'refund',r.id,'requested'); return jsonb_build_object('id',r.id,'status',r.status); end $$;
create function public.finance_transition(p_actor uuid,p_entity text,p_id uuid,p_action text,p_reference text,p_note text) returns jsonb language plpgsql set search_path='' as $$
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
 insert into public.seller_ledger(business_id,seller_order_id,kind,amount_kobo,reference) values(bid,sid,'refund',-a,'finance-refund:'||p_id);
 select amount_kobo into total from public.payments where id=pid;
 select coalesce(sum(amount_kobo),0) into refunded from public.refunds where payment_id=pid and status='success';
 update public.payments set status=case when refunded=total then 'refunded' else 'partially_refunded' end where id=pid;
 -- Keep fulfilment lifecycle separate; full refund requires operations review before any restock/cancellation.
 end if;
end if;
insert into public.finance_audit(actor_id,entity,entity_id,action,note) values(p_actor,p_entity,p_id,p_action,p_note);
return jsonb_build_object('id',p_id,'status',st); end $$;
revoke all on function public.finance_balance(uuid),public.finance_request_payout(uuid,uuid,uuid,bigint,text),public.finance_request_refund(uuid,uuid,bigint,text,text),public.finance_transition(uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.finance_balance(uuid),public.finance_request_payout(uuid,uuid,uuid,bigint,text),public.finance_request_refund(uuid,uuid,bigint,text,text),public.finance_transition(uuid,text,uuid,text,text,text) to service_role;
commit;
