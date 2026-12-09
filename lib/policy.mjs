import {createHash,timingSafeEqual} from 'node:crypto';
export const models = Object.freeze({draft:'gpt-image-2.5-flare',fast:'gpt-image-2.6-flare',studio:'gpt-image-2.6-sunburst'});
export const sizes = ['1024x1024','1536x1024','1024x1536'];
export const limit = 3_650_000;
export const pixels = 2_500_000;
export const hash = s=>createHash('sha256').update(s).digest('hex');
export const cookie = 'canvas_pass';
export const live = ()=>process.env.STUDIO_LIVE==='1';
export function identity(code){
  if(typeof code!=='string'||!/^[A-Za-z0-9_-]{24,128}$/.test(code))return null;
  const supplied=Buffer.from(hash(code),'hex');
  let match=null;
  for(const secret of (process.env.STUDIO_INVITES||'').split(',').filter(s=>/^[A-Za-z0-9_-]{24,128}$/.test(s))){
    const id=hash(secret);
    if(timingSafeEqual(supplied,Buffer.from(id,'hex')))match=id;
  }
  return match;
}
export function sameOrigin(req){
  const origin=req.headers.get('origin');
  if(!origin)return req.headers.get('sec-fetch-site')!=='cross-site';
  try{return new URL(origin).host===req.headers.get('host')}catch{return false}
}
export function options(form){
  const get=k=>form.get(k);
  const mode=get('mode'), prompt=get('prompt'), quality=get('quality'), size=get('size'), model=get('model'), id=get('id');
  if(!['generate','edit','mask'].includes(mode)||typeof prompt!=='string'||!prompt.trim()||prompt.length>1600||
    !['low','medium','high'].includes(quality)||!sizes.includes(size)||!Object.hasOwn(models,model)||
    typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null;
  const v=get('variant');
  return {mode,prompt:prompt.trim(),quality,size,model:models[mode==='mask'?'studio':model],id,variant:typeof v==='string'&&/^[0-3]$/.test(v)?Number(v):0};
}
export const LUA = `
if redis.call('EXISTS', KEYS[3]) == 1 then return -2 end
local total = tonumber(redis.call('GET', KEYS[1]) or '0')
local daily = tonumber(redis.call('GET', KEYS[2]) or '0')
if total >= tonumber(ARGV[1]) or daily >= tonumber(ARGV[2]) then return -1 end
redis.call('INCR', KEYS[1])
redis.call('INCR', KEYS[2])
redis.call('EXPIRE', KEYS[2], 172800)
redis.call('SET', KEYS[3], '1', 'EX', 86400)
return tonumber(ARGV[2]) - daily - 1
`;
function cap(value,fallback,max){const n=Number(value);return Number.isInteger(n)&&n>0&&n<=max?n:fallback}
export async function reserve(user,id){
  const root=new URL(process.env.UPSTASH_REDIS_REST_URL||'');
  if(root.protocol!=='https:'||!process.env.UPSTASH_REDIS_REST_TOKEN)throw Error('Quota configuration missing');
  const day=new Date(Date.now()+28_800_000).toISOString().slice(0,10);
  const ns=(process.env.STUDIO_NAMESPACE||'canvas-ai').replace(/[^A-Za-z0-9_-]/g,'');
  const key='studio:{'+ns+'}';
  const body=['EVAL',LUA,3,key+':total',key+':day:'+day+':'+user,key+':request:'+user+':'+id,
    String(cap(process.env.STUDIO_GLOBAL_TOTAL,40,500)),String(cap(process.env.STUDIO_PER_USER_DAILY,8,30))];
  const r=await fetch(root,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok||!Number.isInteger(data.result)||data.result< -2)throw Error('Quota unavailable');
  return data.result;
}
