create or replace function public.on_auth_user_created() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.profiles(id,full_name,phone) values(new.id,new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'phone') on conflict do nothing; return new; end $$;
update public.profiles p set phone=u.raw_user_meta_data->>'phone' from auth.users u where p.id=u.id and p.phone is null;
create index if not exists business_members_user_idx on public.business_members(user_id);
create index if not exists business_locations_business_idx on public.business_locations(business_id);
create index if not exists orders_expiry_idx on public.orders(expires_at) where status='pending_payment';
alter table public.product_variants add constraint variant_quantity_bounds check(maximum_quantity is null or maximum_quantity>=minimum_quantity) not valid;
alter table public.order_items add constraint order_item_amounts check(quantity>0 and unit_price_kobo>=0 and line_total_kobo=quantity*unit_price_kobo) not valid;
alter table public.orders add constraint order_amounts check(subtotal_kobo>=0 and delivery_kobo>=0 and discount_kobo>=0 and total_kobo=subtotal_kobo+delivery_kobo-discount_kobo) not valid;
create or replace function private.check_location_variant() returns trigger language plpgsql set search_path='' as $$ begin if not exists(select 1 from public.business_locations l join public.products p on p.business_id=l.business_id join public.product_variants v on v.product_id=p.id where l.id=new.location_id and v.id=new.variant_id) then raise exception 'Variant does not belong to location business'; end if; return new; end $$;
create trigger inventory_business_guard before insert or update of location_id,variant_id on public.inventory for each row execute function private.check_location_variant();
create trigger cart_business_guard before insert or update of location_id,variant_id on public.cart_items for each row execute function private.check_location_variant();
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
   select v.id,v.options,v.price_kobo,v.minimum_quantity,v.maximum_quantity,v.active,p.name,p.status,p.business_id,l.business_id as location_business,b.verification_status,b.commission_bps
   into v_variant from public.product_variants v join public.products p on p.id=v.product_id join public.business_locations l on l.id=(v_line->>'location_id')::uuid join public.businesses b on b.id=p.business_id where v.id=(v_line->>'variant_id')::uuid;
   if not found or not v_variant.active or v_variant.status<>'active' or v_variant.verification_status<>'approved' or v_variant.business_id<>v_variant.location_business or v_qty<v_variant.minimum_quantity or (v_variant.maximum_quantity is not null and v_qty>v_variant.maximum_quantity) then raise exception 'Product unavailable';end if;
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

revoke all on function public.checkout_create(uuid,text,jsonb,jsonb) from public,anon,authenticated; grant execute on function public.checkout_create(uuid,text,jsonb,jsonb) to service_role;
