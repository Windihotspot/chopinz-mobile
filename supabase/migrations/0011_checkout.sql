begin;
-- Do not mix legacy reservations with the new lifecycle.
do $$ begin if exists(select 1 from public.orders where status='pending_payment') then raise exception 'Resolve legacy pending orders before Phase 4'; end if; end $$;
alter table public.orders add column checkout boolean not null default false, add column checkout_request jsonb;
alter table public.order_items add column modifiers_snapshot jsonb not null default '[]';
alter table public.seller_orders add column delivery_quote_id uuid references public.delivery_quotes;
create table public.checkout_reservations(order_id uuid references public.orders,location_id uuid,variant_id uuid,quantity int not null check(quantity>0),state text not null default 'held' check(state in ('held','consumed','released')),primary key(order_id,location_id,variant_id),foreign key(location_id,variant_id) references public.inventory(location_id,variant_id));
create table public.payment_exceptions(id bigint generated always as identity primary key,transaction_id uuid not null unique references public.payment_transactions,reason text not null,created_at timestamptz default now(),resolved_at timestamptz);
alter table public.checkout_reservations enable row level security;
alter table public.payment_exceptions enable row level security;
revoke all on public.checkout_reservations,public.payment_exceptions from public,anon,authenticated;
grant select,insert,update,delete on public.checkout_reservations,public.payment_exceptions to service_role;
grant usage,select on all sequences in schema public to service_role;
create function public.checkout_checkout(p_user uuid,p_key text,p_fulfillment jsonb,p_commit boolean,p_expected bigint default null) returns jsonb language plpgsql set search_path='' as $$
declare cid uuid; oid uuid; existing record; l record; g record; f jsonb; a jsonb; q record; mods jsonb; extra bigint; unit bigint; subtotal bigint:=0; delivery bigint:=0; groups jsonb:='{}'; lines jsonb:='[]'; result jsonb; sid uuid; k text; d jsonb; fee bigint; minorder bigint; begin
if p_user is null or length(coalesce(p_key,'')) not between 8 and 100 or jsonb_typeof(p_fulfillment) is distinct from 'object' then raise exception 'Invalid checkout request'; end if;
perform pg_advisory_xact_lock(hashtextextended(p_user::text,4));
if p_commit then select * into existing from public.orders where user_id=p_user and idempotency_key=p_key; if found then if not existing.checkout or existing.checkout_request<>p_fulfillment or existing.total_kobo is distinct from p_expected then raise exception 'Idempotency key conflict'; end if; return jsonb_build_object('order_id',existing.id,'reference',existing.reference,'total_kobo',existing.total_kobo,'reused',true); end if; end if;
select id into cid from public.carts where user_id=p_user for update;
if cid is null or not exists(select 1 from public.cart_items where cart_id=cid) then raise exception 'Cart is empty'; end if;
for l in select c.*,v.options,v.price_kobo,v.minimum_quantity,v.maximum_quantity,v.active,p.name,p.id product_id,p.business_id,p.status,b.commission_bps,b.verification_status,b.publication_status,loc.business_id location_business,loc.is_open,loc.pickup_enabled,loc.delivery_enabled from public.cart_items c join public.product_variants v on v.id=c.variant_id join public.products p on p.id=v.product_id join public.businesses b on b.id=p.business_id join public.business_locations loc on loc.id=c.location_id where c.cart_id=cid order by c.location_id,c.variant_id loop
if not l.active or l.status<>'active' or l.verification_status<>'approved' or l.publication_status<>'published' or l.business_id<>l.location_business or not coalesce(l.is_open,false) or l.quantity not between l.minimum_quantity and coalesce(l.maximum_quantity,1000) then raise exception 'Product unavailable'; end if;
perform 1 from public.inventory where location_id=l.location_id and variant_id=l.variant_id and on_hand-reserved>=l.quantity for update; if not found then raise exception 'Insufficient stock'; end if;
if exists(select 1 from public.product_availability where location_id=l.location_id and variant_id=l.variant_id and not available) then raise exception 'Product unavailable at location'; end if;
select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'price_kobo',o.price_kobo) order by o.id),'[]'),coalesce(sum(o.price_kobo),0) into mods,extra from public.modifier_options o join public.product_modifiers pm on pm.group_id=o.group_id where pm.product_id=l.product_id and o.active and o.id=any(l.modifier_ids);
if jsonb_array_length(mods)<>cardinality(l.modifier_ids) or exists(select 1 from public.product_modifiers pm join public.modifier_groups mg on mg.id=pm.group_id where pm.product_id=l.product_id and (select count(*) from public.modifier_options o where o.group_id=mg.id and o.active and o.id=any(l.modifier_ids)) not between mg.min_selections and mg.max_selections) then raise exception 'Invalid modifiers'; end if;
select unit_price_kobo into unit from public.price_tiers where variant_id=l.variant_id and min_quantity<=l.quantity order by min_quantity desc limit 1; unit:=coalesce(unit,l.price_kobo)+extra;
k:=l.location_id::text; if not groups ? k then
f:=p_fulfillment->k; a:=null; fee:=0;
if f->>'method'='pickup' and l.pickup_enabled then null;
elsif f->>'method'='delivery' and l.delivery_enabled then
select dq.* into q from public.delivery_quotes dq where dq.id=(f->>'quote_id')::uuid and dq.customer_id=p_user and dq.location_id=l.location_id and dq.expires_at>now(); if not found then raise exception 'Valid delivery quote required'; end if;
select to_jsonb(ca)-'user_id' into a from public.customer_addresses ca where ca.id=q.address_id and ca.user_id=p_user; if a is null then raise exception 'Address unavailable'; end if; fee:=q.amount_kobo;
else raise exception 'Fulfillment required for every location'; end if;
groups:=groups||jsonb_build_object(k,jsonb_build_object('business_id',l.business_id,'method',f->>'method','address',a,'quote_id',case when f->>'method'='delivery' then f->>'quote_id' else null end,'delivery',fee,'subtotal',0,'rate',l.commission_bps)); delivery:=delivery+fee; end if;
groups:=jsonb_set(groups,array[k,'subtotal'],to_jsonb((groups->k->>'subtotal')::bigint+unit*l.quantity)); subtotal:=subtotal+unit*l.quantity;
lines:=lines||jsonb_build_array(jsonb_build_object('location_id',l.location_id,'variant_id',l.variant_id,'name',l.name,'options',l.options,'quantity',l.quantity,'unit',unit,'modifiers',mods));
end loop;
for g in select value->>'business_id' business_id,sum((value->>'subtotal')::bigint) amount from jsonb_each(groups) group by value->>'business_id' loop select minimum_order_kobo into minorder from public.business_settings where business_id=g.business_id::uuid; if g.amount<coalesce(minorder,0) then raise exception 'Seller minimum order not met'; end if; end loop;
result:=jsonb_build_object('subtotal_kobo',subtotal,'delivery_kobo',delivery,'discount_kobo',0,'total_kobo',subtotal+delivery,'currency','NGN','groups',(select jsonb_object_agg(key,value-'rate') from jsonb_each(groups)),'lines',lines);
if not p_commit then return result; end if;
if p_expected is distinct from subtotal+delivery or subtotal+delivery<=0 then raise exception 'Checkout total changed or invalid'; end if;
insert into public.orders(user_id,reference,subtotal_kobo,delivery_kobo,total_kobo,idempotency_key,checkout,checkout_request) values(p_user,'CZ-'||gen_random_uuid()::text,subtotal,delivery,subtotal+delivery,p_key,true,p_fulfillment) returning id into oid;
for k,d in select key,value from jsonb_each(groups) loop
fee:=((d->>'subtotal')::bigint*(d->>'rate')::int)/10000;
insert into public.seller_orders(order_id,business_id,location_id,fulfillment_method,address_snapshot,subtotal_kobo,delivery_kobo,commission_kobo,delivery_quote_id) values(oid,(d->>'business_id')::uuid,k::uuid,d->>'method',d->'address',(d->>'subtotal')::bigint,(d->>'delivery')::bigint,fee,(d->>'quote_id')::uuid) returning id into sid;
insert into public.commissions values(sid,fee,(d->>'rate')::int);
for f in select value from jsonb_array_elements(lines) where value->>'location_id'=k loop
insert into public.order_items(seller_order_id,variant_id,product_name,variant_options,quantity,unit_price_kobo,line_total_kobo,modifiers_snapshot) values(sid,(f->>'variant_id')::uuid,f->>'name',f->'options',(f->>'quantity')::int,(f->>'unit')::bigint,(f->>'unit')::bigint*(f->>'quantity')::int,f->'modifiers');
update public.inventory set reserved=reserved+(f->>'quantity')::int where location_id=k::uuid and variant_id=(f->>'variant_id')::uuid;
insert into public.checkout_reservations(order_id,location_id,variant_id,quantity) values(oid,k::uuid,(f->>'variant_id')::uuid,(f->>'quantity')::int);
end loop; end loop;
delete from public.cart_items where cart_id=cid;
return result||jsonb_build_object('order_id',oid,'reference',(select reference from public.orders where id=oid)); end $$;
revoke all on function public.checkout_checkout(uuid,text,jsonb,boolean,bigint) from public,anon,authenticated;
grant execute on function public.checkout_checkout(uuid,text,jsonb,boolean,bigint) to service_role;
commit;
