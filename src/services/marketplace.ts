import Api from '@/services/api'
import {supabase} from '@/services/supabase'
export type Params=Record<string,string|number|boolean|undefined>
export const get=(name:string,params:Params={})=>Api.get<any>('/'+name,{params})
export const post=(name:string,body:unknown)=>Api.post<any>('/'+name,body)
export const patch=(name:string,body:unknown)=>Api.patch<any>('/'+name,body)
export const remove=(name:string,params:Params)=>Api.delete<any>('/'+name,{params})
export const money=(n:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(Number(n||0)/100)
export const media=(path:string|undefined,bucket='product-media')=>path?supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl:''
export const errorText=(e:any)=>e?.response?.data?.error||e?.message||'Something went wrong. Please try again.'
