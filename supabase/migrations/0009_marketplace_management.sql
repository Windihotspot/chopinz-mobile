begin;
-- Fail early if phase 2 is incomplete.
do $$ declare t text; begin foreach t in array array['seller_categories','collections','collection_products','product_options','product_option_values','modifier_groups','modifier_options','product_modifiers','product_availability'] loop if to_regclass('public.'||t) is null then raise exception 'Missing prerequisite table: %',t; end if; end loop; end $$;
create index if not exists marketplace_business_idx on public.businesses(category_id,name,id) where verification_status='approved' and publication_status='published';
create index if not exists marketplace_product_idx on public.products(business_id,name,id) where status='active';
create index if not exists marketplace_location_idx on public.business_locations(business_id,city,state);
create index if not exists marketplace_recent_idx on public.recently_viewed(user_id,viewed_at desc);
create index if not exists marketplace_notification_idx on public.notifications(user_id,created_at desc);
-- Service-only projections: explicit public fields, never owner or commission data.
create view public.marketplace_store_view with (security_invoker=true) as
select id,name,slug,description,category_id,logo_path,cover_path,phone from public.businesses where verification_status='approved' and publication_status='published';
create view public.marketplace_product_view with (security_invoker=true) as
select p.id,p.business_id,p.name,p.slug,p.description,p.category_id,p.seller_category_id,p.unit,p.preparation_minutes,p.created_at,b.slug as store_slug,b.name as store_name,
(select min(v.price_kobo) from public.product_variants v where v.product_id=p.id and v.active) as price_kobo,
(select i.storage_path from public.product_images i where i.product_id=p.id and i.media_type='image' order by i.is_primary desc,i.sort_order,i.id limit 1) as image_path
from public.products p join public.marketplace_store_view b on b.id=p.business_id where p.status='active' and exists(select 1 from public.product_variants v where v.product_id=p.id and v.active);
create view public.marketplace_stock_view with (security_invoker=true) as
select v.id as variant_id,p.id as product_id,p.business_id,l.id as location_id, greatest(coalesce(i.on_hand-i.reserved,0),0) as available_quantity,coalesce(a.available,true) and coalesce(l.is_open,false) and (coalesce(l.pickup_enabled,false) or coalesce(l.delivery_enabled,false)) as available
from public.marketplace_product_view p join public.product_variants v on v.product_id=p.id and v.active join public.business_locations l on l.business_id=p.business_id left join public.inventory i on i.location_id=l.id and i.variant_id=v.id left join public.product_availability a on a.location_id=l.id and a.variant_id=v.id;
revoke all on public.marketplace_store_view,public.marketplace_product_view,public.marketplace_stock_view from public,anon,authenticated;
grant select on public.marketplace_store_view,public.marketplace_product_view,public.marketplace_stock_view to service_role;
-- Public reads go through safe Edge Function projections; prevent raw seller data exposure.
revoke select on public.businesses,public.business_locations,public.products,public.product_variants,public.product_images,public.price_tiers from anon,authenticated;
grant usage on schema public to service_role;
grant select,insert,update,delete on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
commit;
notify pgrst,'reload schema';
