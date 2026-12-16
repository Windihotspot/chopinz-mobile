import ApiService from '@/services/api'
import { supabase } from '@/services/supabase'
export type Row = Record<string, any>
export const catalogue = {
 list: (resource:string,business_id:string,params:Row={}) => ApiService.get<{items:Row[],total:number,page:number,limit:number}>(`/seller-${resource}`,{params:{...params,business_id}}),
 create: (resource:string,business_id:string,data:Row) => ApiService.post<{item:Row}>(`/seller-${resource}`,{...data,business_id}),
 update: (resource:string,business_id:string,data:Row) => ApiService.patch<{item:Row}>(`/seller-${resource}`,{...data,business_id}),
 remove: (resource:string,business_id:string,data:Row) => ApiService.delete(`/seller-${resource}`,{data:{...data,business_id}}),
 async all(resource:string,business:string,params:Row={}) { const rows:Row[]=[]; for(let page=1;;page++){const r=await catalogue.list(resource,business,{...params,page,limit:100});rows.push(...r.items);if(r.items.length<100||rows.length>=r.total)return rows} },
 async upload(business:string,file:File){if(!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(file.type)||file.size>20*1024*1024)throw new Error('Choose a JPG, PNG, WebP, MP4 or WebM up to 20 MB');const path=`${business}/${crypto.randomUUID()}.${file.type.split('/')[1].replace('jpeg','jpg')}`;const {error}=await supabase.storage.from('product-media').upload(path,file);if(error)throw error;return path},
 url:(path:string)=>supabase.storage.from('product-media').getPublicUrl(path).data.publicUrl
}
export const money=(v:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(v/100)
export const slug=(s:string)=>s.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export const errorMessage=(e:any)=>e?.response?.data?.error||e?.message||'Something went wrong'
