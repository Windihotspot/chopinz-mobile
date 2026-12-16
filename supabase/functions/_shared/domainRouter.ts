import {getCorsHeaders} from './cors.ts'
type Handler = (req:Request)=>Response|Promise<Response>
export function route(domain:string, handlers:Record<string,Handler>){return async(req:Request)=>{
 const url=new URL(req.url); const parts=url.pathname.split('/'); const i=parts.indexOf(domain); const name=parts[i+1];
 if(i<0||!Object.prototype.hasOwnProperty.call(handlers,name))return new Response(JSON.stringify({error:'Route not found'}),{status:404,headers:{...getCorsHeaders(req),'Content-Type':'application/json'}});
 parts.splice(i,1);url.pathname=parts.join('/');
 return await handlers[name](new Request(url,req));
}}
