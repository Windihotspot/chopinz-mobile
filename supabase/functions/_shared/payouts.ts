import {HttpError} from './https.ts'
// Explicitly opt in; never send transfers merely because a seller requests one.
export async function paystackTransfer(path:string,body?:Record<string,unknown>){
 if(Deno.env.get('FINANCE_PAYSTACK_TRANSFERS')!=='enabled')throw new HttpError(503,'Paystack transfer integration disabled');
 const key=Deno.env.get('PAYSTACK_SECRET_KEY');if(!key)throw new HttpError(503,'Paystack secret unavailable');
 const r=await fetch('https://api.paystack.co'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
 const j=await r.json();if(!r.ok||j.status!==true||!j.data)throw new HttpError(502,'Transfer status uncertain; reconcile before retrying');return j.data;
}
