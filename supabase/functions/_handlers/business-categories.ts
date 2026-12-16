import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'GET'); const {getAdminClient}=await import('../_shared/supabaseAdmin.ts'); const db=getAdminClient(); return reply(cors,{categories:result(await db.from('business_categories').select('id,name').eq('active',true).order('name'))});
}))
