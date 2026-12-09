import {live,identity,cookie,sameOrigin,options,reserve,limit} from '../../../lib/policy.mjs';
import {generate,inspect,preview} from '../../../lib/image.mjs';
export const runtime='nodejs';
export const maxDuration=180;
const fail=(error,status)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const output=(raw,additional={})=>new Response(new Uint8Array(raw),{headers:{
 'Content-Type':'image/webp','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...additional}});
export async function POST(req){
 if(!sameOrigin(req))return fail('不接受跨站请求。',403);
 const run=live(),user=run?identity(req.cookies.get(cookie)?.value):null;
 if(run&&!user)return fail('请先输入有效邀请码。',401);
 const n=Number(req.headers.get('content-length'));
 if(!Number.isSafeInteger(n)||n<=0||n>limit)return fail('素材和蒙版合计过大，请压缩后再试。',413);
 if(!req.headers.get('content-type')?.startsWith('multipart/form-data;'))return fail('请求格式不正确。',400);
 const form=await req.formData().catch(()=>null);
 const opts=form&&options(form);if(!opts)return fail('请检查提示词和生成选项。',400);
 const srcFile=form.get('image'), maskFile=form.get('mask');
 const blob=value=>value instanceof Blob&&value.size>0;
 let src,mask;
 try{
  if(opts.mode!=='generate'){
   if(!blob(srcFile))return fail('请上传一张图片或选择已有版本。',400);
   src=await inspect(srcFile);
   if(opts.mode==='mask'){
     if(!blob(maskFile))return fail('请先涂出希望修改的区域。',400);
     mask=await inspect(maskFile,true);
     if(src.width!==mask.width||src.height!==mask.height)return fail('蒙版必须与原图同尺寸。',400);
   }
  }
 }catch{return fail('图像或蒙版无效。请使用 PNG、JPEG 或 WebP，并确认涂有选区。',400)}
 if(!run){
   try{return output(await preview(opts,src,mask),{'X-Studio-Mode':'demo'})}
   catch{return fail('演示图片处理失败。',422)}
 }
 if(!process.env.OPENAI_API_KEY)return fail('管理员尚未配置图片服务。',503);
 let left;
 try{left=await reserve(user,opts.id)}catch{return fail('暂时无法核对额度，未发起模型请求。',503)}
 if(left===-2)return fail('同一个请求已提交，请勿重复点击。',409);
 if(left<0)return fail('当天或本轮试用额度已用完。',429);
 try{
   const {raw,tokens}=await generate(opts,src,mask,user);
   if(raw.byteLength>4_350_000)return fail('模型输出超过当前部署可传输大小。',502);
   return output(raw,{'X-Studio-Mode':'live','X-Studio-Remaining':String(left),...(tokens===null?{}:{'X-Studio-Tokens':String(tokens)})});
 }catch(e){
   if(e.policy)return fail('图片服务未接受这次内容。请修改描述或素材后重试。',422);
   if(e.status===429)return fail('图片服务当前限流，请稍后重试。',429);
   if([401,403,404].includes(e.status))return fail('当前 API 项目无权使用所选模型，或密钥需要更新。',502);
   if(e.name==='TimeoutError')return fail('这次生成超时。服务可能仍计入用量，未自动重试。',504);
   return fail('图片服务没有返回可用结果。未自动重试。',502);
 }
}
