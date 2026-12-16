import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'GET'); const {user,db}=await requireUser(req);
const profile=result(await db.from('profiles').select('*').eq('id',user.id).maybeSingle());
const memberships=result(await db.from('business_members').select('role,business:businesses(*)').eq('user_id',user.id));
const roles=result(await db.from('user_roles').select('role').eq('user_id',user.id));
return reply(cors,{user:{id:user.id,email:user.email},profile,memberships,roles,is_seller:!!memberships?.length});
}))
