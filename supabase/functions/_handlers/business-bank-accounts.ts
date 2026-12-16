import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'GET','POST','PATCH');const b=req.method==='GET'?{}:await readJson(req);const id=uuid(b.business_id??query(req,'business_id'));const {db}=await requireBusiness(req,id,['owner']);
const columns='id,business_id,bank_code,account_last4,account_name,provider,status,created_at';
if(req.method==='GET')return reply(cors,{accounts:result(await db.from('business_bank_accounts').select(columns).eq('business_id',id))});
if(req.method==='PATCH')return reply(cors,{account:result(await db.from('business_bank_accounts').update({status:'disabled'}).eq('business_id',id).eq('id',uuid(b.account_id)).select(columns).single())});
// Only provider-created recipients are accepted; do not accept a client-supplied recipient token.
const key=Deno.env.get('PAYSTACK_SECRET_KEY');if(!key)throw new HttpError(503,'Bank verification provider not configured');const number=required(b.account_number,10),bank=required(b.bank_code,10);if(!/^\d{10}$/.test(number)||!/^\d{3,10}$/.test(bank))throw new HttpError(400,'Invalid bank details');
const headers={Authorization:`Bearer ${key}`,'Content-Type':'application/json'};const res=await fetch(`https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(number)}&bank_code=${encodeURIComponent(bank)}`,{headers});const resolved=await res.json();if(!res.ok||!resolved.status||!resolved.data?.account_name)throw new HttpError(400,'Unable to resolve bank account');
const r=await fetch('https://api.paystack.co/transferrecipient',{method:'POST',headers,body:JSON.stringify({type:'nuban',name:resolved.data.account_name,account_number:number,bank_code:bank,currency:'NGN'})});const recipient=await r.json();if(!r.ok||!recipient.status||!recipient.data?.recipient_code)throw new HttpError(502,'Unable to register payout recipient');
return reply(cors,{account:result(await db.from('business_bank_accounts').insert({business_id:id,bank_code:bank,account_last4:number.slice(-4),account_name:resolved.data.account_name,provider:'paystack',recipient_reference:recipient.data.recipient_code,status:'pending'}).select(columns).single())},201);
}))
