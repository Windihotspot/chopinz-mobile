import ApiService from '@/services/api'
import { supabase } from '@/services/supabase'
export interface Business { id:string; name:string; slug:string; description:string|null; phone:string|null; logo_path:string|null; cover_path:string|null; verification_status:string; publication_status:string; business_onboarding?: {status:string}; business_legal_details?: {legal_name:string; business_type:string; registration_number:string|null} }
export interface Membership {role:string; business:Business}
export interface Location {id:string; name:string; address:string; city:string|null; state:string|null; delivery_enabled:boolean; pickup_enabled:boolean; is_open:boolean; operating_hours?:Record<string,unknown>}
export interface Account {id:string; bank_code:string; account_last4:string; account_name:string; status:string}
export interface Verification {onboarding:{status:string}; documents:{id:string;kind:string;storage_path:string;status:string}[]; history:{id:string;status:string;notes:string|null;created_at:string}[]}
export interface Settings {minimum_order_kobo:number; cancellation_policy:string|null;return_policy:string|null;currency:string;timezone:string}
export interface Me {user:{id:string;email:string};profile:{full_name:string;phone:string}|null;memberships:Membership[];roles:{role:string}[];is_seller:boolean}
const params=(id:string)=>({params:{business_id:id}})
const patch=(url:string,id:string,data:Record<string,unknown>)=>ApiService.patch(url,{...data,business_id:id})
const post=(url:string,id:string,data:Record<string,unknown>)=>ApiService.post(url,{...data,business_id:id})
export const BusinessService={
 me:()=>ApiService.get<Me>('/auth-me'),
 categories:()=>ApiService.get<{categories:{id:string;name:string}[]}>('/business-categories',{headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY}}),
 create:(data:{name:string;slug:string;category_id:string;description?:string;phone?:string})=>ApiService.post<{business_id:string}>('/business-onboard',data),
 list:()=>ApiService.get<{businesses:Membership[]}>('/seller-businesses'),
 get:(id:string)=>ApiService.get<{business:Business}>('/seller-businesses',params(id)),
 update:(id:string,data:Record<string,unknown>)=>patch('/seller-businesses',id,data),
 locations:(id:string)=>ApiService.get<{locations:Location[]}>('/seller-locations',params(id)),
 createLocation:(id:string,data:Record<string,unknown>)=>post('/seller-locations',id,data),
 updateLocation:(id:string,lid:string,data:Record<string,unknown>)=>patch('/seller-locations',id,{...data,location_id:lid}),
 verification:(id:string)=>ApiService.get<Verification>('/business-verification',params(id)),
 verifyAction:(id:string,action:string,data:Record<string,unknown>={})=>post('/business-verification',id,{...data,action}),
 accounts:(id:string)=>ApiService.get<{accounts:Account[]}>('/business-bank-accounts',params(id)),
 addAccount:(id:string,bank_code:string,account_number:string)=>post('/business-bank-accounts',id,{bank_code,account_number}),
 disableAccount:(id:string,account_id:string)=>patch('/business-bank-accounts',id,{account_id}),
 settings:(id:string)=>ApiService.get<{settings:Settings}>('/business-settings',params(id)),
 saveSettings:(id:string,data:Record<string,unknown>)=>patch('/business-settings',id,data),
 async upload(id:string,bucket:'business-media'|'business-documents',file:File,folder='') {const allowed=bucket==='business-media'?['image/jpeg','image/png','image/webp']:['application/pdf','image/jpeg','image/png']; if(!allowed.includes(file.type)||file.size>(bucket==='business-media'?5:10)*1024*1024)throw new Error('Unsupported file type or size'); const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'} as Record<string,string>)[file.type];const path=[id,folder,`${crypto.randomUUID()}.${ext}`].filter(Boolean).join('/');const {error}=await supabase.storage.from(bucket).upload(path,file);if(error)throw error;return path},
 media:(path:string)=>supabase.storage.from('business-media').getPublicUrl(path).data.publicUrl
}
export default BusinessService
