import { handle, reply, readJson, HttpError, requireMethod } from './https.ts'
import { requireBusiness, uuid, required, query, fields } from './sellerAuth.ts'
import { getAdminClient } from './supabaseAdmin.ts'
type DB = ReturnType<typeof getAdminClient>
function checked<T>(r:{data:T,error:unknown}):T { if(r.error){console.error('Phase 2 database error',r.error);const e=r.error as {code?:string,message?:string};throw new HttpError(e.code==='23505'?409:['P0001','23503','23514','22P02','23502'].includes(e.code??'')?400:500,e.code==='P0001'?e.message??'Invalid operation':'Database operation failed')}return r.data }
function integer(v:unknown,min=0){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min)throw new HttpError(400,'Invalid integer');return v}
async function owned(db:DB,table:string,id:string,key:string,value:string){const row=checked(await db.from(table).select('*').eq('id',id).eq(key,value).maybeSingle());if(!row)throw new HttpError(404,'Record not found');return row}
const specs:Record<string,{table:string,parent?:string,keys:string[],required:string[],immutable?:boolean}>={
 products:{table:'products',keys:['name','slug','description','unit','attributes','preparation_minutes','category_id','seller_category_id'],required:['name','slug']},
 categories:{table:'seller_categories',keys:['name','slug','active'],required:['name','slug']},
 collections:{table:'collections',keys:['name','slug','description','active'],required:['name','slug']},
 'collection-products':{table:'collection_products',parent:'collection_id',keys:['product_id','sort_order'],required:['product_id'],immutable:true},
 variants:{table:'product_variants',parent:'product_id',keys:['sku','options','price_kobo','compare_at_kobo','minimum_quantity','maximum_quantity','active'],required:[]},
 'price-tiers':{table:'price_tiers',parent:'variant_id',keys:['min_quantity','unit_price_kobo'],required:[]},
 media:{table:'product_images',parent:'product_id',keys:['storage_path','media_type','sort_order'],required:['storage_path']},
 'product-options':{table:'product_options',parent:'product_id',keys:['name'],required:['name']},
 'option-values':{table:'product_option_values',parent:'option_id',keys:['value'],required:['value']},
 modifiers:{table:'modifier_groups',keys:['name','min_selections','max_selections'],required:['name']},
 'modifier-options':{table:'modifier_options',parent:'group_id',keys:['name','price_kobo','active'],required:['name']},
 'product-modifiers':{table:'product_modifiers',parent:'product_id',keys:['group_id'],required:['group_id'],immutable:true},
}
export function catalogue(kind:string){return handle(async(req,cors)=>{
 requireMethod(req,'GET','POST','PATCH','DELETE');const b=req.method==='GET'?{}:await readJson(req);const val=(k:string)=>b[k]??query(req,k);const bid=uuid(val('business_id'));const {db,user}=await requireBusiness(req,bid,req.method==='GET'?['owner','manager','staff']:['owner','manager']);
 const page=Number(query(req,'page')??1),limit=Number(query(req,'limit')??50);if(!Number.isInteger(page)||page<1||page>100000||!Number.isInteger(limit)||limit<1||limit>100)throw new HttpError(400,'Invalid pagination');
 const product=async(id:unknown)=>owned(db,'products',uuid(id),'business_id',bid);
 const location=async(id:unknown)=>owned(db,'business_locations',uuid(id),'business_id',bid);
 const variant=async(id:unknown)=>{const v=checked(await db.from('product_variants').select('*').eq('id',uuid(id)).maybeSingle());if(!v)throw new HttpError(404,'Variant not found');await product(v.product_id);return v};
 if(['inventory','inventory-movements','inventory-transfers','inventory-alerts','availability'].includes(kind)){
  if(req.method==='GET'){
   if(kind==='inventory-transfers'){const r=await db.from('inventory_transfers').select('*,inventory_transfer_items(*)',{count:'exact'}).eq('business_id',bid).order('created_at',{ascending:false}).range((page-1)*limit,page*limit-1);return reply(cors,{items:checked(r),total:r.count,page,limit})}
   const loc=checked(await db.from('business_locations').select('id').eq('business_id',bid))??[];const ids=loc.map(x=>x.id);if(!ids.length)return reply(cors,{items:[],total:0,page,limit});
   const table=kind==='inventory'?'inventory':kind==='inventory-movements'?'inventory_movements':kind==='inventory-alerts'?'inventory_alerts':'product_availability';let q=db.from(table).select('*',{count:'exact'}).in('location_id',ids);if(val('location_id'))q=q.eq('location_id',uuid(val('location_id')));if(val('variant_id'))q=q.eq('variant_id',uuid(val('variant_id')));const r=await q.order(kind==='inventory-movements'?'id':'location_id',{ascending:kind!=='inventory-movements'}).range((page-1)*limit,page*limit-1);return reply(cors,{items:checked(r),total:r.count,page,limit});
  }
  if(kind==='inventory'&&req.method==='POST'){const delta=b.delta;if(typeof delta!=='number'||!Number.isSafeInteger(delta)||Math.abs(delta)>2147483647)throw new HttpError(400,'Invalid delta');return reply(cors,{item:checked(await db.rpc('inventory_adjust',{p_business:bid,p_actor:user.id,p_location:uuid(b.location_id),p_variant:uuid(b.variant_id),p_delta:delta,p_reason:required(b.reason,200),p_threshold:b.low_stock_threshold===undefined?null:integer(b.low_stock_threshold)}))})}
  if(kind==='inventory-transfers'&&req.method==='POST')return reply(cors,{transfer_id:checked(await db.rpc('inventory_transfer',{p_business:bid,p_actor:user.id,p_from:uuid(b.from_location_id),p_to:uuid(b.to_location_id),p_variant:uuid(b.variant_id),p_quantity:integer(b.quantity,1)}))},201);
  if(kind==='availability'&&req.method==='POST'){await location(b.location_id);await variant(b.variant_id);if(typeof b.available!=='boolean')throw new HttpError(400,'Availability required');return reply(cors,{item:checked(await db.from('product_availability').upsert({location_id:uuid(b.location_id),variant_id:uuid(b.variant_id),available:b.available},{onConflict:'location_id,variant_id'}).select().single())})}
  throw new HttpError(405,'Method not allowed');
 }
 const s=specs[kind];if(!s)throw new HttpError(404,'Unknown resource');const key=s.parent??'business_id';const parent=s.parent?uuid(val(key)):bid;
 if(key==='product_id')await product(parent);if(key==='variant_id')await variant(parent);if(key==='collection_id')await owned(db,'collections',parent,'business_id',bid);if(key==='group_id')await owned(db,'modifier_groups',parent,'business_id',bid);if(key==='option_id'){const o=checked(await db.from('product_options').select('*').eq('id',parent).maybeSingle());if(!o)throw new HttpError(404,'Option not found');await product(o.product_id)}
 if(req.method==='GET'){let q=db.from(s.table).select('*',{count:'exact'}).eq(key,parent);if(val('id'))q=q.eq('id',uuid(val('id')));if(kind==='products'){if(val('status'))q=q.eq('status',String(val('status')));if(val('search'))q=q.ilike('name',`%${String(val('search')).slice(0,100)}%`)}const r=await q.order('id').range((page-1)*limit,page*limit-1);return reply(cors,{items:checked(r),total:r.count,page,limit})}
 if(kind==='products'&&b.action==='status'&&req.method==='PATCH')return reply(cors,{item:checked(await db.rpc('catalogue_publish',{p_business:bid,p_product:uuid(b.id),p_status:b.status}))});
 if(kind==='media'&&b.action==='primary'&&req.method==='PATCH'){await owned(db,s.table,uuid(b.id),key,parent);checked(await db.rpc('catalogue_primary_media',{p_product:parent,p_media:uuid(b.id)}));return reply(cors,{success:true})}
 const patch=fields(b,s.keys);if(req.method==='POST')for(const k of s.required)patch[k]=required(b[k],k==='storage_path'?500:150);
 if(kind==='products'&&patch.seller_category_id)await owned(db,'seller_categories',uuid(patch.seller_category_id),'business_id',bid);
 if(kind==='collection-products'&&patch.product_id)await product(patch.product_id);if(kind==='product-modifiers'&&patch.group_id)await owned(db,'modifier_groups',uuid(patch.group_id),'business_id',bid);
 if(kind==='media'&&patch.storage_path){const path=String(patch.storage_path);if(!path.startsWith(`${bid}/`)||path.includes('..'))throw new HttpError(400,'Invalid media path')}
 for(const k of ['price_kobo','compare_at_kobo','unit_price_kobo','minimum_quantity','maximum_quantity','min_quantity','preparation_minutes','min_selections','max_selections','sort_order'])if(patch[k]!==undefined&&patch[k]!==null)integer(patch[k],['minimum_quantity','maximum_quantity','min_quantity'].includes(k)?1:0);
 if(req.method==='POST')return reply(cors,{item:checked(await db.from(s.table).insert({...patch,[key]:parent}).select().single())},201);
 const id=uuid(val('id'));await owned(db,s.table,id,key,parent);
 if(req.method==='DELETE'){if(kind==='products'||kind==='variants')throw new HttpError(400,'Archive product or deactivate variant instead');checked(await db.from(s.table).delete().eq(key,parent).eq('id',id));return reply(cors,{success:true})}
 if(s.immutable)throw new HttpError(405,'Remove and recreate assignment');if(kind==='products')patch.updated_at=new Date().toISOString();return reply(cors,{item:checked(await db.from(s.table).update(patch).eq(key,parent).eq('id',id).select().single())});
})}
