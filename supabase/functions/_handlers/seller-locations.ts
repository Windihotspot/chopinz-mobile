import { handle, reply, readJson, HttpError, text, requireMethod } from '../_shared/https.ts'
import { requireUser, requireBusiness, requireRole, uuid, required, result, query, fields } from '../_shared/sellerAuth.ts'
export default (handle(async(req,cors)=>{
requireMethod(req,'GET','POST','PATCH'); const b=req.method==='GET'?{}:await readJson(req);const id=uuid(b.business_id??query(req,'business_id'));const {db}=await requireBusiness(req,id,req.method==='GET'?['owner','manager','staff']:['owner','manager']);
if(req.method==='GET')return reply(cors,{locations:result(await db.from('business_locations').select('*').eq('business_id',id))});
const patch=fields(b,['name','address','city','state','latitude','longitude','delivery_enabled','pickup_enabled','is_open','operating_hours']);
if(req.method==='POST')return reply(cors,{location:result(await db.from('business_locations').insert({...patch,business_id:id,name:required(b.name),address:required(b.address,500)}).select().single())},201);
return reply(cors,{location:result(await db.from('business_locations').update(patch).eq('business_id',id).eq('id',uuid(b.location_id)).select().single())});
}))
