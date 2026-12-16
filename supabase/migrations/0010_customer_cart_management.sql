begin;
-- Keep original cart identity for compatibility with checkout. Modifier choices are preview-only.
alter table public.cart_items add column if not exists modifier_ids uuid[] not null default '{}';
create table public.cart_merge_requests(user_id uuid not null references auth.users on delete cascade,request_id uuid not null,created_at timestamptz not null default now(),primary key(user_id,request_id));
alter table public.cart_merge_requests enable row level security;
revoke all on public.cart_merge_requests from public,anon,authenticated;
grant select,insert,delete on public.cart_merge_requests to service_role;
-- Force mutations through validated service RPCs.
revoke insert,update,delete on public.carts,public.cart_items from anon,authenticated;
create function public.marketplace_cart_mutate(p_user uuid,p_action text,p_lines jsonb,p_request uuid default null) returns uuid language plpgsql set search_path='' as $$
declare cid uuid; x jsonb; vid uuid; lid uuid; qty int; oldqty int; mods uuid[]; v record; s record; begin
if p_user is null or p_action not in ('set','add','remove','clear','merge') or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines)>100 then raise exception 'Invalid cart request'; end if;
insert into public.carts(user_id) values(p_user) on conflict(user_id) do nothing;
select id into cid from public.carts where user_id=p_user for update;
if p_action='merge' then if p_request is null then raise exception 'Merge request ID required'; end if; insert into public.cart_merge_requests(user_id,request_id) values(p_user,p_request) on conflict do nothing; if not found then return cid; end if; end if;
if p_action='clear' then delete from public.cart_items where cart_id=cid; return cid; end if;
for x in select value from jsonb_array_elements(p_lines) loop
vid=(x->>'variant_id')::uuid; lid=(x->>'location_id')::uuid;
if p_action='remove' then delete from public.cart_items where cart_id=cid and variant_id=vid and location_id=lid; continue; end if;
qty=(x->>'quantity')::int; if qty is null or qty<1 or qty>1000 then raise exception 'Invalid quantity'; end if;
select coalesce(array_agg(distinct value::uuid order by value::uuid),'{}') into mods from jsonb_array_elements_text(coalesce(x->'modifier_ids','[]'));
if cardinality(mods)>30 then raise exception 'Too many modifiers'; end if;
select * into v from public.product_variants where id=vid and active;
select * into s from public.marketplace_stock_view where variant_id=vid and location_id=lid;
if not found or not s.available then raise exception 'Product unavailable'; end if;
select quantity into oldqty from public.cart_items where cart_id=cid and variant_id=vid and location_id=lid;
if p_action in ('add','merge') then qty=qty+coalesce(oldqty,0); end if;
if qty>1000 or qty<coalesce(v.minimum_quantity,1) or qty>coalesce(v.maximum_quantity,1000) or qty>s.available_quantity then raise exception 'Quantity exceeds availability or limits'; end if;
if exists(select 1 from unnest(mods) m(id) where not exists(select 1 from public.modifier_options o join public.product_modifiers pm on pm.group_id=o.group_id where o.id=m.id and o.active and pm.product_id=v.product_id)) then raise exception 'Invalid modifier'; end if;
if exists(select 1 from public.product_modifiers pm join public.modifier_groups g on g.id=pm.group_id where pm.product_id=v.product_id and (select count(*) from public.modifier_options o where o.group_id=g.id and o.id=any(mods)) not between g.min_selections and g.max_selections) then raise exception 'Invalid modifier selection count'; end if;
if p_action in ('add','merge') and oldqty is not null and exists(select 1 from public.cart_items where cart_id=cid and variant_id=vid and location_id=lid and modifier_ids<>mods) then raise exception 'Different customisation already in cart; edit or remove existing line'; end if;
insert into public.cart_items(cart_id,variant_id,location_id,quantity,modifier_ids) values(cid,vid,lid,qty,mods) on conflict(cart_id,variant_id,location_id) do update set quantity=excluded.quantity,modifier_ids=excluded.modifier_ids;
end loop;
if (select count(*) from public.cart_items where cart_id=cid)>100 then raise exception 'Cart line limit exceeded'; end if;
return cid; end $$;
revoke all on function public.marketplace_cart_mutate(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_cart_mutate(uuid,text,jsonb,uuid) to service_role;
commit;
notify pgrst,'reload schema';
