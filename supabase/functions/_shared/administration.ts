import {handle,reply,readJson,requireMethod,HttpError,text,email} from './https.ts'
import {requireUser} from './supabaseAdmin.ts'
import {uuid,result} from './sellerAuth.ts'
export default handle(async(req,cors)=>{
 const {user,db}=await requireUser(req); const q=new URL(req.url).searchParams; const section=q.get('section')||'me';
 const assignments=result(await db.from('platform_user_roles').select('role,platform_roles(permissions)').eq('user_id',user.id))||[];
 const permissions=[...new Set(assignments.flatMap((x:any)=>x.platform_roles?.permissions||[]))];
 const allow=(p:string)=>{if(!permissions.includes('*')&&!permissions.includes(p))throw new HttpError(403,'Permission denied')};
 const audit=async(action:string,target:string)=>{result(await db.from('admin_audit_logs').insert({actor_id:user.id,action,target}))};
 const page=Math.max(1,Math.min(10000,Number(q.get('page'))||1)); const start=(page-1)*25;
 if(req.method==='GET'){
 if(section==='me')return reply(cors,{roles:assignments.map((x:any)=>x.role),permissions});
 if(section==='roles'){allow('*');return reply(cors,{items:result(await db.from('platform_roles').select('*').order('code'))})}
 if(section==='users'){allow('users.read');const a=await db.auth.admin.listUsers({page,perPage:25});if(a.error)throw new HttpError(500,'User lookup failed');const ids=a.data.users.map(x=>x.id);const roles=ids.length?result(await db.from('platform_user_roles').select('*').in('user_id',ids)):[];const states=ids.length?result(await db.from('account_security').select('*').in('user_id',ids)):[];return reply(cors,{items:a.data.users.map(x=>({id:x.id,email:x.email,full_name:x.user_metadata.full_name,created_at:x.created_at,last_sign_in_at:x.last_sign_in_at,roles:roles.filter(y=>y.user_id===x.id).map(y=>y.role),suspended:states.some(y=>y.user_id===x.id&&y.suspended)})),page})}
 if(section==='dashboard'){allow('dashboard');const counts=await Promise.all(['profiles','businesses','orders','products','support_tickets'].map(async t=>{const a=await db.from(t).select('*',{count:'exact',head:true});if(a.error)throw new HttpError(500,'Count failed');return [t,a.count]}));return reply(cors,Object.fromEntries(counts))}
 const tables:Record<string,[string,string,string]>={businesses:['businesses','businesses.read','id,name,verification_status,created_at'],orders:['orders','orders.read','id,reference,status,total_kobo,created_at'],payments:['payments','payments.read','id,order_id,status,amount_kobo,provider'],catalogue:['products','catalogue.read','id,name,business_id,status,created_at'],support:['support_tickets','support.read','id,subject,status,created_at'],audit:['admin_audit_logs','audit.read','*'],settings:['platform_settings','*','*']};
 const t=tables[section];if(!t)throw new HttpError(404,'Unknown section');allow(t[1]);return reply(cors,{items:result(await db.from(t[0]).select(t[2]).order(section==='settings'?'key':'id').range(start,start+24)),page});
 }
 requireMethod(req,'POST');const body=await readJson(req);const action=text(body.action,40);
 if(section==='users'&&action==='create'){allow('users.create');const password=body.password;if(typeof password!=='string'||password.length<12)throw new HttpError(400,'Password must have 12 characters');const name=text(body.full_name,150);if(!name)throw new HttpError(400,'Name required');const a=await db.auth.admin.createUser({email:email(body.email),password,email_confirm:true,user_metadata:{full_name:name}});if(a.error||!a.data.user)throw new HttpError(400,'Account creation failed');await audit('create_user',a.data.user.id);return reply(cors,{id:a.data.user.id},201)}
 if(section==='users'&&['assign','revoke','suspend','reactivate'].includes(action)){allow('*');const id=uuid(body.user_id);result(await db.rpc('platform_access',{p_actor:user.id,p_target:id,p_action:action,p_role:body.role||null}));return reply(cors,{success:true})}
 if(section==='support'&&action==='status'){allow('support.update');const id=uuid(body.id);const status=text(body.status,20);if(!['open','closed'].includes(status))throw new HttpError(400,'Invalid status');result(await db.from('support_tickets').update({status}).eq('id',id).select('id').single());await audit('support_status',id);return reply(cors,{success:true})}
 throw new HttpError(400,'Unsupported operation')
})
