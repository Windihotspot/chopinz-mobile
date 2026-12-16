import {handle,reply,readJson,requireMethod,HttpError} from '../_shared/https.ts'
import {requireUser,requireRole,checked} from '../_shared/supabaseAdmin.ts'
import {initializePayment} from '../_shared/payments.ts'
import {verify} from '../_shared/checkout.ts'
Deno.serve(handle(async(req,cors)=>{
 const path=new URL(req.url).pathname.split('/cz-wallet/')[1]||''
 const {user,db}=path.startsWith('admin/')?await requireRole(req,['admin']):await requireUser(req)
 const settings=()=>db.from('wallet_settings').select('*').single().then(checked)
 if(path==='balance'){requireMethod(req,'GET');const w=checked(await db.from('customer_wallets').select('balance_kobo,currency').eq('user_id',user.id).maybeSingle());return reply(cors,{balance_kobo:w?.balance_kobo??0,currency:'NGN',settings:await settings()})}
 if(['transactions','funding-history','admin/wallets','admin/transactions','admin/funding-requests'].includes(path)){
 requireMethod(req,'GET');const page=Number(new URL(req.url).searchParams.get('page')||1);if(!Number.isSafeInteger(page)||page<1||page>100000)throw new HttpError(400,'Invalid page');
 const table=path.endsWith('wallets')?'customer_wallets':path.includes('funding')?'wallet_funding_requests':'wallet_transactions';let q=db.from(table).select('*',{count:'exact'});if(!path.startsWith('admin/'))q=q.eq('user_id',user.id);const r=await q.order(table==='customer_wallets'?'updated_at':'created_at',{ascending:false}).range((page-1)*25,page*25-1);return reply(cors,{items:checked(r),total:r.count,page})}
 if(path==='admin/settings'){requireMethod(req,'GET','PATCH');if(req.method==='GET')return reply(cors,await settings());const x=await readJson(req);if(typeof x.enabled!=='boolean'||!Number.isSafeInteger(x.minimum_kobo)||!Number.isSafeInteger(x.maximum_kobo)||Number(x.minimum_kobo)<1||Number(x.maximum_kobo)<Number(x.minimum_kobo))throw new HttpError(400,'Invalid settings');return reply(cors,checked(await db.from('wallet_settings').update({enabled:x.enabled,minimum_kobo:x.minimum_kobo,maximum_kobo:x.maximum_kobo}).eq('id',true).select().single()))}
 requireMethod(req,'POST');const body=await readJson(req)
 if(path==='pay-order'){return reply(cors,checked(await db.rpc('wallet_pay_order',{p_user:user.id,p_order:body.order_id})))}
 if(path==='fund'){const s=await settings();const amount=Number(body.amount_kobo);const provider=body.provider;if(!s.enabled||!Number.isSafeInteger(amount)||amount<s.minimum_kobo||amount>s.maximum_kobo||!user.email||(provider!=='paystack'&&provider!=='flutterwave'))throw new HttpError(400,'Funding unavailable or invalid amount');const gateway=checked(await db.from('payment_providers').select('enabled').eq('code',provider).single());if(!gateway.enabled)throw new HttpError(409,'Gateway disabled');const callback=Deno.env.get('WALLET_RETURN_URL');if(!callback?.startsWith('https://'))throw new HttpError(503,'Wallet callback not configured');const reference='CZW-'+crypto.randomUUID();checked(await db.from('wallet_funding_requests').insert({reference,user_id:user.id,provider,amount_kobo:amount}));const result=await initializePayment(provider,{reference,amountKobo:amount,email:user.email,callbackUrl:callback});checked(await db.from('wallet_funding_requests').update({checkout_url:result.checkoutUrl}).eq('reference',reference));return reply(cors,{reference,checkout_url:result.checkoutUrl})}
 if(path==='verify-funding'){const f=checked(await db.from('wallet_funding_requests').select('*').eq('reference',String(body.reference)).eq('user_id',user.id).maybeSingle());if(!f)throw new HttpError(404,'Funding not found');return reply(cors,await verify(f.provider,f.reference,typeof body.transaction_id==='string'?body.transaction_id:undefined))}
 throw new HttpError(404,'Unknown wallet endpoint')
}))
