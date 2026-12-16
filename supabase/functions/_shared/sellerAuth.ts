import { requireUser, requireBusiness, requireRole } from './supabaseAdmin.ts'
import { HttpError, text } from './https.ts'
export { requireUser, requireBusiness, requireRole }
export function uuid(v: unknown): string { if(typeof v !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new HttpError(400,'Invalid ID'); return v }
export function required(v:unknown,max=150){const s=text(v,max);if(!s)throw new HttpError(400,'Required field missing');return s}
export function result<T>(r:{data:T,error:unknown}):T {if(r.error){const e=r.error as {code?:string,message?:string}; if(e.code==='23505')throw new HttpError(409,'Record already exists'); if(e.code==='P0001')throw new HttpError(400,e.message||'Invalid operation'); if(e.code==='23514'||e.code==='23503'||e.code==='22P02')throw new HttpError(400,'Invalid data'); throw new HttpError(500,'Database operation failed')}return r.data}
export function query(req:Request,key:string){return new URL(req.url).searchParams.get(key)}
export function fields(b:Record<string,unknown>,keys:string[]){return Object.fromEntries(keys.filter(k=>Object.hasOwn(b,k)).map(k=>[k,b[k]]))}
