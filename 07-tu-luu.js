
// ===== Tự lưu, khôi phục, hoàn tác khóa / điểm rung / shape key =====
const getCam=()=>({a:camera.alpha,b:camera.beta,r:camera.radius,t:camera.target.asArray()});
const setCam=c=>{camera.target.fromArray(c.t);camera.alpha=c.a;camera.beta=c.b;camera.radius=c.r};
{
let down=0, warned=false;
addEventListener('pointerdown',()=>down++,true);
for(const n of ['pointerup','pointercancel'])addEventListener(n,()=>down=0,true);
let wake=0;
for(const n of ['pointerdown','pointermove','pointerup','wheel','keydown','input','change','click'])addEventListener(n,()=>wake=performance.now(),{capture:true,passive:true});
window.isIdle=()=>!(playing||TL.on||busy||exporting||down||$('spin').checked||performance.now()-wake<3000);

const work=o=>({dance:o.dance||null,keys:o.keys||[],jig:(o.jig||[]).map(({name,f,z,a,m,r})=>({name,f,z,a,m,r})),drv:o.drv||[],lag:o.lag||null,spline:!!o.spline});
const putWork=(o,w)=>{
  for(const d of o.drv||[])if(!w.drv.some(x=>x.morph===d.morph))o.model.morph.setMorphWeight(d.morph,0);
  Object.assign(o,{spline:!!w.spline,lag:w.lag?{...w.lag}:null,keys:structuredClone(w.keys),dance:w.dance,drv:structuredClone(w.drv),jig:w.jig.map(j=>({...j,p:null,v:new V(),t:new V(),off:new V()})),bake:null,sample:false});
  softRefresh();TL.refresh();
};
const keyOf=o=>'mmd-auto:'+o.name+':'+geo(o).reduce((n,m)=>n+m.softW.length,0);
const sparse=o=>geo(o).map(m=>{const x=[];m.softW.forEach((w,i)=>{if(w)x.push(i,+w.toFixed(3))});return x});
function snap(o){
  if(o.swRev!==(o.wrev||0)){o.swRev=o.wrev||0;o.sw=sparse(o)}
  return JSON.stringify({w:work(o),p:o.anim||playing||TL.on?null:getP(o),t:getT(o),cam:getCam(),len:TL.len(),rim:[RIM.v,RIM.c.toHexString()],has:o.has,sw:o.sw});
}
const bar=document.body.appendChild(document.createElement('div'));
bar.style.cssText='position:fixed;left:8px;right:8px;top:calc(56px + env(safe-area-inset-top,0px));z-index:99;margin:auto;max-width:420px;padding:10px;border-radius:8px;background:#222;color:#fff;border:1px solid #666';
bar.hidden=true;
function offer(o,raw){
  bar.hidden=false;bar.textContent='Có bản tự lưu của “'+o.name+'”. ';
  const btn=(t,fn)=>{const b=bar.appendChild(document.createElement('button'));b.textContent=t;b.style.cssText='margin:4px;min-height:36px';b.onclick=fn};
  btn('Khôi phục',()=>{
    try{
      const d=JSON.parse(raw);setPlaying(false);TL.on=false;choose(null);
      putWork(o,d.w);o.lagSig=undefined;if(d.p){o.anim=null;o.model.setRuntimeAnimation(null);setP(o,d.p)}else if(d.w.keys.length){o.anim=null;o.model.setRuntimeAnimation(null);TL.refresh();TL.go(0)}
      setT(o,d.t);setCam(d.cam);TL.setLen(d.len);RIM.v=d.rim[0];RIM.c=col(d.rim[1]);
      const done=beginW(o);
      geo(o).forEach((m,k)=>{m.softW.fill(0);const x=d.sw[k]||[];for(let i=0;i<x.length;i+=2)m.softW[x[i]]=x[i+1];m.updateVerticesData('aSoft',m.softW)});
      o.has=d.has;done();o.ask=false;bar.hidden=true;transforms();poseUI();say('Đã khôi phục bản tự lưu.');
    }catch(e){console.warn(e);say('Không khôi phục được: '+e.message)}
  });
  btn('Bỏ bản này',()=>{try{localStorage.removeItem(keyOf(o))}catch{}o.ask=false;bar.hidden=true});
}
function autosave(o){
  if(!o?.model||o.ask||o.first===undefined)return;
  const s=snap(o);if(s===o.saved||(o.saved===undefined&&s===o.first))return;
  try{localStorage.setItem(keyOf(o),s);o.saved=s}
  catch(e){if(!warned){warned=true;say('Bộ nhớ trình duyệt đầy, không tự lưu được. Hãy dùng Lưu dự án.')}}
}
let seen=null,tick=0;
setInterval(()=>{
  const o=cur;
  if(o!==seen){seen=o;bar.hidden=true;tick=0;
    if(o?.ask)offer(o,o.ask)}
  if(!o?.model||busy||down||paintDone)return;
  const h=JSON.stringify(work(o));
  if(o.hw===undefined){
    o.hw=h;o.first=snap(o);let raw=null;try{raw=localStorage.getItem(keyOf(o))}catch{}
    if(raw){o.ask=raw;offer(o,raw)}
  }else if(h!==o.hw){
    const from=JSON.parse(o.hw);o.hw=h;
    record(from,JSON.parse(h),v=>{putWork(o,v);o.hw=JSON.stringify(work(o))},[o]);
  }
  if(++tick%5===0)autosave(o);
},400);
for(const n of ['visibilitychange','pagehide'])addEventListener(n,()=>autosave(cur));
}
