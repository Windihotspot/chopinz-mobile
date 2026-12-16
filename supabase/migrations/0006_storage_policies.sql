insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('business-media','business-media',true,5242880,array['image/jpeg','image/png','image/webp']),
('product-media','product-media',true,10485760,array['image/jpeg','image/png','image/webp']),
('business-documents','business-documents',false,10485760,array['application/pdf','image/jpeg','image/png']) on conflict(id) do nothing;
create or replace function public.can_manage_business_storage(p_path text) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.business_members m where m.business_id::text=split_part(p_path,'/',1) and m.user_id=auth.uid() and m.role in ('owner','manager')) $$;
revoke all on function public.can_manage_business_storage(text) from public,anon; grant execute on function public.can_manage_business_storage(text) to authenticated;
create policy chopinz_media_insert on storage.objects for insert to authenticated with check(bucket_id in ('business-media','product-media','business-documents') and public.can_manage_business_storage(name));
create policy chopinz_media_update on storage.objects for update to authenticated using(bucket_id in ('business-media','product-media') and public.can_manage_business_storage(name)) with check(bucket_id in ('business-media','product-media') and public.can_manage_business_storage(name));
create policy chopinz_media_delete on storage.objects for delete to authenticated using(bucket_id in ('business-media','product-media') and public.can_manage_business_storage(name));
create policy chopinz_documents_read on storage.objects for select to authenticated using(bucket_id='business-documents' and public.can_manage_business_storage(name));
create policy chopinz_media_read on storage.objects for select to authenticated using(bucket_id in ('business-media','product-media') and public.can_manage_business_storage(name));
