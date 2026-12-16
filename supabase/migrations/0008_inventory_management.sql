begin;
alter table public.inventory add column low_stock_threshold int not null default 5 check(low_stock_threshold>=0),add column updated_at timestamptz not null default now();
create table public.inventory_transfers(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses,from_location_id uuid not null references public.business_locations,to_location_id uuid not null references public.business_locations,actor_id uuid not null,created_at timestamptz not null default now(),check(from_location_id<>to_location_id));
create table public.inventory_transfer_items(id uuid primary key default gen_random_uuid(),transfer_id uuid not null references public.inventory_transfers,variant_id uuid not null references public.product_variants,quantity int not null check(quantity>0));
create table public.product_availability(id uuid primary key default gen_random_uuid(),location_id uuid not null references public.business_locations on delete cascade,variant_id uuid not null references public.product_variants on delete cascade,available boolean not null default true,unique(location_id,variant_id));
create trigger availability_scope before insert or update on public.product_availability for each row execute function private.check_location_variant();
create function public.inventory_adjust(p_business uuid,p_actor uuid,p_location uuid,p_variant uuid,p_delta int,p_reason text,p_threshold int default null) returns jsonb language plpgsql set search_path='' as $$ declare r public.inventory;begin
if not exists(select 1 from public.business_members where business_id=p_business and user_id=p_actor and role in ('owner','manager')) or not exists(select 1 from public.business_locations l join public.products p on p.business_id=l.business_id join public.product_variants v on v.product_id=p.id where l.business_id=p_business and l.id=p_location and v.id=p_variant) then raise exception 'Inventory access denied';end if;
if p_delta is null or p_reason is null or length(trim(p_reason))=0 then raise exception 'Adjustment reason required';end if;
insert into public.inventory(location_id,variant_id) values(p_location,p_variant) on conflict do nothing;
update public.inventory set on_hand=on_hand+p_delta,low_stock_threshold=coalesce(p_threshold,low_stock_threshold),updated_at=now() where location_id=p_location and variant_id=p_variant and on_hand::bigint+p_delta>=reserved returning * into r;
if not found then raise exception 'Insufficient available stock';end if;
if p_delta<>0 then insert into public.inventory_movements(location_id,variant_id,delta,reason,actor_id) values(p_location,p_variant,p_delta,p_reason,p_actor);end if;return to_jsonb(r);end $$;
create function public.inventory_transfer(p_business uuid,p_actor uuid,p_from uuid,p_to uuid,p_variant uuid,p_quantity int) returns uuid language plpgsql set search_path='' as $$ declare tid uuid;begin
if p_from=p_to or p_quantity is null or p_quantity<=0 then raise exception 'Invalid transfer';end if;
-- Lock both rows in consistent order; rollback all changes if either adjustment fails.
if p_from<p_to then perform public.inventory_adjust(p_business,p_actor,p_from,p_variant,0,'transfer');perform public.inventory_adjust(p_business,p_actor,p_to,p_variant,0,'transfer');else perform public.inventory_adjust(p_business,p_actor,p_to,p_variant,0,'transfer');perform public.inventory_adjust(p_business,p_actor,p_from,p_variant,0,'transfer');end if;
insert into public.inventory_transfers(business_id,from_location_id,to_location_id,actor_id) values(p_business,p_from,p_to,p_actor) returning id into tid;
perform public.inventory_adjust(p_business,p_actor,p_from,p_variant,-p_quantity,'transfer:'||tid::text);perform public.inventory_adjust(p_business,p_actor,p_to,p_variant,p_quantity,'transfer:'||tid::text);
insert into public.inventory_transfer_items(transfer_id,variant_id,quantity) values(tid,p_variant,p_quantity);return tid;end $$;
revoke all on function public.inventory_adjust(uuid,uuid,uuid,uuid,int,text,int),public.inventory_transfer(uuid,uuid,uuid,uuid,uuid,int) from public,anon,authenticated;
grant execute on function public.inventory_adjust(uuid,uuid,uuid,uuid,int,text,int),public.inventory_transfer(uuid,uuid,uuid,uuid,uuid,int) to service_role;
create view public.inventory_alerts with (security_invoker=true) as select i.*,l.business_id,i.on_hand-i.reserved as available_quantity from public.inventory i join public.business_locations l on l.id=i.location_id where i.on_hand-i.reserved<=i.low_stock_threshold;
do $$ declare t text;begin foreach t in array array['inventory_transfers','inventory_transfer_items','product_availability'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);end loop;end $$;
revoke all on public.inventory_alerts from anon,authenticated;
grant usage on schema public to service_role;
grant select,insert,update,delete on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
alter default privileges for role postgres in schema public grant select,insert,update,delete on tables to service_role;
alter default privileges for role postgres in schema public grant usage,select on sequences to service_role;
commit;
notify pgrst,'reload schema';
create function private.check_reservation_availability() returns trigger language plpgsql set search_path='' as $$ begin if new.reserved>old.reserved and exists(select 1 from public.product_availability where location_id=new.location_id and variant_id=new.variant_id and not available) then raise exception 'Product unavailable at this location';end if;return new;end $$;
create trigger reservation_availability before update of reserved on public.inventory for each row execute function private.check_reservation_availability();
