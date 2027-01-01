
// ===== Vật lý Ammo.js =====
const AMMO='https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/';
const physicsReady=(async()=>{
  if(!M.MmdAmmoPhysics||!M.MmdAmmoJSPlugin)throw Error('babylon-mmd thiếu module Ammo');
  await new Promise((ok,no)=>document.head.append(Object.assign(document.createElement('script'),{src:AMMO+'ammo.wasm.js',onload:ok,onerror:no})));
  const lib=await window.Ammo({locateFile:f=>AMMO+f});
  scene.enablePhysics(new V(0,-98,0),new M.MmdAmmoJSPlugin(true,lib));
  return true;
})().catch(e=>{console.warn(e);return false});
async function mmdModel(m){
  const x=await makeMmd(m);
  x.ikRest=x.runtimeBones.filter(b=>/ＩＫ|IK/i.test(b.name)).map(b=>[b,b.linkedBone.position.clone()]);
  return x;
}
// v5: vị trí xương IK, lưu dạng độ lệch so với gốc
function getIK(m){return Object.fromEntries((m.ikRest||[]).map(([b,r])=>[b.name,b.linkedBone.position.subtract(r).asArray()]))}
function setIK(m,v){for(const [b,r] of m.ikRest||[])b.linkedBone.position=r.add(BABYLON.Vector3.FromArray(v?.[b.name]||[0,0,0]))}
async function makeMmd(m){
  if(await physicsReady){try{return runtime.createMmdModel(m,{buildPhysics:true})}catch(e){console.warn(e)}}
  setTimeout(()=>say('Đã mở mô hình nhưng vật lý không chạy được trên trình duyệt này.'),500);
  return runtime.createMmdModel(m,{buildPhysics:false});
}
$('dir').onchange=$('files').onchange;

// ===== Bảng Đồ họa =====
const G=$('t-gfx'), hemi=scene.getLightByName('h'), sunL=scene.getLightByName('d');
const head=(box,t)=>box.appendChild(Object.assign(document.createElement('h3'),{textContent:t}));
const ctl=(box,text,props,fn)=>{const r=row(box,text,props);if(props.value!==undefined)r.value=props.value;r.oninput=()=>fn(props.type==='checkbox'?r.checked:props.type==='color'?r.value:+r.value,r);return r};
const range=(min,max,step,value)=>({type:'range',min,max,step,value});
const col=h=>BABYLON.Color3.FromHexString(h);
let pipe=null, shadow=null, catcher=null, edge={on:true,w:1,c:null,used:false};
function fx(){
  if(!pipe){pipe=new BABYLON.DefaultRenderingPipeline('fx',false,scene,[camera]);pipe.samples=4;pipe.fxaaEnabled=true;pipe.imageProcessing.toneMappingEnabled=false}
  return pipe;
}
const mats=o=>[...new Set(geo(o).flatMap(m=>m.material?.subMaterials||[m.material]).filter(Boolean))];
const baseQuality=applyQuality;
applyQuality=()=>{
  baseQuality();
  for(const o of objs){
    for(const m of mats(o))if(m.outlineWidth!==undefined){
      m.sfW??=m.outlineWidth;m.sfC??=m.outlineColor.clone();
      m.outlineWidth=m.sfW*edge.w;m.outlineColor=edge.c?col(edge.c):m.sfC;
      if(!edge.on)m.renderOutline=false;
    }
    if(edge.used&&!o.model)for(const m of geo(o)){m.renderOutline=edge.on&&$('quality').value!=='low';m.outlineWidth=.02*edge.w/(o.node.scaling.x||1);m.outlineColor=col(edge.c||'#000000')}
  }
};
const outline=(k,v)=>{edge[k]=v;edge.used=true;applyQuality()};
head(G,'Viền nét');
ctl(G,'Bật viền',{type:'checkbox'},v=>outline('on',v)).checked=true;
ctl(G,'Độ dày',range(0,4,.1,1),v=>outline('w',v));
ctl(G,'Màu viền',{type:'color',value:'#000000'},v=>outline('c',v));
head(G,'Phát sáng và tông màu');
ctl(G,'Phát sáng',{type:'checkbox'},v=>fx().bloomEnabled=v);
ctl(G,'Cường độ',range(0,2,.05,.4),v=>fx().bloomWeight=v);
ctl(G,'Ngưỡng',range(0,1,.02,.8),v=>fx().bloomThreshold=v);
ctl(G,'Tông màu điện ảnh (ACES)',{type:'checkbox'},v=>{const p=fx().imageProcessing;p.toneMappingType=1;p.toneMappingEnabled=v});
head(G,'Ánh sáng và bóng đổ');
ctl(G,'Ánh sáng nền',range(0,1.5,.05,.4),v=>hemi.intensity=v);
ctl(G,'Ánh sáng môi trường (FBX/GLB)',range(0,2,.05,0),v=>{
  scene.environmentTexture??=BABYLON.CubeTexture.CreateFromPrefilteredData('https://assets.babylonjs.com/environments/environmentSpecular.env',scene);
  scene.environmentIntensity=v;
});
function castAll(){
  if(!shadow)return;
  for(const o of objs)for(const m of geo(o)){shadow.addShadowCaster(m,false);m.receiveShadows=true}
}
const sh={on:false,bias:.005,soft:.03};
function shadows(){
  if(sh.on&&!shadow){
    sunL.position=sunL.direction.scale(-60);
    shadow=new BABYLON.ShadowGenerator(2048,sunL);shadow.useContactHardeningShadow=true;
    catcher=BABYLON.MeshBuilder.CreateGround('catcher',{width:120,height:120},scene);
    catcher.material=new BABYLON.BackgroundMaterial('catch',scene);catcher.material.shadowOnly=true;catcher.material.primaryColor=col('#000000');catcher.material.alpha=.4;catcher.receiveShadows=true;catcher.isPickable=false;
  }
  if(!shadow)return;
  sunL.shadowEnabled=sh.on;catcher.setEnabled(sh.on);shadow.bias=sh.bias;shadow.contactHardeningLightSizeUVRatio=sh.soft;castAll();
}
ctl(G,'Bóng đổ',{type:'checkbox'},v=>{sh.on=v;shadows()});
ctl(G,'Độ lệch bóng',range(0,.05,.001,.005),v=>{sh.bias=v;shadows()});
ctl(G,'Độ mềm bóng',range(.001,.2,.001,.03),v=>{sh.soft=v;shadows()});

