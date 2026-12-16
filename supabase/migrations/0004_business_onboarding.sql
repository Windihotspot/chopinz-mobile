alter table public.businesses add column publication_status text not null default 'draft' check(publication_status in ('draft','published','paused','suspended'));
update public.businesses set publication_status='published' where verification_status='approved';
alter table public.businesses add column updated_at timestamptz not null default now();
create table public.business_settings(business_id uuid primary key references public.businesses on delete cascade, currency text not null default 'NGN' check(currency='NGN'), timezone text not null default 'Africa/Lagos', minimum_order_kobo bigint not null default 0 check(minimum_order_kobo>=0), cancellation_policy text, return_policy text, updated_at timestamptz not null default now());
create table public.business_legal_details(business_id uuid primary key references public.businesses on delete cascade, legal_name text not null, business_type text not null check(business_type in ('individual','registered_business','company')), registration_number text);
create table public.business_onboarding(business_id uuid primary key references public.businesses on delete cascade, status text not null default 'in_progress' check(status in ('in_progress','submitted','completed','changes_requested')), submitted_at timestamptz, updated_at timestamptz not null default now());
create table public.business_verification_history(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses,actor_id uuid references auth.users,status text not null,notes text,created_at timestamptz default now());
create table public.business_bank_accounts(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses,bank_code text not null,account_last4 text not null check(account_last4 ~ '^[0-9]{4}$'),account_name text not null,provider text not null,recipient_reference text not null, status text not null default 'pending' check(status in ('pending','verified','rejected','disabled')),created_at timestamptz default now(),unique(provider,recipient_reference));
alter table public.business_settings enable row level security;
alter table public.business_legal_details enable row level security;
alter table public.business_onboarding enable row level security;
alter table public.business_verification_history enable row level security;
alter table public.business_bank_accounts enable row level security;
insert into public.business_settings(business_id) select id from public.businesses on conflict do nothing;
insert into public.business_onboarding(business_id,status) select id,case when verification_status='approved' then 'completed' else 'in_progress' end from public.businesses on conflict do nothing;
insert into public.business_members(business_id,user_id,role) select id,owner_id,'owner' from public.businesses on conflict(business_id,user_id) do update set role='owner';
create or replace function public.business_create(p_user uuid,p_name text,p_slug text,p_category uuid,p_description text,p_phone text) returns uuid language plpgsql security definer set search_path='' as $$ declare bid uuid; begin
if p_user is null or coalesce(length(trim(p_name)),0)<2 or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug)>80 then raise exception 'Invalid business details'; end if;
if not exists(select 1 from public.business_categories where id=p_category and active) then raise exception 'Invalid category'; end if;
insert into public.businesses(owner_id,name,slug,category_id,description,phone) values(p_user,p_name,p_slug,p_category,p_description,p_phone) returning id into bid;
insert into public.business_members values(bid,p_user,'owner'); insert into public.business_settings(business_id) values(bid); insert into public.business_onboarding(business_id) values(bid);
insert into public.audit_logs(actor_id,action,entity,entity_id) values(p_user,'create','business',bid); return bid; end $$;
revoke all on function public.business_create(uuid,text,text,uuid,text,text) from public,anon,authenticated; grant execute on function public.business_create(uuid,text,text,uuid,text,text) to service_role;
create or replace function public.business_transition(p_user uuid,p_business uuid,p_action text,p_notes text default null) returns jsonb language plpgsql security definer set search_path='' as $$ declare b public.businesses%rowtype; begin
select * into b from public.businesses where id=p_business for update; if not found then raise exception 'Business not found'; end if;
if p_action in ('approve','reject','suspend') then if not private.is_admin(p_user) then raise exception 'Access denied'; end if; else if not private.is_member(p_user,p_business,array['owner']) then raise exception 'Access denied'; end if; end if;
case p_action
when 'submit' then if b.verification_status not in ('pending','rejected') or not exists(select 1 from public.business_onboarding where business_id=b.id and status in ('in_progress','changes_requested')) or not exists(select 1 from public.business_legal_details where business_id=b.id) or not exists(select 1 from public.business_locations where business_id=b.id) or not exists(select 1 from public.business_documents where business_id=b.id) then raise exception 'Incomplete onboarding or invalid state'; end if; update public.businesses set verification_status='pending' where id=b.id; update public.business_onboarding set status='submitted',submitted_at=now() where business_id=b.id;
when 'approve' then if b.verification_status<>'pending' or not exists(select 1 from public.business_onboarding where business_id=b.id and status='submitted') then raise exception 'Not submitted'; end if; update public.businesses set verification_status='approved' where id=b.id; update public.business_onboarding set status='completed' where business_id=b.id;
when 'reject' then if b.verification_status<>'pending' or not exists(select 1 from public.business_onboarding where business_id=b.id and status='submitted') or coalesce(length(trim(p_notes)),0)=0 then raise exception 'Submitted business and reason required'; end if; update public.businesses set verification_status='rejected',publication_status='draft' where id=b.id; update public.business_onboarding set status='changes_requested' where business_id=b.id;
when 'publish' then if b.verification_status<>'approved' or not exists(select 1 from public.business_locations where business_id=b.id and (pickup_enabled or delivery_enabled)) or not exists(select 1 from public.products where business_id=b.id and status='active') then raise exception 'Store not ready'; end if; update public.businesses set publication_status='published' where id=b.id;
when 'pause' then if b.publication_status<>'published' then raise exception 'Store not published'; end if; update public.businesses set publication_status='paused' where id=b.id;
when 'suspend' then update public.businesses set verification_status='suspended',publication_status='suspended' where id=b.id;
else raise exception 'Invalid action'; end case;
insert into public.business_verification_history(business_id,actor_id,status,notes) values(b.id,p_user,p_action,p_notes); insert into public.audit_logs(actor_id,action,entity,entity_id) values(p_user,p_action,'business',b.id); return (select to_jsonb(x) from public.businesses x where id=b.id); end $$;
revoke all on function public.business_transition(uuid,uuid,text,text) from public,anon,authenticated; grant execute on function public.business_transition(uuid,uuid,text,text) to service_role;
drop policy public_businesses on public.businesses; create policy public_businesses on public.businesses for select to anon,authenticated using(verification_status='approved' and publication_status='published');

