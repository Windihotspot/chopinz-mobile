import {HttpError} from './https.ts'
// Adapter contract: deploy a trusted bridge implementing these normalized operations.
export async function courier(code:string, operation:'quote'|'book'|'track', payload:unknown) {
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(code)) throw new HttpError(400,'Invalid provider')
 const prefix='DELIVERY_'+code.toUpperCase(); const base=Deno.env.get(prefix+'_URL'); const token=Deno.env.get(prefix+'_TOKEN');
 if(!base||!token||new URL(base).protocol!=='https:') throw new HttpError(503,'Courier not configured');
 const r=await fetch(base.replace(/\/$/,'')+'/'+operation,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!r.ok) throw new HttpError(502,'Courier request failed'); return await r.json();
}
export async function signed(req:Request,code:string,raw:string){
 const secret=Deno.env.get('DELIVERY_'+code.toUpperCase()+'_WEBHOOK_SECRET'); const ts=req.headers.get('x-delivery-timestamp')||''; const sig=req.headers.get('x-delivery-signature')||'';
 if(!secret||!/^\d{10}$/.test(ts)||Math.abs(Date.now()/1000-Number(ts))>300||! /^[a-f0-9]{64}$/.test(sig))throw new HttpError(401,'Invalid signature');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']); const expected=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ts+'.'+raw))),x=>x.toString(16).padStart(2,'0')).join(''); let diff=0; for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^sig.charCodeAt(i); if(diff)throw new HttpError(401,'Invalid signature');
}
