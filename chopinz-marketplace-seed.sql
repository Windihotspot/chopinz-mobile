-- DEVELOPMENT / STAGING ONLY. Replace the email below with an existing test account.
-- No auth users, bank accounts, payment records or orders are created.
BEGIN;
DO $seed$
DECLARE
  owner_email text := 'REPLACE_WITH_TEST_ACCOUNT_EMAIL';
  uid uuid; b uuid; loc uuid; bc uuid; cat uuid; sc uuid; coll uuid; prod uuid; v uuid; opt uuid; mg uuid;
  s record; p record; n integer;
BEGIN
  SELECT id INTO uid FROM auth.users WHERE lower(email)=lower(owner_email);
  IF uid IS NULL THEN RAISE EXCEPTION 'Set owner_email to an existing test account email'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('chopinz-demo-marketplace'));
  FOR s IN SELECT * FROM (VALUES
    ('demo-chophouse','ChopHouse Kitchen','Restaurants','Lekki','Prepared meals','Demo pickup point, Lekki',6.4474,3.4723),
    ('demo-freshmart','FreshMart Grocery','Groceries','Ikeja','Fresh groceries','Demo pickup point, Ikeja',6.6018,3.3515),
    ('demo-urban-essentials','Urban Essentials','Retail','Yaba','Household essentials','Demo pickup point, Yaba',6.5095,3.3711)
  ) AS x(slug,name,category,city,section,address,lat,lng) LOOP
    IF EXISTS(SELECT 1 FROM public.businesses WHERE slug=s.slug) THEN
      RAISE EXCEPTION 'Demo slug % already exists; seed is intentionally one-time to preserve stock and orders',s.slug;
    END IF;
    INSERT INTO public.business_categories(name,active) VALUES(s.category,true) ON CONFLICT(name) DO NOTHING;
    SELECT id INTO bc FROM public.business_categories WHERE name=s.category AND active;
    IF bc IS NULL THEN RAISE EXCEPTION 'Business category % is inactive',s.category; END IF;
    INSERT INTO public.categories(name,slug,active) VALUES(s.section,s.slug||'-category',true) ON CONFLICT(slug) DO NOTHING;
    SELECT id INTO cat FROM public.categories WHERE slug=s.slug||'-category' AND active;
    IF cat IS NULL THEN RAISE EXCEPTION 'Demo category inactive'; END IF;
    INSERT INTO public.businesses(owner_id,category_id,name,slug,description,verification_status,publication_status,commission_bps)
      VALUES(uid,bc,s.name,s.slug,'Fictional Chopinz test store — not a real merchant','approved','published',500) RETURNING id INTO b;
    INSERT INTO public.business_members(business_id,user_id,role) VALUES(b,uid,'owner');
    INSERT INTO public.business_settings(business_id,minimum_order_kobo) VALUES(b,0);
    INSERT INTO public.business_legal_details(business_id,legal_name,business_type) VALUES(b,s.name||' (Demo)','individual');
    INSERT INTO public.business_onboarding(business_id,status,submitted_at) VALUES(b,'completed',now());
    INSERT INTO public.business_verification_history(business_id,actor_id,status,notes) VALUES(b,uid,'approved','Development seed only');
    INSERT INTO public.business_locations(business_id,name,address,city,state,latitude,longitude,pickup_enabled,delivery_enabled,is_open)
      VALUES(b,s.city||' Demo Branch',s.address,s.city,'Lagos',s.lat,s.lng,true,false,true) RETURNING id INTO loc;
    INSERT INTO public.seller_categories(business_id,name,slug) VALUES(b,s.section,'main') RETURNING id INTO sc;
    INSERT INTO public.collections(business_id,name,slug,description) VALUES(b,'Popular picks','popular','Demo bestselling products') RETURNING id INTO coll;
    FOR p IN SELECT * FROM (VALUES
      ('demo-chophouse','jollof-chicken','Jollof Rice & Chicken',4500,'portion',20),
      ('demo-chophouse','fried-rice','Fried Rice & Beef',4000,'portion',20),
      ('demo-chophouse','shawarma','Chicken Shawarma',3500,'portion',15),
      ('demo-chophouse','plantain','Fried Plantain',1200,'portion',10),
      ('demo-chophouse','zobo','Zobo Drink',800,'bottle',0),
      ('demo-freshmart','rice','Local Rice 1kg',2200,'bag',0),
      ('demo-freshmart','eggs','Eggs (6 pack)',1800,'pack',0),
      ('demo-freshmart','tomatoes','Fresh Tomatoes 500g',1000,'pack',0),
      ('demo-freshmart','milk','Milk 1L',2500,'carton',0),
      ('demo-freshmart','bananas','Banana Bunch',1200,'bunch',0),
      ('demo-urban-essentials','soap','Bath Soap',900,'bar',0),
      ('demo-urban-essentials','detergent','Laundry Detergent 500g',1800,'pack',0),
      ('demo-urban-essentials','tissue','Tissue Rolls (4 pack)',2200,'pack',0),
      ('demo-urban-essentials','dishwash','Dishwashing Liquid',1500,'bottle',0),
      ('demo-urban-essentials','bottle','Reusable Water Bottle',3500,'each',0)
    ) AS y(store,slug,name,price,unit,prep) WHERE store=s.slug LOOP
      INSERT INTO public.products(business_id,category_id,seller_category_id,name,slug,description,unit,preparation_minutes,status)
        VALUES(b,cat,sc,p.name,p.slug,'Demo catalogue item: '||p.name,p.unit,p.prep,'draft') RETURNING id INTO prod;
      INSERT INTO public.collection_products(collection_id,product_id) VALUES(coll,prod);
      FOR n IN 1..(CASE WHEN p.slug IN ('jollof-chicken','bottle') THEN 2 ELSE 1 END) LOOP
        INSERT INTO public.product_variants(product_id,sku,options,price_kobo,minimum_quantity,maximum_quantity,active)
          VALUES(prod,upper(p.slug)||'-'||n,CASE WHEN p.slug IN ('jollof-chicken','bottle') THEN jsonb_build_object('Size',CASE WHEN n=1 THEN 'Regular' ELSE 'Large' END) ELSE '{}'::jsonb END,(p.price+CASE WHEN n=2 THEN 1000 ELSE 0 END)*100,1,20,true) RETURNING id INTO v;
        INSERT INTO public.inventory(location_id,variant_id,on_hand,reserved,low_stock_threshold) VALUES(loc,v,50,0,5);
        INSERT INTO public.inventory_movements(location_id,variant_id,delta,reason,actor_id) VALUES(loc,v,50,'demo_seed',uid);
        INSERT INTO public.product_availability(location_id,variant_id,available) VALUES(loc,v,true);
        IF p.slug='soap' THEN INSERT INTO public.price_tiers(variant_id,min_quantity,unit_price_kobo) VALUES(v,5,80000); END IF;
      END LOOP;
      IF p.slug IN ('jollof-chicken','bottle') THEN
        INSERT INTO public.product_options(product_id,name) VALUES(prod,'Size') RETURNING id INTO opt;
        INSERT INTO public.product_option_values(option_id,value) VALUES(opt,'Regular'),(opt,'Large');
      END IF;
      IF p.slug='jollof-chicken' THEN
        INSERT INTO public.modifier_groups(business_id,name,min_selections,max_selections) VALUES(b,'Extras',0,2) RETURNING id INTO mg;
        INSERT INTO public.modifier_options(group_id,name,price_kobo) VALUES(mg,'Extra plantain',50000),(mg,'Extra chicken',150000);
        INSERT INTO public.product_modifiers(product_id,group_id) VALUES(prod,mg);
      END IF;
      PERFORM public.catalogue_publish(b,prod,'active');
    END LOOP;
  END LOOP;
END $seed$;
COMMIT;
-- Verify marketplace visibility and stock.
SELECT s.name,s.slug,count(DISTINCT p.id) AS products,count(DISTINCT st.variant_id) AS variants,sum(st.available_quantity) AS available_units
FROM public.marketplace_store_view s JOIN public.marketplace_product_view p ON p.business_id=s.id JOIN public.marketplace_stock_view st ON st.product_id=p.id
WHERE s.slug IN ('demo-chophouse','demo-freshmart','demo-urban-essentials') AND st.available
GROUP BY s.name,s.slug ORDER BY s.name;
