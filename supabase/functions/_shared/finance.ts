import {paystackTransfer} from './payouts.ts'
import {handle,reply,readJson,requireMethod,HttpError,text} from './https.ts'
import {requireUser,requireRole,requireBusiness} from './supabaseAdmin.ts'
function checked<T>(r:{data:T,error:any}):T {if(r.error){console.error('finance',r.error.code,r.error.message);throw new HttpError(r.error.code==='P0001'?409:500,r.error.code==='P0001'?r.error.message:'Finance database operation failed')}return r.data}
function uuid(v:unknown){if(typeof v!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new HttpError(400,'Valid UUID required');return v}
function amount(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<=0)throw new HttpError(400,'Positive integer amount_kobo required');return v}
function required(v:unknown,max=200){const s=text(v,max);if(!s)throw new HttpError(400,'Required field missing');return s}
const payoutColumns='id,business_id,amount_kobo,status,provider,provider_reference,bank_account_id,created_at,updated_at';
const refundColumns='id,payment_id,seller_order_id,amount_kobo,reason,status,provider_reference,created_at,updated_at';
export function finance(endpoint:string){return handle(async(req,cors)=>{
 const {user,db}=await requireUser(req);const q=new URL(req.url).searchParams;const send=(x:unknown)=>reply(cors,x);const rpc=async(n:string,p:Record<string,unknown>)=>checked(await db.rpc(n,p));
 const page=Math.max(1,Math.min(10000,Math.floor(Number(q.get('page'))||1)));const from=(page-1)*50;const to=from+49;
 const b=req.method==='POST'||req.method==='PATCH'?await readJson(req):{};
 if(endpoint==='finance-paystack-payout'){
 await requireRole(req,['admin']);requireMethod(req,'POST');const id=uuid(b.id);const action=required(b.action);if(!['send','verify'].includes(action))throw new HttpError(400,'Invalid action');
 if(Deno.env.get('FINANCE_PAYSTACK_TRANSFERS')!=='enabled'||!Deno.env.get('PAYSTACK_SECRET_KEY'))throw new HttpError(503,'Paystack transfers disabled');
 const p=checked(await db.from('seller_payouts').select('*').eq('id',id).single());if(p.provider!=='paystack'||!p.destination?.recipient_reference)throw new HttpError(409,'Paystack recipient required');
 const ref='czpayout-'+id;const transition=(a:string,note:string)=>rpc('finance_transition',{p_actor:user.id,p_entity:'payout',p_id:id,p_action:a,p_reference:ref,p_note:note});
 if(action==='send'){
 await transition('claim','Paystack transfer initiation');
 try{const r=await paystackTransfer('/transfer',{source:'balance',amount:p.amount_kobo,recipient:p.destination.recipient_reference,reference:ref,reason:'Chopinz seller settlement'});return send({id,reference:ref,gateway_status:r.status,status:'processing'});}catch(e){await transition('unknown','Transfer initiation outcome uncertain');throw e;}
 }
 if(!['processing','unknown'].includes(p.status))throw new HttpError(409,'Transfer not awaiting reconciliation');
 const r=await paystackTransfer('/transfer/verify/'+encodeURIComponent(ref));
 if(r.reference!==ref||Number(r.amount)!==Number(p.amount_kobo)||r.currency!=='NGN'||r.recipient?.recipient_code!==p.destination.recipient_reference)throw new HttpError(409,'Transfer details mismatch; manual reconciliation required');
 if(r.status==='success')return send(await transition('confirm','Verified Paystack transfer success'));
 return send({id,reference:ref,gateway_status:r.status,status:p.status});
 }
 if(endpoint==='finance-admin'||endpoint==='finance-settings'){
 await requireRole(req,['admin']);
 if(endpoint==='finance-settings'){requireMethod(req,'GET','PATCH');if(req.method==='GET')return send(checked(await db.from('finance_settings').select('*').single()));const patch:Record<string,unknown>={};for(const k of ['payouts_enabled','refunds_enabled'])if(k in b){if(typeof b[k]!=='boolean')throw new HttpError(400,'Boolean required');patch[k]=b[k]}if('hold_days' in b){if(typeof b.hold_days!=='number'||!Number.isInteger(b.hold_days)||b.hold_days<0||b.hold_days>90)throw new HttpError(400,'Invalid hold_days');patch.hold_days=b.hold_days}if('minimum_payout_kobo' in b)patch.minimum_payout_kobo=amount(b.minimum_payout_kobo);if(!Object.keys(patch).length)throw new HttpError(400,'No settings supplied');return send(checked(await db.from('finance_settings').update(patch).eq('id',true).select('*').single()))}
 requireMethod(req,'GET','POST');if(req.method==='GET'){
 const entity=q.get('entity')||'payout';if(!['payout','refund','audit'].includes(entity))throw new HttpError(400,'Invalid entity');const table=entity==='payout'?'seller_payouts':entity==='refund'?'refunds':'finance_audit';let query=db.from(table).select('*',{count:'exact'}).order('created_at',{ascending:false}).range(from,to);if(q.get('status')&&entity!=='audit')query=query.eq('status',q.get('status')!);const r=await query;return send({items:checked(r),total:r.count,page});}
 const entity=required(b.entity),action=required(b.action),id=uuid(b.id);if(!['payout','refund'].includes(entity)||!['approve','reject','claim','unknown','confirm','fail'].includes(action))throw new HttpError(400,'Invalid action');return send(await rpc('finance_transition',{p_actor:user.id,p_entity:entity,p_id:id,p_action:action,p_reference:text(b.reference,200)||null,p_note:text(b.note,2000)||null}));
 }
 if(endpoint==='refund-request'){requireMethod(req,'POST');return send(await rpc('finance_request_refund',{p_actor:user.id,p_seller_order:uuid(b.seller_order_id),p_amount:amount(b.amount_kobo),p_reason:required(b.reason,500),p_key:required(b.request_key,100)}))}
 if(endpoint==='customer-refunds'){requireMethod(req,'GET');const order=checked(await db.from('orders').select('id').eq('id',uuid(q.get('order_id'))).eq('user_id',user.id).maybeSingle());if(!order)throw new HttpError(404,'Order not found');const p=checked(await db.from('payments').select('id').eq('order_id',order.id).maybeSingle());return send({items:p?checked(await db.from('refunds').select(refundColumns).eq('payment_id',p.id).order('created_at',{ascending:false}).range(from,to)):[],page})}
 const business=uuid(b.business_id??q.get('business_id'));await requireBusiness(req,business,['owner']);
 if(endpoint==='seller-wallet'){requireMethod(req,'GET');return send(await rpc('finance_balance',{p_business:business}))}
 if(endpoint==='seller-payouts'){requireMethod(req,'GET','POST');if(req.method==='POST')return send(await rpc('finance_request_payout',{p_actor:user.id,p_business:business,p_bank:uuid(b.bank_account_id),p_amount:amount(b.amount_kobo),p_key:required(b.request_key,100)}));const r=await db.from('seller_payouts').select(payoutColumns,{count:'exact'}).eq('business_id',business).order('created_at',{ascending:false}).range(from,to);return send({items:checked(r),total:r.count,page})}
 if(endpoint==='seller-ledger'){requireMethod(req,'GET');let query=db.from('seller_ledger').select('*',{count:'exact'}).eq('business_id',business).order('id',{ascending:false}).range(from,to);if(q.get('kind'))query=query.eq('kind',q.get('kind')!);const r=await query;return send({items:checked(r),total:r.count,page})}
 if(endpoint==='seller-refunds'){requireMethod(req,'GET');const r=await db.from('refunds').select(refundColumns+',seller_orders!inner(business_id)',{count:'exact'}).eq('seller_orders.business_id',business).order('created_at',{ascending:false}).range(from,to);return send({items:checked(r),total:r.count,page})}
 throw new HttpError(404,'Unknown finance endpoint');
})}