// ===== Bật / tắt vật lý =====
head(G,'Vật lý');
let physOn=true;
function setPhysics(on){
  physOn=on;let frozen=false;
  for(const o of objs){
    if(!o.model)continue;
    if(o.model.rigidBodyStates){o.model.rigidBodyStates.fill(on?1:0);if(on)runtime.initializeMmdModelPhysics?.(o.model)}
    else frozen=true;
  }
  scene.physicsEnabled=on||!frozen;
}
ctl(G,'Vật lý tóc, váy',{type:'checkbox'},v=>{setPhysics(v);say(v?'Đã bật vật lý.':'Đã tắt vật lý.')}).checked=true;

// ===== Chỉnh vật liệu =====
head(G,'Vật liệu');
const pick=G.appendChild(document.createElement('select')), ed=G.appendChild(document.createElement('div'));
pick.setAttribute('aria-label','Vùng vật liệu');
function editor(){
  ed.textContent='';const m=cur&&mats(cur)[+pick.value];if(!m)return;
  const pbr=m.metallic!==undefined;
  if(pbr){
    ctl(ed,'Độ nhám',range(0,1,.02,m.roughness??.8),v=>m.roughness=v);
    ctl(ed,'Kim loại',range(0,1,.02,m.metallic??0),v=>m.metallic=v);
  }else ctl(ed,'Độ bóng (Shininess)',range(1,256,1,m.specularPower),v=>m.specularPower=v);
  ctl(ed,'Độ trong suốt (Opacity)',range(0,1,.02,m.alpha),v=>{m.alpha=v;if(v<1)m.transparencyMode=2});
  ctl(ed,'Phát sáng',{type:'color',value:m.emissiveColor.toHexString()},v=>m.emissiveColor=col(v));
  const upload=(text,fn)=>{const r=row(ed,text,{type:'file',accept:'image/*,.tga,.dds,.spa,.sph'});r.onchange=()=>{
    const f=r.files[0];if(!f)return;const ext=f.name.split('.').pop().toLowerCase();
    const url=URL.createObjectURL(f);
    fn(new BABYLON.Texture(url,scene,{invertY:!cur.model&&!!cur.src.data,forcedExtension:ext==='tga'||ext==='dds'?'.'+ext:undefined,onError:()=>say('Không đọc được ảnh này.')}));
  }};
  upload('Texture mới',t=>m[pbr?'albedoTexture':'diffuseTexture']=t);
  upload('MatCap mới',t=>{t.coordinatesMode=BABYLON.Texture.SPHERICAL_MODE;m.reflectionTexture=t});
}
pick.onchange=editor;

