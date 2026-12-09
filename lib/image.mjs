import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {pixels} from './policy.mjs';
const read = raw=>sharp(raw,{limitInputPixels:pixels,failOn:'error',animated:false});
export async function inspect(file,mask=false){
 const raw=Buffer.from(await file.arrayBuffer()), info=await read(raw).metadata();
 if(!['png','jpeg','webp'].includes(info.format)||!info.width||!info.height||
   (info.pages??1)>1||info.width*info.height>pixels||
   (mask&&(info.format!=='png'||!info.hasAlpha)))throw Error('Bad raster');
 if(mask){
   const stats=await read(raw).stats();
   if(stats.channels.at(-1).min===255)throw Error('Empty mask');
   return {raw,width:info.width,height:info.height};
 }
 return {raw:await read(raw).rotate().png().toBuffer(),width:(info.orientation>=5&&info.orientation<=8)?info.height:info.width,height:(info.orientation>=5&&info.orientation<=8)?info.width:info.height};
}
export async function preview(opts,source,mask){
 if(source){
   const base=read(source.raw).ensureAlpha();
   const tint=await base.clone().modulate({hue:opts.mode==='mask'?45:30,saturation:1.35}).png().toBuffer();
   if(mask){
     const alpha=await read(mask.raw).extractChannel('alpha').negate().png().toBuffer();
     const overlay=await read(tint).removeAlpha().joinChannel(alpha).png().toBuffer();
     return base.composite([{input:overlay}]).webp({quality:79}).toBuffer();
   }
   return read(tint).webp({quality:79}).toBuffer();
 }
 const h=parseInt(createHash('sha256').update(opts.prompt).update(String(opts.variant||0)).digest('hex').slice(0,5),16)%360;
 const [w,height]=opts.size.split('x').map(Number);
 const svg=`<svg width="${w}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sky" x2=".7" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="hsl(${h},57%,23%)"/><stop offset="1" stop-color="hsl(${(h+65)%360},55%,66%)"/></linearGradient><linearGradient id="water" x2="0" y2="1"><stop stop-color="#543f69"/><stop offset="1" stop-color="#211f48"/></linearGradient><radialGradient id="light"><stop stop-color="#fff7c2"/><stop offset="1" stop-color="#ff976f"/></radialGradient></defs><rect width="1000" height="1000" fill="url(#sky)"/><circle cx="612" cy="340" r="126" fill="url(#light)"/><path d="M0 660L225 392 297 480 437 321 688 640Z" fill="hsl(${h},33%,37%)"/><path d="M392 625L756 363 1000 572V705Z" fill="#3b335b"/><path d="M0 674L124 570 284 638 441 515 655 681 823 620 1000 701V1000H0Z" fill="url(#water)"/><path d="M415 752H811M351 775H704M577 815H781M239 839H506M492 869H669M318 931H607" stroke="#f3a77f" stroke-opacity=".38" stroke-width="3"/><path d="M0 850L190 810 295 896 485 947 590 1000H0Z" fill="#17162d"/><path d="M1000 826L829 843 705 940 638 1000H1000Z" fill="#211a36"/><g fill="#fff3d2" opacity=".75"><circle cx="185" cy="204" r="3"/><circle cx="255" cy="279" r="2"/><circle cx="814" cy="209" r="4"/><circle cx="739" cy="157" r="2"/><circle cx="118" cy="348" r="2"/><circle cx="881" cy="271" r="2"/></g></svg>`;
 return sharp(Buffer.from(svg)).webp({quality:79}).toBuffer();
}
export async function generate(opts,source,mask,user){
 const key=process.env.OPENAI_API_KEY;if(!key)throw Error('Missing API key');
 let body;
 const headers={Authorization:'Bearer '+key};
 const common={model:opts.model,prompt:opts.prompt,quality:opts.quality,size:opts.size,n:1,output_format:'webp',output_compression:78,user:'canvas_'+user.slice(0,40)};
 if(source){
    body=new FormData();
    for(const [k,v] of Object.entries(common))body.set(k,String(v));
    body.append('image',new Blob([source.raw],{type:'image/png'}),'source.png');
    if(mask)body.set('mask',new Blob([mask.raw],{type:'image/png'}),'mask.png');
 }else{
    headers['Content-Type']='application/json';body=JSON.stringify(common);
 }
 const r=await fetch('https://api.openai.com/v1/images/'+(source?'edits':'generations'),{method:'POST',headers,body,signal:AbortSignal.timeout(170000)});
 if(!r.ok){
   const e=new Error('Provider rejected request');e.status=r.status;
   e.policy=(await r.json().catch(()=>null))?.error?.code==='content_policy_violation';throw e;
 }
 const j=await r.json();
 if(typeof j.data?.[0]?.b64_json!=='string')throw Error('Missing image');
 const raw=Buffer.from(j.data[0].b64_json,'base64');
 const info=await sharp(raw,{limitInputPixels:pixels}).metadata();
 if(info.format!=='webp')throw Error('Unexpected format');
 const tokens=j.usage?.total_tokens;
 return {raw,tokens:Number.isSafeInteger(tokens)&&tokens>=0?tokens:null};
}