create or replace function public.checkout_create(p_user uuid,p_key text,p_lines jsonb,p_fulfillment jsonb)
returns jsonb language plpgsql security definer set search_path=public,private as $$
declare v_order uuid;v_ref text;v_line jsonb;v_group record;v_variant record;v_qty int;v_price bigint;v_sub bigint:=0;v_total bigint;v_seller uuid;v_commission bigint;v_delivery bigint;v_address jsonb;v_method text;v_quote uuid;v_discount bigint:=0;v_groups jsonb:='{}'::jsonb;v_group_key text;v_detail jsonb;v_business uuid;v_location uuid;v_existing uuid;
begin
 if p_user is null or p_key is null or p_lines is null or length(p_key)<8 or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 or jsonb_array_length(p_lines)>100 then raise exception 'Invalid checkout request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key,0));
 select id into v_existing from public.orders where user_id=p_user and idempotency_key=p_key;
 if v_existing is not null then return jsonb_build_object('order_id',v_existing,'reused',true);end if;
 if exists(select 1 from jsonb_array_elements(p_lines) x where (x->>'quantity') is null or (x->>'quantity')::int not between 1 and 1000) then raise exception 'Invalid quantity'; end if;
 -- Lock variants/inventory in deterministic order to reduce deadlocks.
 for v_line in select jsonb_build_object('location_id',x->>'location_id','variant_id',x->>'variant_id','quantity',sum((x->>'quantity')::int)) from jsonb_array_elements(p_lines) x group by x->>'location_id',x->>'variant_id' order by x->>'location_id',x->>'variant_id' loop
   v_qty:=(v_line->>'quantity')::int;
   if v_qty is null or v_qty<1 or v_qty>1000 then raise exception 'Invalid quantity';end if;
   select v.id,v.options,v.price_kobo,v.minimum_quantity,v.maximum_quantity,v.active,p.name,p.status,p.business_id,l.business_id as location_business,b.verification_status,b.publication_status,b.commission_bps
   into v_variant from public.product_variants v join public.products p on p.id=v.product_id join public.business_locations l on l.id=(v_line->>'location_id')::uuid join public.businesses b on b.id=p.business_id where v.id=(v_line->>'variant_id')::uuid;
   if not found or not v_variant.active or v_variant.status<>'active' or v_variant.verification_status<>'approved' or v_variant.publication_status<>'published' or v_variant.business_id<>v_variant.location_business or v_qty<v_variant.minimum_quantity or (v_variant.maximum_quantity is not null and v_qty>v_variant.maximum_quantity) then raise exception 'Product unavailable';end if;
   update public.inventory set reserved=reserved+v_qty where location_id=(v_line->>'location_id')::uuid and variant_id=(v_line->>'variant_id')::uuid and on_hand-reserved>=v_qty;
   if not found then raise exception 'Insufficient inventory';end if;
   select coalesce((select pt.unit_price_kobo from public.price_tiers pt where pt.variant_id=v_variant.id and pt.min_quantity<=v_qty order by pt.min_quantity desc limit 1),v_variant.price_kobo) into v_price;
   v_group_key:=v_line->>'location_id';v_detail:=coalesce(v_groups->v_group_key,jsonb_build_object('business_id',v_variant.business_id,'subtotal',0,'items','[]'::jsonb));
   v_detail:=jsonb_set(v_detail,'{subtotal}',to_jsonb((v_detail->>'subtotal')::bigint+v_price*v_qty));
   v_detail:=jsonb_set(v_detail,'{items}',(v_detail->'items')||jsonb_build_array(jsonb_build_object('variant_id',v_variant.id,'product_name',v_variant.name,'quantity',v_qty,'unit_price',v_price,'options',coalesce(v_variant.options,'{}'::jsonb))));
   v_groups:=jsonb_set(v_groups,array[v_group_key],v_detail);v_sub:=v_sub+v_price*v_qty;
 end loop;
 v_ref:='CHP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,14));
 insert into public.orders(user_id,reference,subtotal_kobo,total_kobo,idempotency_key) values(p_user,v_ref,v_sub,v_sub,p_key) returning id into v_order;
 for v_group in select key,value from jsonb_each(v_groups) loop
   v_location:=v_group.key::uuid;v_business:=(v_group.value->>'business_id')::uuid;
   v_method:=coalesce(p_fulfillment->v_group.key->>'method','pickup');
   if v_method not in ('pickup','delivery') then raise exception 'Invalid fulfillment method';end if;
   if v_method='pickup' and not exists(select 1 from public.business_locations where id=v_location and pickup_enabled) then raise exception 'Pickup unavailable';end if;
   if v_method='delivery' then
     if not exists(select 1 from public.business_locations where id=v_location and delivery_enabled) then raise exception 'Delivery unavailable';end if;
     v_quote:=(p_fulfillment->v_group.key->>'quote_id')::uuid;
     select q.amount_kobo into v_delivery from public.delivery_quotes q where q.id=v_quote and q.location_id=v_location and q.customer_id=p_user and q.expires_at>now();
     if not found then raise exception 'Valid delivery quote required';end if;
     select to_jsonb(a) into v_address from public.customer_addresses a join public.delivery_quotes q on q.address_id=a.id where q.id=v_quote and a.user_id=p_user;
     if v_address is null then raise exception 'Delivery address required';end if;
   else v_delivery:=0;v_address:=null;end if;
   select round((v_group.value->>'subtotal')::bigint*b.commission_bps/10000.0)::bigint into v_commission from public.businesses b where b.id=v_business;
   insert into public.seller_orders(order_id,business_id,location_id,fulfillment_method,address_snapshot,subtotal_kobo,delivery_kobo,commission_kobo)
   values(v_order,v_business,v_location,v_method,v_address,(v_group.value->>'subtotal')::bigint,v_delivery,v_commission) returning id into v_seller;
   insert into public.order_items(seller_order_id,variant_id,product_name,variant_options,quantity,unit_price_kobo,line_total_kobo)
   select v_seller,(x->>'variant_id')::uuid,x->>'product_name',coalesce(x->'options','{}'::jsonb),(x->>'quantity')::int,(x->>'unit_price')::bigint,(x->>'quantity')::int*(x->>'unit_price')::bigint from jsonb_array_elements(v_group.value->'items') x;
   insert into public.commissions(seller_order_id,amount_kobo,rate_bps) select v_seller,v_commission,commission_bps from public.businesses where id=v_business;
   update public.orders set delivery_kobo=delivery_kobo+v_delivery,total_kobo=total_kobo+v_delivery where id=v_order;
 end loop;
 return jsonb_build_object('order_id',v_order,'reference',v_ref,'total_kobo',(select total_kobo from public.orders where id=v_order),'reused',false);
end $$;