// ===== Trang phục =====
const O=$('t-obj').appendChild(document.createElement('div'));
const boneKey=n=>n.toLowerCase().replace(/^.*:|[\s_.]/g,'');
const KINDS=['matricesIndices','matricesIndicesExtra'];
function wear(o,main){
  const target=geo(main).find(m=>m.skeleton);if(!target)return say('Nhân vật chính không có xương.');
  const sk=target.skeleton, map=new Map(sk.bones.map(b=>[boneKey(b.name),b.getIndex()]));
  let hit=0;o.worn=[];
  for(const m of geo(o)){
    if(!m.skeleton)continue;
    const table=[];
    for(const b of m.skeleton.bones){let p=b;while(p&&!map.has(boneKey(p.name)))p=p.getParent();if(map.has(boneKey(b.name)))hit++;table[b.getIndex()]=p?map.get(boneKey(p.name)):sk.bones.length}
    m.makeGeometryUnique();
    const old={m,skeleton:m.skeleton,parent:m.parent,p:m.position.clone(),s:m.scaling.clone(),data:{}};
    for(const k of KINDS){const d=m.getVerticesData(k);if(!d)continue;old.data[k]=Float32Array.from(d);m.setVerticesData(k,Float32Array.from(d,i=>table[i]??sk.bones.length),false)}
    m.skeleton=sk;m.parent=target.parent;m.position.copyFrom(target.position);o.worn.push(old);
    old.at=m.position.clone();
  }
  if(!hit){unwear(o);return say('Không có xương nào trùng tên với nhân vật chính.')}
  say('Đã mặc, khớp '+hit+' xương theo tên.');outfit();
}
function unwear(o){
  for(const w of o.worn||[]){for(const k in w.data)w.m.setVerticesData(k,w.data[k],false);w.m.skeleton=w.skeleton;w.m.parent=w.parent;w.m.position.copyFrom(w.p);w.m.scaling.copyFrom(w.s)}
  o.worn=null;outfit();
}
function outfit(){
  O.textContent='';if(!cur)return;
  head(O,'Trang phục');
  const main=objs.find(o=>geo(o).some(m=>m.skeleton));
  if(cur.worn?.length){
    const fit=cur.fit??={s:1,x:0,y:0,z:0};
    const set=()=>{for(const w of cur.worn){w.m.scaling.copyFrom(w.s).scaleInPlace(fit.s);w.m.position.copyFrom(w.at).addInPlaceFromFloats(fit.x,fit.y,fit.z)}};
    ctl(O,'Tỉ lệ',range(.5,1.5,.005,fit.s),v=>{fit.s=v;set()});
    for(const a of 'xyz')ctl(O,'Lệch '+a.toUpperCase(),range(-3,3,.02,fit[a]),v=>{fit[a]=v;set()});
    const c=cur;O.appendChild(Object.assign(document.createElement('button'),{textContent:'Tháo trang phục',onclick:()=>{c.fit=null;unwear(c)}}));
  }else if(main&&main!==cur&&geo(cur).some(m=>m.skeleton)){
    const c=cur;O.appendChild(Object.assign(document.createElement('button'),{textContent:'Mặc lên '+main.name,onclick:()=>wear(c,main)}));
  }
  const toggle=(text,on,set)=>{const o=cur;ctl(O,text,{type:'checkbox'},v=>{set(v);record(!v,v,set,[o])}).checked=on};
  for(const m of geo(cur))toggle('Lưới: '+m.name,m.isEnabled(false),v=>m.setEnabled(v));
  for(const m of mats(cur))toggle('Vật liệu: '+m.name,m.alpha>0,v=>{if(v)m.alpha=m.sfA??1;else{m.sfA=m.alpha;m.alpha=0;m.transparencyMode=2;m.renderOutline=false}if(v)applyQuality()});
}
const baseRefresh=refresh;
refresh=()=>{
  baseRefresh();
  if(!physOn)setPhysics(false);
  pick.replaceChildren(...(cur?mats(cur):[]).map((m,i)=>new Option(m.name,i)));
  editor();outfit();castAll();
};
refresh();
