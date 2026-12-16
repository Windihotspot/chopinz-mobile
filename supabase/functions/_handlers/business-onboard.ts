import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'POST'); const {user,db}=await requireUser(req); const b=await readJson(req);
const name=required(b.name), slug=required(b.slug,80).toLowerCase();
const id=result(await db.rpc('business_create',{p_user:user.id,p_name:name,p_slug:slug,p_category:uuid(b.category_id),p_description:text(b.description,2000),p_phone:text(b.phone,30)}));
return reply(cors,{business_id:id},201);
}))
