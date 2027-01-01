
// ===== Tạo biểu cảm bằng cách kéo trên mặt =====
{
// mỗi vùng: [lên, xuống, trái, phải]; mỗi hướng lấy tên shape key đầu tiên mô hình có
const Z=[
 {x:0,y:-.8,w:2.3,h:.6,m:[['上'],['怒り','下'],['困る'],['にこり','真面目']]},
 {x:-.5,y:0,w:.95,h:.7,eye:1,m:[['びっくり'],['ウィンク右','ｳｨﾝｸ２右','まばたき'],['じと目'],['笑い']]},
 {x:.5,y:0,w:.95,h:.7,eye:1,m:[['びっくり'],['ウィンク','まばたき'],['笑い'],['じと目']]},
 {x:0,y:1.15,w:1.6,h:.85,m:[['口角上げ','にやり','にっこり'],['あ'],['う','お'],['い','え']]}];
let on=null,saved;const tween=new Map();
const names=()=>new Set(on.model.morph.morphs.map(m=>m.name));
for(const z of Z){
  const el=z.el=document.createElement('div');el.className='fp';el.hidden=true;document.body.append(el);
  let s=null;z.v=[0,0];
  el.onpointerdown=e=>{
    el.setPointerCapture(e.pointerId);
    const have=names(),list=z.m.map(q=>q.find(n=>have.has(n))),all=[...new Set(list.filter(Boolean))];
    s={x:e.clientX,y:e.clientY,v:[...z.v],list,all,o:on,from:all.map(n=>[n,+on.model.morph.getMorphWeight(n)||0]),to:null};
  };
  el.onpointermove=e=>{
    if(!s||!on)return;
    const c=q=>Math.max(-1,Math.min(1,q)),x=c(s.v[0]+(e.clientX-s.x)/110),y=c(s.v[1]+(e.clientY-s.y)/110);z.v=[x,y];
    const w=[-y,y,-x,x].map(q=>Math.max(0,q)**1.3),sum={};
    s.list.forEach((n,i)=>{if(n)sum[n]=Math.min(1,(sum[n]||0)+w[i])});
    s.to=s.all.map(n=>[n,sum[n]||0]);aim(s.to);
    el.textContent=s.to.filter(q=>q[1]>.05).map(q=>q[0]+' '+Math.round(q[1]*100)).join(' + ');
  };
  el.onpointerup=el.onpointercancel=()=>{if(s?.to)record(s.from,s.to,applier(s.o),[s.o]);s=null;el.textContent=''};
}
const applier=o=>v=>{tween.clear();for(const [n,w] of v)o.model.morph.setMorphWeight(n,w)};
const aim=list=>{for(const [n,w] of list)tween.set(n,w)};
// mặt chuyển dần tới đích thay vì nhảy ngay
let last=performance.now(),next=0,base=null;
scene.onBeforeRenderObservable.add(()=>{
  const t=performance.now(),k=1-Math.exp(-(t-last)/90);last=t;
  const m=cur?.model?.morph;if(!m)return;
  if(on===cur)for(const [n,w] of tween){const c=+m.getMorphWeight(n)||0,v=Math.abs(w-c)<.005?w:c+(w-c)*k;m.setMorphWeight(n,v);if(v===w)tween.delete(n)}
  if(!blink.checked)return;
  if(!next)next=t+2000;
  if(t>=next){
    base??={m,v:+m.getMorphWeight('まばたき')||0};
    const u=(t-next)/180;
    base.m.setMorphWeight('まばたき',u<1?Math.max(base.v,Math.sin(Math.PI*u)):base.v);
    if(u>=1){base=null;next=t+2000+Math.random()*3000}
  }
});
const MOOD={'Vui':{'笑い':.75,'にこり':.6,'口角上げ':.7,'あ':.25},'Buồn':{'困る':.9,'じと目':.25,'口角下げ':.8,'下':.3},
'Giận':{'怒り':.9,'じと目':.35,'∧':.6,'口角下げ':.4},'Ngạc nhiên':{'上':.8,'びっくり':.7,'お':.6},'Ngại':{'困る':.55,'なごみ':.4,'照れ':1,'口角上げ':.35}};
const moods=document.createElement('div');moods.style.cssText='display:flex;gap:6px;flex-wrap:wrap;justify-content:center;width:100%';
for(const k in MOOD){
  const q=document.createElement('button');q.textContent=k;moods.append(q);
  q.onclick=()=>{
    const have=names(),all=[...new Set(Object.values(MOOD).flatMap(Object.keys))].filter(n=>have.has(n));
    const from=all.map(n=>[n,+on.model.morph.getMorphWeight(n)||0]),to=all.map(n=>[n,MOOD[k][n]||0]);
    Z.forEach(z=>z.v=[0,0]);aim(to);record(from,to,applier(on),[on]);
  };
}
const lb=document.createElement('label');lb.style.cssText='color:#fff;text-shadow:0 1px 3px #000;font:14px system-ui;align-self:center';
const blink=document.createElement('input');blink.type='checkbox';lb.append(blink,' Tự chớp mắt');
$('fbar').prepend(moods);$('fbar').append(lb);
const bone=n=>on.model.runtimeBones.find(b=>b.name===n);
function close(){
  if(!on)return;for(const [n,w] of tween)on.model.morph.setMorphWeight(n,w);tween.clear();on=null;Z.forEach(z=>z.el.hidden=true);$('fbar').style.display='none';$('props').style.display='';
  camera.alpha=saved.a;camera.beta=saved.b;camera.radius=saved.r;camera.target=saved.t;camera.lowerRadiusLimit=saved.min;
  scene.getEngine().resize();buildMorphs();
}
function open(){
  if(!cur?.model)return say('Hãy mở mô hình PMX trước.');
  on=cur;const L=bone('左目'),R=bone('右目');
  if(!L||!R){on=null;return say('Mô hình không có xương mắt chuẩn. Hãy dùng thanh trượt.')}
  setTool('');
  saved={o:cur,a:camera.alpha,b:camera.beta,r:camera.radius,t:camera.target.clone(),min:camera.lowerRadiusLimit};
  const a=bonePos(L),b=bonePos(R),mid=a.add(b).scale(.5),f=new V(0,0,-1).applyRotationQuaternion(worldRot(bone('頭')));
  camera.lowerRadiusLimit=null;camera.target=mid.add(new V(0,-V.Distance(a,b)*.3,0));
  camera.alpha=Math.atan2(f.z,f.x);camera.beta=Math.PI/2;camera.radius=V.Distance(a,b)*9;
  $('props').style.display='none';$('fbar').style.display='flex';scene.getEngine().resize();
}
scene.onAfterRenderObservable.add(()=>{
  if(!on)return;if(cur!==on)return close();
  const c=$('c').getBoundingClientRect(),vp=new BABYLON.Viewport(0,0,c.width,c.height);
  const P=n=>V.Project(bonePos(bone(n)),BABYLON.Matrix.IdentityReadOnly,scene.getTransformMatrix(),vp);
  const a=P('左目'),b=P('右目'),d=Math.hypot(a.x-b.x,a.y-b.y),mx=c.left+(a.x+b.x)/2,my=c.top+(a.y+b.y)/2;
  for(const z of Z){const w=z.w*d,h=z.h*d;Object.assign(z.el.style,{left:mx+z.x*d-w/2+'px',top:my+z.y*d-h/2+'px',width:w+'px',height:h+'px'});z.el.hidden=false}
});
$('fend').onclick=close;
$('fclr').onclick=()=>{
  const o=on,all=[...names()],apply=v=>{for(const [n,w] of v)o.model.morph.setMorphWeight(n,w)};
  tween.clear();Z.forEach(z=>z.v=[0,0]);const done=begin(()=>all.map(n=>[n,+o.model.morph.getMorphWeight(n)||0]),apply,[o]);apply(all.map(n=>[n,0]));done();
};
const btn=document.createElement('button');btn.textContent='Chỉnh trên mặt';btn.style.cssText='width:100%;min-height:44px;margin-bottom:8px';btn.onclick=open;
$('morphs').before(btn);
document.querySelector('[data-tab="face"]').addEventListener('click',()=>{if(cur?.model&&!on)open()});
}
