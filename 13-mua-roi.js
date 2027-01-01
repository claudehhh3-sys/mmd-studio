
// ===== Múa rối: kéo ghi + giữ dáng =====
{
const CH={hip:['センター','上半身'],L:['左腕','左ひじ'],R:['右腕','右ひじ'],head:['首','頭'],sh:['左肩','右肩'],o:[]};
let seen,blocks=[],hist=[],lag=true,sel=0,T0=0;
const audio=new Audio(),total=()=>blocks.reduce((s,b)=>s+b.d,0);
const src=T=>{for(const b of blocks){if(T<=b.d)return b.a+(b.b-b.a)*T/b.d;T-=b.d}return len+T};
const sync=()=>{const end=Math.max(0,...blocks.map(b=>b.b));if(len>end+.01)blocks.push({a:end,b:len,d:len-end})};
const copy=()=>({take:Object.fromEntries(Object.entries(take).map(([c,a])=>[c,a.slice()])),keys:keys.map(k=>({...k})),blocks:blocks.map(b=>({...b})),len});
const snap=()=>{hist.push(copy());if(hist.length>20)hist.shift()};
const conv=(d,q,p)=>{const f=v=>v.map(x=>x&&{q:q(x.q),p:x.p?p(x.p):null});const all=a=>Object.fromEntries(Object.entries(a).map(([c,v])=>[c,f(v)]));
  return {len:d.len,blocks:d.blocks.map(b=>({...b})),take:Object.fromEntries(Object.entries(d.take).map(([c,a])=>[c,a.map(f)])),keys:d.keys.map(k=>({t:k.t,v:all(k.v)}))}};
const commit=()=>{sync();if(M)M.dance=conv(copy(),q=>q.asArray(),p=>p.asArray()),seen=M.dance};
let M=null,take={},keys=[],len=0,t=0,mode='',t0=0,smooth=3;const held={};
const B=n=>M.model.runtimeBones.find(b=>b.name===n);
const read=c=>CH[c].map(n=>{const b=B(n);return b&&{q:getQ(b).clone(),p:n==='センター'||n.endsWith('ＩＫ')?b.linkedBone.position.clone():null}});
const write=(c,v)=>CH[c].forEach((n,i)=>{const b=B(n);if(b&&v[i]){b.linkedBone.rotationQuaternion=v[i].q.clone();if(v[i].p)b.linkedBone.position=v[i].p.clone()}});
const mix=(a,b,w)=>a.map((x,i)=>x&&{q:Q.Slerp(x.q,b[i].q,w),p:x.p&&V.Lerp(x.p,b[i].p,w)});
const ease=x=>x*x*(3-2*x);
function sample(c,time){
  const f=Math.round(time*30),T=take[c];let v=null;
  if(T?.length){
    v=T[Math.min(f,T.length-1)];let n=1;
    for(let d=1;d<=smooth;d++)for(const s of [f-d,f+d])if(T[s])v=mix(v,T[s],1/++n);
    for(const k of keys){const d=Math.abs(time-k.t);if(d<.4&&k.v[c])v=mix(v,k.v[c],ease(1-d/.4))}
  }else if(keys.length){
    const i=keys.findIndex(k=>k.t>time),a=keys[i<0?keys.length-1:Math.max(0,i-1)],b=keys[i<0?keys.length-1:i];
    v=a===b?a.v[c]:mix(a.v[c],b.v[c],ease((time-a.t)/(b.t-a.t)));
  }
  return v;
}
const el=(tag,css,text,parent=document.body)=>{const e=document.createElement(tag);e.style.cssText=css;e.textContent=text;parent.append(e);return e};
const ui=el('div','display:none','');
const pad=(c,text,css)=>{
  const p=el('div','position:fixed;z-index:50;width:88px;height:88px;border-radius:50%;background:#0008;color:#fff;border:2px solid #fff;touch-action:none;user-select:none;display:flex;align-items:center;justify-content:center;font:600 14px system-ui;'+css,text,ui);
  p.onpointerdown=e=>{
    p.setPointerCapture(e.pointerId);
    const k=2*camera.radius*Math.tan(camera.fov/2)/$('c').clientHeight,s=held[c]={x:e.clientX,y:e.clientY,v:read(c),
      r:camera.getDirection(new V(1,0,0)).scale(k),u:camera.getDirection(new V(0,1,0)).scale(k)};
    if(c==='hip'||c==='head')return;
    const side=c==='L'?'左':'右',top=B(side+'腕'),mid=B(side+'ひじ'),end=B(side+'手首');if(!end)return;
    const A=bonePos(top),Bm=bonePos(mid),u=A.subtract(Bm),w=bonePos(end).subtract(Bm);
    let n=V.Cross(u,w);if(n.length()<.02*u.length()*w.length())n=V.Cross(new V(0,0,1).applyRotationQuaternion(worldRot(null)),u);
    Object.assign(s,{top,mid,A,B:Bm,w,n:n.normalize(),a:u.length(),b:w.length(),E:bonePos(end),
      ang:Math.acos(Math.max(-1,Math.min(1,V.Dot(u,w)/(u.length()*w.length())))),pt:worldRot(top.parentBone),pm:worldRot(mid.parentBone)});
  };
  p.onpointermove=e=>{
    const s=held[c];if(!s)return;
    const d=s.r.scale(e.clientX-s.x).subtract(s.u.scale(e.clientY-s.y));
    if(c==='hip'){
      const local=d.applyRotationQuaternion(Q.Inverse(worldRot(null)));
      const tilt=Q.RotationAxis(new V(0,0,1),(e.clientX-s.x)*.0025);
      write(c,s.v.map((x,i)=>x&&{q:i?x.q.multiply(tilt):x.q,p:x.p&&x.p.add(local)}));return;
    }
    if(c==='head'){const q=Q.RotationYawPitchRoll((e.clientX-s.x)*.006,(e.clientY-s.y)*.006,0);write(c,s.v.map((x,i)=>x&&(i?{q:x.q.multiply(q)}:x)));return}
    if(!s.top)return;
    const to=s.E.add(d).subtract(s.A),dist=Math.max(Math.abs(s.a-s.b)+.01,Math.min(s.a+s.b-.001,to.length()));
    const bend=Q.RotationAxis(s.n,Math.acos(Math.max(-1,Math.min(1,(s.a*s.a+s.b*s.b-dist*dist)/(2*s.a*s.b))))-s.ang);
    const reach=s.B.add(s.w.applyRotationQuaternion(bend)).subtract(s.A).normalize();
    const aim=Q.FromUnitVectorsToRef(reach,to.normalize(),new Q()),loc=(P,D,l)=>Q.Inverse(P).multiply(D).multiply(P).multiply(l);
    write(c,[{q:loc(s.pt,aim,s.v[0].q)},{q:loc(s.pm,bend,s.v[1].q)}]);
  };
  p.onpointerup=p.onpointercancel=()=>delete held[c];
};
pad('R','Tay R','left:8px;bottom:170px');pad('L','Tay L','right:8px;bottom:170px');pad('head','Đầu','left:calc(50% - 44px);bottom:266px');pad('hip','Hông','left:calc(50% - 44px);bottom:170px');
const bar=el('div','position:fixed;z-index:51;left:4px;right:4px;bottom:calc(6px + env(safe-area-inset-bottom,0px));display:flex;flex-wrap:wrap;gap:6px;justify-content:center;color:#fff;text-shadow:0 1px 3px #000;font:13px system-ui','',ui);
const info=el('div','width:100%;text-align:center','',bar);
const seek=el('input','width:100%','',bar);Object.assign(seek,{type:'range',min:0,step:.05,value:0});
const btn=(text,fn)=>{const b=el('button','min-height:40px;padding:0 12px',text,bar);b.onclick=fn;return b};
const strip=el('div','width:100%;display:flex;height:34px;gap:2px','',bar);
const draw=()=>{strip.textContent='';blocks.forEach((b,i)=>{const d=el('div',`flex:${b.d} 1 0;min-width:22px;position:relative;border-radius:4px;background:${i===sel?'#c60':b.a===b.b?'#555':'#268'}`,b.a===b.b?'❚❚':b.d.toFixed(1),strip);d.onclick=()=>{sel=i;draw()};
  const h=el('div','position:absolute;right:0;top:0;bottom:0;width:14px;background:#fff8;touch-action:none','',d);let s;
  h.onpointerdown=e=>{e.stopPropagation();snap();h.setPointerCapture(e.pointerId);s={x:e.clientX,d:b.d,k:total()/strip.clientWidth}};
  h.onpointermove=e=>{if(!s)return;b.d=Math.max(.1,s.d+(e.clientX-s.x)*s.k);d.style.flexGrow=b.d;d.firstChild.textContent=b.d.toFixed(1)};
  h.onpointerup=h.onpointercancel=()=>{s=null;commit();draw();show()}})};
const show=()=>{seek.max=Math.max(total(),len,10);seek.value=T0;info.textContent=(mode==='rec'?'● Đang ghi ':mode?'▶ ':'')+T0.toFixed(1)+'s / '+total().toFixed(1)+'s · Dáng: '+(keys.map(k=>k.t.toFixed(1)).join(', ')||'chưa có')};
const pose=()=>{for(const c in CH){const v=sample(c,t);if(v)write(c,v)}
  if(lag&&mode==='play'){const x=s=>sample('hip',s)?.[0]?.p?.x??0,roll=Math.max(-.25,Math.min(.25,(x(Math.max(0,t-.2))-x(t))*.12));
    for(const [n,k] of [['首',1],['左肩',.4],['右肩',.4]]){const b=B(n);if(b)b.linkedBone.rotationQuaternion=getQ(b).multiply(Q.RotationAxis(new V(0,0,1),roll*k))}}
  show()};
const stop=()=>{const r=mode==='rec';mode='';audio.pause();if(r){commit();draw()}show()};
const go=m=>{stop();if(m==='rec')snap();if(audio.src){audio.currentTime=0;audio.play()}mode=m;t=T0=0;t0=performance.now();choose(null)};
btn('● Ghi',()=>go('rec'));btn('▶ Xem lại',()=>go('play'));btn('■ Dừng',stop);
seek.oninput=()=>{stop();T0=+seek.value;t=src(T0);pose()};
btn('Giữ dáng',()=>{stop();snap();const v={};for(const c in CH)v[c]=read(c);keys=keys.filter(k=>Math.abs(k.t-t)>.1);keys.push({t,v});keys.sort((a,b)=>a.t-b.t);len=Math.max(len,t);commit();draw();show()});
const shift=d=>{const k=[...keys].sort((a,b)=>Math.abs(a.t-t)-Math.abs(b.t-t))[0];if(!k)return;snap();k.t=Math.max(0,k.t+d);keys.sort((a,b)=>a.t-b.t);t=k.t;len=Math.max(len,t);commit();draw();pose()};
btn('Dáng sớm hơn',()=>shift(-.1));btn('Dáng muộn hơn',()=>shift(.1));
const sm=btn('Mượt: vừa',()=>{smooth=smooth===3?8:smooth===8?0:3;sm.textContent='Mượt: '+({0:'tắt',3:'vừa',8:'nhiều'})[smooth]});
btn('Xoá hết',function(){if(this.textContent!=='Chạm lần nữa'){this.textContent='Chạm lần nữa';setTimeout(()=>this.textContent='Xoá hết',2000);return}stop();snap();take={};keys=[];blocks=[];len=t=T0=0;commit();draw();show()});
btn('↶ Hoàn tác',()=>{stop();const h=hist.pop();if(!h)return;({take,keys,blocks,len}=h);commit();draw();pose()});
const cut=()=>{let T=T0;for(let i=0;i<blocks.length;i++){const b=blocks[i];if(T<b.d){if(T<.1)return i;const s=b.a+(b.b-b.a)*T/b.d;blocks.splice(i,1,{a:b.a,b:s,d:T},{a:s,b:b.b,d:b.d-T});return i+1}T-=b.d}return blocks.length};
const edit=fn=>()=>{stop();snap();fn();commit();draw();show()};
btn('✂ Cắt',edit(cut));btn('Chèn dừng',edit(()=>{const s=src(T0),i=cut();blocks.splice(i,0,{a:s,b:s,d:.5})}));
btn('⇤ Đổi chỗ',edit(()=>{if(sel>0&&blocks[sel]){blocks.splice(sel-1,2,blocks[sel],blocks[sel-1]);sel--}}));
btn('Xoá khối',edit(()=>blocks.splice(sel,1)));
const lb=btn('Tự trễ: bật',()=>{lag=!lag;lb.textContent='Tự trễ: '+(lag?'bật':'tắt')});
const file=el('input','display:none','',ui);file.type='file';file.accept='audio/*';file.onchange=()=>{const f=file.files[0];if(f){audio.src=URL.createObjectURL(f);nb.textContent='♪ '+f.name.slice(0,14)}};
const nb=btn('♪ Chọn nhạc',()=>file.click());
const exit=()=>{stop();ui.style.display='none';$('props').style.display='';scene.getEngine().resize();M=null};
btn('Thoát',exit);
scene.onBeforeRenderObservable.add(()=>{
  if(!M)return;if(cur!==M)return exit();if(!mode)return;
  T0=(performance.now()-t0)/1000;t=src(T0);
  if(mode==='play'){if(T0>=total()){stop();return}pose();return}
  const f=Math.round(t*30);
  for(const c in CH){
    const T=take[c]??=[];
    if(!held[c]&&T[f]){write(c,sample(c,t));continue}
    const v=read(c);for(let i=T.length;i<=f;i++)T[i]=v;T[f]=v;
  }
  len=Math.max(len,t);show();
});
let owner=null;
const open=el('button','width:100%;min-height:44px;margin-bottom:8px','Múa rối (tự tạo điệu nhảy)',$('t-bone'));
$('t-bone').prepend(open);
open.onclick=()=>{
  if(!cur?.model)return say('Hãy mở mô hình PMX trước.');
  M=cur;
  CH.o=cur.model.runtimeBones.map(b=>b.name).filter(n=>(MAIN.test(n)||/^[左右]足ＩＫ$/.test(n))&&!Object.entries(CH).some(([c,a])=>c!=='o'&&a.includes(n)));
  if(owner!==cur||seen!==cur.dance){owner=cur;seen=cur.dance;hist=[];t=T0=0;({take,keys,blocks,len}=cur.dance?conv(cur.dance,a=>Q.FromArray(a),a=>V.FromArray(a)):{take:{},keys:[],blocks:[],len:0})}
  sync();draw();setPlaying(false);choose(null);ui.style.display='';$('props').style.display='none';scene.getEngine().resize();show();
};
}
