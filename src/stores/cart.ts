import {defineStore} from 'pinia'
import {ref,computed} from 'vue'
import {supabase} from '@/services/supabase'
import {get,post,patch,remove} from '@/services/marketplace'
const key='chopinz-guest-v3'
function read(){try{return JSON.parse(localStorage.getItem(key)||'{"items":[],"request_id":null}')}catch{return {items:[],request_id:null}}}
export const useMarketplaceCart=defineStore('marketplace-cart',()=>{
 const guest=ref<any>(read()), server=ref<any>(null), uid=ref<string|null>(null), busy=ref(false), open=ref(false), error=ref('')
 const items=computed<any[]>(()=>uid.value?(server.value?.items||[]):guest.value.items)
 const subtotal=computed(()=>items.value.reduce((n,l)=>n+Number(l.line_total_kobo||0),0)),count=computed(()=>items.value.reduce((n,l)=>n+l.quantity,0))
 const save=()=>localStorage.setItem(key,JSON.stringify(guest.value))
 const payload=(l:any)=>({variant_id:l.variant_id,location_id:l.location_id,quantity:l.quantity,modifier_ids:l.modifier_ids||[]})
 async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';try{await fn()}catch(e:any){error.value=e?.response?.data?.error||e.message||'Cart operation failed';throw e}finally{busy.value=false}}
 async function sync(){await run(async()=>{const {data}=await supabase.auth.getSession();const next=data.session?.user.id||null;if(next!==uid.value)server.value=null;uid.value=next;if(!next)return;server.value=await get('customer-cart');if(guest.value.items.length){guest.value.request_id ||= crypto.randomUUID();save();server.value=await post('customer-cart-merge',{request_id:guest.value.request_id,items:guest.value.items.map(payload)});guest.value={items:[],request_id:null};save()}})}
 async function add(l:any){await run(async()=>{if(uid.value){server.value=await post('customer-cart',payload(l))}else{if(guest.value.request_id)throw Error('Sign in to retry your pending cart merge first.');const old=guest.value.items.find((x:any)=>x.variant_id===l.variant_id&&x.location_id===l.location_id);if(old){if(JSON.stringify([...old.modifier_ids].sort())!==JSON.stringify([...l.modifier_ids].sort()))throw Error('Remove the existing item before changing extras.');const q=old.quantity+l.quantity;if(q>l.max)throw Error('Quantity exceeds available stock or order limit.');old.quantity=q;old.line_total_kobo=q*price(l,q)}else guest.value.items.push(l);save()}open.value=true})}
 function price(l:any,q:number){const v=l.variant;const tier=[...(v.price_tiers||[])].filter(t=>t.min_quantity<=q).sort((a,b)=>b.min_quantity-a.min_quantity)[0];return Number(tier?.unit_price_kobo??v.price_kobo)+(l.modifiers||[]).reduce((n:number,m:any)=>n+Number(m.price_kobo),0)}
 async function change(l:any,q:number){await run(async()=>{if(uid.value){server.value=q===0?await remove('customer-cart',{variant_id:l.variant_id,location_id:l.location_id}):await patch('customer-cart',{...payload(l),quantity:q})}else{if(guest.value.request_id)throw Error('Retry pending merge first.');if(q===0)guest.value.items=guest.value.items.filter((x:any)=>x!==l);else{if(q>l.max||q<(l.variant.minimum_quantity||1))throw Error('Quantity outside allowed range');l.quantity=q;l.line_total_kobo=q*price(l,q)}save()}})}
 async function validate(){await run(async()=>{if(uid.value)server.value=await post('customer-cart-validate',{})})}
 return {items,subtotal,count,uid,busy,open,error,server,sync,add,change,validate}
})
