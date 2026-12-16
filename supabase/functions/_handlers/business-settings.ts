import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'GET','PATCH');const b=req.method==='PATCH'?await readJson(req):{};const id=uuid(b.business_id??query(req,'business_id'));const {db}=await requireBusiness(req,id,req.method==='GET'?['owner','manager','staff']:['owner']);if(req.method==='GET')return reply(cors,{settings:result(await db.from('business_settings').select('*').eq('business_id',id).single())});const patch=fields(b,['minimum_order_kobo','cancellation_policy','return_policy']);return reply(cors,{settings:result(await db.from('business_settings').update({...patch,updated_at:new Date().toISOString()}).eq('business_id',id).select().single())});
}))
