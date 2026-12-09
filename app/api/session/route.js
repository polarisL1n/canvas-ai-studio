import {NextResponse} from 'next/server';
import {live,identity,cookie,sameOrigin} from '../../../lib/policy.mjs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export function GET(req){const id=identity(req.cookies.get(cookie)?.value);return reply({demo:!live(),authorized:!live()||Boolean(id),workspace:!live()?'demo':id?.slice(0,24)})}
export async function POST(req){
 if(!sameOrigin(req))return reply({error:'不接受跨站请求。'},403);
 if(!live())return reply({demo:true,authorized:true,workspace:'demo'});
 const n=Number(req.headers.get('content-length'));
 if(!n||n>1024)return reply({error:'请求过大或格式不正确。'},400);
 const payload=await req.json().catch(()=>null);
 const code=payload?.code;
 const id=identity(code);
 if(!id)return reply({error:'邀请码不正确，或已经停用。'},401);
 const res=reply({demo:false,authorized:true,workspace:id.slice(0,24)});
 res.cookies.set(cookie,code,{httpOnly:true,secure:process.env.NODE_ENV==='production'&&process.env.VERCEL==='1',sameSite:'strict',path:'/',maxAge:7*86400});
 return res;
}
export function DELETE(req){
 if(!sameOrigin(req))return reply({error:'不接受跨站请求。'},403);
 const res=reply({authorized:false});res.cookies.delete(cookie);return res;
}
