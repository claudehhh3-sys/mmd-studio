
// ===== Chuyển động phụ: jiggle xương, bake, shape key theo góc khớp, viền sáng =====
{
const S=$('t-soft'), P={'Thịt':[2.8,.35],'Săn chắc':[4.5,.6],'Phụ kiện':[2.2,.18],'Thạch':[1.8,.1]};
const el=(tag,text,box=S)=>box.appendChild(Object.assign(document.createElement(tag),{textContent:text||''}));
const sel=(label,names,box=S)=>{const l=el('label',label,box),x=el('select','',l);x.style.maxWidth='100%';for(const n of names)x.add(new Option(n,n));return x};
const slide=(label,min,max,step,value)=>ctl(S,label,range(min,max,step,value),()=>{});
const need=()=>{if(cur?.model)return true;say('Hãy mở và chọn một mô hình PMX trước.');return false};
const bone=n=>cur.model.runtimeBones.find(b=>b.name===n);

head(S,'Điểm rung theo xương');
const bs=sel('Xương',[]), preset=sel('Kiểu',Object.keys(P));
const freq=slide('Độ cứng (nhịp)',1,7,.1,2.8), damp=slide('Độ đầm',.05,1,.01,.35),
      amt=slide('Độ nảy',0,3,.05,1), lim=slide('Giới hạn rung',.005,.1,.005,.03), size=slide('Cỡ vùng',.03,.3,.01,.1);
preset.onchange=()=>{[freq.value,damp.value]=P[preset.value];apply()};
const add=el('button','Thêm điểm rung'), list=el('div');
// Kéo thanh nào thì điểm rung của xương đang chọn đổi theo
function apply(){const j=cur?.jig?.find(x=>x.name===bs.value);if(j)Object.assign(j,{f:+freq.value,z:+damp.value,a:+amt.value,m:+lim.value,r:+size.value})}
for(const x of [freq,damp,amt,lim,size])x.oninput=apply;
bs.onchange=()=>{const j=cur?.jig?.find(x=>x.name===bs.value);if(j){freq.value=j.f;damp.value=j.z;amt.value=j.a;lim.value=j.m;size.value=j.r}};
function showList(){list.textContent='';for(const j of cur?.jig||[]){const b=el('button','Xóa '+j.name,list);b.onclick=()=>{cur.jig.splice(cur.jig.indexOf(j),1);cur.bake=null;showList()}}}
add.onclick=()=>{
  if(!need()||!bs.value)return;cur.jig??=[];
  if(cur.jig.some(j=>j.name===bs.value))return say('Xương này đã có điểm rung.');
  if(cur.jig.length>=4)return say('Tối đa 4 điểm rung cho mỗi mô hình.');
  cur.jig.push({name:bs.value,p:null,v:new V(),t:new V(),off:new V()});cur.bake=null;apply();showList();
  say('Đã thêm điểm rung. Phát chuyển động hoặc kéo mô hình để thử.');
};

head(S,'Bake và giảm rung dư');
const rec=ctl(S,'Ghi khi đang phát',{type:'checkbox'},v=>{if(v&&need()){cur.bake=new Map();use.checked=false;say('Bấm Phát để ghi độ rung.')}});
const use=ctl(S,'Dùng bản đã ghi',{type:'checkbox'},v=>{if(v){rec.checked=false;if(!cur?.bake?.size)say('Chưa có bản ghi.')}});
const win=slide('Làm mượt (khung)',0,6,1,1), keep=slide('Giữ lại độ rung',0,1.5,.05,.8);

head(S,'Shape key theo góc khớp');
const ms=sel('Shape key',[]), kb=sel('Xương khớp',[]), deg=slide('Góc đạt 100% (độ)',15,150,5,90);
const link=el('button','Gắn shape key vào khớp'), links=el('div');
function showLinks(){links.textContent='';for(const d of cur?.drv||[]){const b=el('button','Gỡ '+d.morph+' khỏi '+d.bone,links);b.onclick=()=>{cur.drv.splice(cur.drv.indexOf(d),1);cur.model.morph.setMorphWeight(d.morph,0);showLinks()}}}
link.onclick=()=>{if(!need()||!ms.value)return;cur.drv=(cur.drv||[]).filter(d=>d.morph!==ms.value);cur.drv.push({morph:ms.value,bone:kb.value,max:deg.value*Math.PI/180});showLinks()};

head(S,'Viền sáng (rim light)');
ctl(S,'Cường độ',range(0,1.5,.05,0),v=>RIM.v=v);
ctl(S,'Màu',{type:'color',value:'#ffffff'},v=>RIM.c=col(v));

let shown, last=performance.now();window.softRefresh=()=>shown=null;
scene.onBeforeRenderObservable.add(()=>{
  const now=performance.now(), dt=Math.min((now-last)/1000,.05);last=now;
  if(shown!==cur){shown=cur;const bn=cur?.model?.runtimeBones.map(b=>b.name)||[];
    for(const x of [bs,kb])x.replaceChildren(...bn.map(n=>new Option(n,n)));
    ms.replaceChildren(...(cur?.model?.morph.morphs||[]).map(m=>new Option(m.name,m.name)));
    rec.checked=use.checked=false;showList();showLinks()}
  const frame=Math.round(window.TL?.on?TL.frame:runtime.currentFrameTime);
  for(const o of objs){
    if(!o.model)continue;
    for(const d of o.drv||[]){const b=o.model.runtimeBones.find(x=>x.name===d.bone);if(b)o.model.morph.setMorphWeight(d.morph,Math.min(1,2*Math.acos(Math.min(1,Math.abs(getQ(b).w)))/d.max))}
    (o.jig||[]).forEach((j,i)=>{
      const b=o.model.runtimeBones.find(x=>x.name===j.name), m=b.worldMatrix;
      j.t=V.TransformCoordinates(new V(m[12],m[13],m[14]),o.mesh.getWorldMatrix());
      if(!j.p||V.Distance(j.p,j.t)>o.H*.3){j.p=j.t.clone();j.v.setAll(0)}
      const w=2*Math.PI*j.f, n=Math.max(1,Math.ceil(dt*120)), h=dt/n;
      for(let k=0;k<n;k++){j.v.addInPlace(j.t.subtract(j.p).scale(w*w*h).subtract(j.v.scale(Math.min(1,2*j.z*w*h))));j.p.addInPlace(j.v.scale(h))}
      let off=j.p.subtract(j.t).scale(j.a);const max=j.m*o.H, len=off.length();
      if(len>max)off.scaleInPlace(max/len);
      if(o===cur&&(playing||window.TL?.on)&&rec.checked&&o.bake){const r=o.bake.get(frame)||[];r[i]=off.clone();o.bake.set(frame,r)}
      if(o===cur&&use.checked&&o.bake?.size){
        const sum=new V();let c=0;
        for(let f=frame-+win.value;f<=frame+ +win.value;f++){const r=o.bake.get(f)?.[i];if(r){sum.addInPlace(r);c++}}
        if(c)off=sum.scale(keep.value/c);
      }
      j.off=off;
    });
  }
});
}
