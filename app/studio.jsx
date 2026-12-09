'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Sparkles, Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Textarea} from '@/components/ui/textarea';
import {Tabs,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';

function Pick({id,value,onChange,disabled,children}){
 return <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger id={id} aria-labelledby={id+'-label'}><SelectValue/></SelectTrigger><SelectContent>{children}</SelectContent></Select>
}

const presets=[
 ['雾中山谷','低饱和的山谷与雾中孤岛，广角构图，静谧光线，细腻插画'],
 ['复古海报','一张复古印刷风海报，暖色太阳与深蓝山脉，克制留白和丝网颗粒'],
 ['电影夜景','雨后的东京窄巷，霓虹灯在路面倒影，电影画幅，蓝橙对比'],
];
const modeNames={generate:'文生图',edit:'整图编辑',mask:'局部重绘'};
const toBlob=(canvas,type='image/png',q)=>new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('无法编码图像。')),type,q));
function db(){return new Promise((ok,no)=>{
 const r=indexedDB.open('canvas-ai-v1',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('workspace');
 r.onerror=()=>no(r.error);r.onsuccess=()=>ok(r.result);
})}
async function archive(id,v){
 const d=await db();
 return new Promise((ok,no)=>{
  const tx=d.transaction('workspace',v===undefined?'readonly':'readwrite'),s=tx.objectStore('workspace');
  const r=v===undefined?s.get(id):s.put(v,id);
  tx.oncomplete=()=>{d.close();ok(r.result)};
  tx.onerror=tx.onabort=()=>{d.close();no(tx.error)};
 })
}
function useBlob(blob){
 const [url,set]=useState('');
 useEffect(()=>{if(!blob){set('');return}const u=URL.createObjectURL(blob);set(u);return ()=>URL.revokeObjectURL(u)},[blob]);
 return url;
}
function Thumb({blob}){const url=useBlob(blob);return url?<img src={url} alt=""/>:null}
async function normalize(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 PNG、JPEG 或 WebP 图片。');
 if(file.size>20_000_000)throw Error('原图最大 20 MB，请先缩小。');
 const bmp=await createImageBitmap(file);
 try{
  const c=document.createElement('canvas'),r=Math.min(1,1250/Math.max(bmp.width,bmp.height));
  c.width=Math.max(1,Math.round(bmp.width*r));c.height=Math.max(1,Math.round(bmp.height*r));
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
  return {blob:await toBlob(c,'image/jpeg',.9),w:c.width,h:c.height,label:file.name||'当前版本'};
 }finally{bmp.close()}
}
function MaskCanvas({source,maskRef,brush,version,onDraw}){
 const layer=useRef(null), active=useRef(null),url=useBlob(source?.blob);
 useEffect(()=>{
   if(!source||!layer.current)return;
   const c=layer.current, off=document.createElement('canvas');
   c.width=off.width=source.w;c.height=off.height=source.h;
   off.getContext('2d').fillRect(0,0,off.width,off.height);
   maskRef.current=off;active.current=null;
   return()=>{maskRef.current=null};
 },[source,version,maskRef]);
 function point(e){
  const box=layer.current.getBoundingClientRect();
  return [(e.clientX-box.left)*source.w/box.width,(e.clientY-box.top)*source.h/box.height];
 }
 function draw(a,b){
  const c=layer.current,off=maskRef.current;
  if(!c||!off)return;
  const x=c.getContext('2d'),y=off.getContext('2d');
  for(const ctx of [x,y]){
    ctx.globalCompositeOperation=ctx===y?'destination-out':'source-over';
    ctx.strokeStyle=ctx.fillStyle=ctx===x?'#f7cf79':'#000';
    ctx.lineWidth=Number(brush)*source.w/c.getBoundingClientRect().width;
    ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    if(a===b){ctx.beginPath();ctx.arc(...a,ctx.lineWidth/2,0,Math.PI*2);ctx.fill()}
  }
  onDraw(true);
 }
 return <div className="picture mask-wrap" style={{aspectRatio:source.w+'/'+source.h,'--ratio':source.w/source.h}}>
   {url&&<img src={url} alt="待编辑原图"/>}
   <canvas ref={layer} aria-label="涂抹局部重绘区域" onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);const p=point(e);active.current=p;draw(p,p)
   }} onPointerMove={e=>{if(!e.isPrimary||!active.current)return;const p=point(e);draw(active.current,p);active.current=p}}
    onPointerUp={()=>{active.current=null}} onPointerCancel={()=>{active.current=null}} onLostPointerCapture={()=>{active.current=null}}/>
 </div>
}
export default function Studio(){
 const [session,setSession]=useState(null),[code,setCode]=useState(''),[loginErr,setLoginErr]=useState('');
 const [mode,setMode]=useState('generate'),[prompt,setPrompt]=useState(''),[model,setModel]=useState('draft'),[quality,setQuality]=useState('medium'),[size,setSize]=useState('1024x1024');
 const [candidateCount,setCandidateCount]=useState('1'),[search,setSearch]=useState(false),[brief,setBrief]=useState(null),[planning,setPlanning]=useState(false),[batchProgress,setBatchProgress]=useState(null);
 const [items,setItems]=useState([]),[selected,setSelected]=useState(null),[source,setSource]=useState(null),[parent,setParent]=useState(null);
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[err,setErr]=useState(''),[storageErr,setStorageErr]=useState(false),[left,setLeft]=useState(null);
 const [brush,setBrush]=useState(34),[maskVersion,newMask]=useState(0),[marked,mark]=useState(false),[showOriginal,setShowOriginal]=useState(false);
 const [drag,setDrag]=useState(false);
 const maskRef=useRef(null),fileRef=useRef(null),lock=useRef(false),uploadSequence=useRef(0);
 const active=useMemo(()=>items.find(x=>x.id===selected),[items,selected]);
 const viewBlob=mode==='generate'?active?.blob:showOriginal?sourcer(source):active?.id!==parent&&active?.parent===parent&&active?.mode!=='generate'?active?.blob:source?.blob;
 function sourcer(s){return s?.blob}
 const viewURL=useBlob(viewBlob),downloadURL=useBlob(active?.blob);
 useEffect(()=>{
  fetch('/api/session',{cache:'no-store'}).then(r=>r.json()).then(setSession).catch(()=>{setLoginErr('无法连接工作台，请刷新后重试。')});
 },[]);
 useEffect(()=>{
   let ready=true;
   if(session?.workspace)archive(session.workspace).then(v=>{if(ready){setItems(v||[]);setSelected(v?.[0]?.id??null);setPrompt(v?.[0]?.prompt??'')}}).catch(()=>ready&&setStorageErr(true));
   return()=>{ready=false};
 },[session?.workspace]);
 async function login(e){
  e.preventDefault();setLoginErr('');
  try{
   const r=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code.trim()})});
   const j=await r.json();if(!r.ok)throw Error(j.error);
   setCode('');setSession(j);
  }catch(e){setLoginErr(e.message||'登录失败。')}
 }
 async function logout(){
  if(busy||uploading)return;
  const r=await fetch('/api/session',{method:'DELETE'}).catch(()=>null);
  if(!r?.ok){setErr('退出失败。请重试。');return}
  setItems([]);setSelected(null);setSource(null);setParent(null);setPrompt('');setLeft(null);setMode('generate');
  setSession({demo:false,authorized:false});
 }
 function clearMask(){mark(false);newMask(x=>x+1)}
 function go(m){if(busy||uploading||planning)return;setErr('');setBrief(null);setMode(m);setShowOriginal(false);clearMask()}
 async function incoming(file,parentId=null){
  if(!file||busy)return;
  const sequence=++uploadSequence.current;
  setErr('');setUploading(true);
  try{
    const data=await normalize(file);
    if(sequence!==uploadSequence.current)return;
    setSource(data);setParent(parentId);setSelected(null);setShowOriginal(true);
    setMode(m=>m==='mask'?'mask':'edit');clearMask();
  }catch(e){if(sequence===uploadSequence.current)setErr(e.message)}
  finally{if(sequence===uploadSequence.current)setUploading(false)}
 }
 async function continueEditing(){
   if(!active||busy)return;
   await incoming(new File([active.blob],'版本-'+(items.length-items.indexOf(active))+'.webp',{type:'image/webp'}),active.id);
 }
 function openVersion(x){if(busy||uploading||planning)return;setSelected(x.id);setMode('generate');setShowOriginal(false);setPrompt(x.prompt);setBrief(x.brief??null);setErr('')}
 function fresh(){if(busy||uploading||planning)return;setBrief(null);setSelected(null);setSource(null);setParent(null);setPrompt('');go('generate')}
 async function clearHistory(){
    if(busy||uploading||!window.confirm('清除此浏览器的所有作品历史？已下载的文件不受影响。'))return;
    try{await archive(session.workspace,[]);setItems([]);fresh()}catch{setStorageErr(true)}
 }
 async function plan(){
    if(lock.current||planning||busy||uploading)return;
    if(!prompt.trim()){setErr('先写一句创作目标。');return}
    lock.current=true;setPlanning(true);setErr('');setBrief(null);
    try{
      const r=await fetch('/api/brief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),mode,prompt,search})});
      const j=await r.json().catch(()=>null);
      if(!r.ok||!j?.brief)throw Error(j?.error||'简报没有返回。');
      setBrief(j);if(Number.isInteger(j.remaining))setLeft(j.remaining);
    }catch(e){setErr(e.message)}finally{setPlanning(false);lock.current=false}
 }
 async function submit(e){
  e.preventDefault();if(lock.current||uploading||!session?.authorized)return;
  if(!prompt.trim()){setErr('先写一句你想生成或修改的内容。');return}
  if(mode!=='generate'&&!source){setErr('先上传一张原图。');return}
  if(mode==='mask'&&(!marked||!maskRef.current)){setErr('先用画笔涂出要修改的区域。');return}
  lock.current=true;setBusy(true);setErr('');
  try{
   const count=mode==='generate'?Number(candidateCount):1, base=items, entries=[];
   const mask=mode==='mask'?await toBlob(maskRef.current):null;
   for(let i=0;i<count;i++){
    setBatchProgress({done:i+1,total:count});
    const f=new FormData(),id=crypto.randomUUID();
    for(const [k,v] of Object.entries({id,mode,prompt,model,quality,size,variant:String(i)}))f.set(k,v);
    if(mode!=='generate')f.set('image',source.blob,'source.jpg');
    if(mask)f.set('mask',mask,'mask.png');
    try{
      const r=await fetch('/api/image',{method:'POST',body:f});
      if(!r.ok){const j=await r.json().catch(()=>null);throw Error(j?.error||'请求未成功，请稍后重试。')}
      if(!r.headers.get('content-type')?.includes('image/webp'))throw Error('图片服务返回了无法识别的结果。');
      const entry={id,mode,prompt,model:mode==='mask'?'studio':model,quality,size,blob:await r.blob(),parent:mode==='generate'?null:parent,created:Date.now(),demo:r.headers.get('X-Studio-Mode')==='demo',tokens:r.headers.get('X-Studio-Tokens'),brief:brief?.brief===prompt?brief:null};
      entries.unshift(entry);
      const list=[...entries,...base].slice(0,30);
      setItems(list);setSelected(id);setShowOriginal(false);
      if(r.headers.has('X-Studio-Remaining'))setLeft(Number(r.headers.get('X-Studio-Remaining')));
      try{await archive(session.workspace,list)}catch{setStorageErr(true)}
    }catch(e){
      throw Error(entries.length?'已保留 '+entries.length+' / '+count+' 张；暂停剩余请求：'+e.message:e.message);
    }
   }
   if(mode==='mask'){setMode('edit');clearMask()}
  }catch(e){setErr(e.message||'暂时无法生成。')}
  finally{setBatchProgress(null);setBusy(false);lock.current=false}
 }
 if(!session||!session.authorized)return <div className="gate"><Card className="gate-card"><span className="brand-icon">✦</span><p className="eyebrow">PRIVATE STUDIO</p><h1>Canvas AI</h1>
  {session?<form onSubmit={login}><p>输入你的专属邀请码，开启图像工作室。</p><label htmlFor="invite">邀请码</label><input id="invite" type="password" autoComplete="current-password" required value={code} onChange={e=>setCode(e.target.value)}/><button className="primary" type="submit">进入工作室 →</button></form>:<p>正在打开工作室…</p>}
  {loginErr&&<p role="alert" className="error">{loginErr}</p>}</Card></div>;
 return <main className="shell">
   <header className="top"><div className="brand"><span className="brand-icon">✦</span><div><strong>Canvas AI</strong><small>IMAGE STUDIO</small></div></div><span className="top-rule"/><span className="project">图像工作室</span><div className="top-right"><Badge className={'status '+(session.demo?'demo':'live')}><i/>{session.demo?'模拟演示 · 不消耗额度':'邀请制 · 已连接'}</Badge>{left!==null&&<span className="quota">今日剩余 {left} 次</span>}{!session.demo&&<button type="button" className="quiet" onClick={logout}>退出</button>}</div></header>
   <div className="work">
    <Card className="history panel" role="complementary" aria-label="版本历史">
     <div className="section-title"><div><label>LIBRARY</label><h2>作品历史</h2></div><span className="count">{items.length}</span></div>
     <Button variant="outline" className="secondary new justify-start" type="button" onClick={fresh} disabled={busy||planning}>＋ 新建创作</Button>
     <div className="timeline">{items.map((x,i)=><button type="button" key={x.id} className={'version '+(selected===x.id?'chosen':'')} onClick={()=>openVersion(x)} disabled={busy} aria-pressed={selected===x.id}>
       <span className="thumb"><Thumb blob={x.blob}/></span><span className="version-text"><b>版本 {items.length-i}</b><small title={x.prompt}>{x.prompt}</small></span>
     </button>)}
     {!items.length&&<p className="muted empty">第一张作品会出现在这里。选择旧版本可重新编辑。</p>}</div>
     <div className="history-foot"><span>{storageErr?'浏览器未能保存历史':'仅保存在此浏览器'}</span>{items.length>0&&<button type="button" onClick={clearHistory} disabled={busy}>清空</button>}</div>
    </Card>
    <Card className="stage panel" role="region" aria-label="画布">
     <div className="stagebar"><div><span className="indicator"/> <b>当前画布</b></div><div className="stage-actions">{source&&active&&mode==='edit'&&<button className="quiet" type="button" onClick={()=>setShowOriginal(x=>!x)}>{showOriginal?'查看结果':'对照原图'}</button>}{active&&downloadURL&&<a className="quiet" download={'canvas-'+active.id.slice(0,8)+'.webp'} href={downloadURL}>下载 ↘</a>}</div></div>
     <div className={'artboard '+(drag?'drag':'')} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);incoming(e.dataTransfer.files[0])}}>
       {mode==='mask'&&source?<MaskCanvas source={source} maskRef={maskRef} brush={brush} version={maskVersion} onDraw={mark}/>:viewURL?<div className="picture"><img src={viewURL} alt="当前图片"/></div>:<div className="placeholder"><div className="art-icon" aria-hidden="true"><svg viewBox="0 0 160 125" fill="none"><defs><linearGradient id="a" x1="25" y1="3" x2="138" y2="109" gradientUnits="userSpaceOnUse"><stop stopColor="#444064"/><stop offset="1" stopColor="#2A2943"/></linearGradient></defs><rect x="22" y="17" width="113" height="88" rx="10" fill="url(#a)" stroke="#847ba0" transform="rotate(-9 80 60)"/><rect x="39" y="25" width="100" height="81" rx="9" fill="#292640" stroke="#aca0c5"/><circle cx="114" cy="46" r="9" fill="#F8CF79"/><path d="m44 93 30-28 17 14 20-10 23 23" stroke="#c1b3ed" strokeWidth="2" strokeLinejoin="round"/><path d="M31 33v20m-10-10h20m103 47v16m-8-8h16" stroke="#f4ca80" strokeWidth="1.5" strokeLinecap="round"/></svg></div><p className="eyebrow">WORKSPACE 01</p><h1>从第一张图开始。</h1><p>写下你的想法，或者把一张原图拖进画布。</p><button className="secondary" type="button" onClick={()=>fileRef.current.click()} disabled={busy||uploading}>上传原图 ↗</button></div>}
       {busy&&<div className="busy" aria-live="polite"><span className="spinner"/> {session.demo?'正在制作模拟样张…':'正在生成图片，请保留此页面…'}</div>}
     </div>
     <div className="stagefoot"><span>{mode==='mask'&&source?'涂抹区是修改提示，区外并不保证逐像素不变。':active?.demo?'模拟样张 · 不是模型生成':active?.tokens?'本次 API 返回 '+active.tokens+' tokens':'PNG / JPEG / WebP · 版本不会覆盖原图'}</span>{active&&<button className="quiet gold" type="button" onClick={continueEditing} disabled={busy||uploading}>以此继续编辑 →</button>}</div>
    </Card>
    <form className="config panel" onSubmit={submit}>
     <div className="section-title"><div><label>CREATION DESK</label><h2>创作设置</h2></div><span className="setting-glyph">✧</span></div>
     <Tabs value={mode} onValueChange={go}><TabsList aria-label="创作模式" className="mode-tabs">{Object.entries(modeNames).map(([m,name])=><TabsTrigger key={m} value={m} disabled={busy||uploading||planning}>{name}</TabsTrigger>)}</TabsList></Tabs>
     <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={fileRef} onChange={e=>{incoming(e.target.files[0]);e.target.value=''}} aria-label="上传 PNG、JPEG 或 WebP"/>
     {mode!=='generate'&&<div className="asset"><span>{source?.label||'尚未选择原图'}</span><button type="button" className="quiet" onClick={()=>fileRef.current.click()} disabled={busy||uploading}>{uploading?'读取中…':'选择文件'}</button></div>}
     {mode==='mask'&&source&&<div className="brush"><label htmlFor="brush">画笔 {brush}px</label><input id="brush" type="range" min="8" max="96" value={brush} onChange={e=>setBrush(e.target.value)}/><button type="button" className="quiet" onClick={clearMask} disabled={busy}>清除选区</button></div>}
     <div className="field"><label htmlFor="prompt">描述 <span>{prompt.length} / 1600</span></label><Textarea id="prompt" value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={1600} placeholder={mode==='generate'?'画面里应该有什么？试着加入构图、风格和光线。':'想改哪里？也可以说说哪些内容要保留。'} disabled={busy||planning}/></div>
     {mode==='generate'&&<div className="chips">{presets.map(([name,p])=><button type="button" key={name} onClick={()=>{setPrompt(p);setBrief(null)}} disabled={busy||planning}>{name}</button>)}</div>}
     <div className="crew">
      <div className="crew-top"><b>创作助手</b><Badge className="crew-chip">{session.demo?'模拟':'Sol · 按需'}</Badge></div>
      <p>先整理构图和保留项，再由你决定是否应用。直接生成不会调用助手。</p>
      <label className="crew-check"><input type="checkbox" checked={search} onChange={e=>setSearch(e.target.checked)} disabled={planning||busy||session.demo}/><Search size={13}/> 允许按需查阅公开资料</label>
      <Button type="button" variant="secondary" onClick={plan} disabled={busy||planning||uploading}>{planning?'正在整理…':'整理创作简报'}</Button>
      {brief&&<div className="brief-result"><p>{brief.demo?'模拟建议 · 未搜索':brief.searchUsed?'已查阅公开资料':'未使用网页搜索'}</p><p>{brief.brief}</p>
        {brief.sources?.length>0&&<div className="refs">{brief.sources.map(x=><a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>)}</div>}
        <Button size="sm" type="button" variant="ghost" onClick={()=>setPrompt(brief.brief)} disabled={busy}>应用这份简报</Button>
      </div>}
     </div>
     <div className="fields">
      <div className="field"><label id="model-label" htmlFor="model">模型</label><Pick id="model" value={mode==='mask'?'studio':model} onChange={setModel} disabled={busy||mode==='mask'}><SelectItem value="draft">2.5 Flare · 经济草稿</SelectItem><SelectItem value="fast">2.6 Flare · 快速迭代</SelectItem><SelectItem value="studio">2.6 Sunburst · 精细编辑</SelectItem></Pick></div>
      <div className="two"><div className="field"><label id="size-label" htmlFor="size">画幅</label><Pick id="size" value={size} onChange={setSize} disabled={busy}><SelectItem value="1024x1024">1:1 方形</SelectItem><SelectItem value="1536x1024">3:2 横图</SelectItem><SelectItem value="1024x1536">2:3 竖图</SelectItem></Pick></div>
      <div className="field"><label id="quality-label" htmlFor="quality">质量</label><Pick id="quality" value={quality} onChange={setQuality} disabled={busy}><SelectItem value="low">低</SelectItem><SelectItem value="medium">中</SelectItem><SelectItem value="high">高</SelectItem></Pick></div></div>
      {mode==='generate'&&<div className="field"><label id="count-label" htmlFor="count">候选数量</label><Pick id="count" value={candidateCount} onChange={setCandidateCount} disabled={busy}><SelectItem value="1">1 张 · 快速预览</SelectItem><SelectItem value="2">2 张 · 做对比</SelectItem><SelectItem value="4">4 张 · 探索方向</SelectItem></Pick>{candidateCount!=='1'&&<span className="candidate-note">逐张生成；失败会保留已完成的候选，不自动重试。</span>}</div>}
     </div>
     {err&&<p role="alert" className="error">{err}</p>}
     <div className="run"><Button className="primary" type="submit" disabled={busy||planning||uploading}><Sparkles/> {busy&&batchProgress?'处理中 '+batchProgress.done+' / '+batchProgress.total:session.demo?'运行模拟演示':mode==='generate'?'生成 '+candidateCount+' 张':'应用编辑'}</Button><p>{session.demo?'演示不会调用 OpenAI。':'每张候选独立计入一次试用额度。'}</p></div>
    </form>
   </div>
   <footer className="foot"><span>CANVAS AI / EARLY ACCESS</span><span>你的图像，你的版本。</span></footer>
 </main>
}
