// ===== v12: Vệt quỹ đạo + bóng mờ =====
{
const B3=BABYLON.Vector3, TIPS=[['頭','#ffd54a'],['左手首','#ff5a8a'],['右手首','#4ad2ff'],['左足首','#8cff6a'],['右足首','#c48cff']];
let on=false, ghost=true, data=new Map(), owner, anim, n=0, meshes=[], last=0, dirty=false, down=null;
const vmd=()=>!!(cur?.anim&&motion);
const clear=()=>{meshes.forEach(m=>m.dispose());meshes=[]};
const reset=()=>{data.clear();n=0;clear()};
function snapshot(){
  const W=cur.mesh.getWorldMatrix(), at=b=>{const m=b.worldMatrix;return B3.TransformCoordinates(new B3(m[12],m[13],m[14]),W)};
  const bones=cur.model.runtimeBones, tips=TIPS.map(([name])=>{const b=bones.find(x=>x.name===name);return b?at(b):null});
  // Khung xương gọn: chỉ các xương chính, nối với cha
  const main=/^(頭|首|上半身2?|下半身|[左右](肩|腕|ひじ|手首|足|ひざ|足首))$/, lines=[];
  for(const b of bones){if(!main.test(b.name))continue;let p=b.parentBone;while(p&&!main.test(p.name))p=p.parentBone;if(p)lines.push([at(p),at(b)])}
  return{tips,lines};
}
function line(lines,hex,alpha){
  if(!lines.length)return;
  const m=BABYLON.MeshBuilder.CreateLineSystem('trail',{lines},scene);
  m.color=BABYLON.Color3.FromHexString(hex);m.alpha=alpha;m.isPickable=false;m.renderingGroupId=1;meshes.push(m);
}
const keys=()=>[...data.keys()].sort((a,b)=>a-b);
const now=()=>vmd()?Math.round(runtime.currentFrameTime):n;
function draw(){
  clear();const all=keys(), t=now(), near=all.filter(k=>Math.abs(k-t)<=90);
  TIPS.forEach(([,hex],i)=>{
    const segs=[];let run=[], prev=null;
    for(const k of near){const p=data.get(k).tips[i];
      if(!p||(prev!==null&&k-prev>6)){if(run.length>1)segs.push(run);run=[]}
      if(p)run.push(p);prev=k}
    if(run.length>1)segs.push(run);line(segs,hex,.9);
  });
  if(ghost)for(const [off,hex,a] of [[-16,'#ff7043',.35],[-8,'#ff7043',.65],[8,'#40c4ff',.65],[16,'#40c4ff',.35]]){
    let best=null;for(const k of all)if(Math.abs(k-t-off)<=3&&(best===null||Math.abs(k-t-off)<Math.abs(best-t-off)))best=k;
    if(best!==null)line(data.get(best).lines,hex,a);
  }
}
scene.onAfterRenderObservable.add(()=>{
  if(!on||!cur?.model)return;
  if(owner!==cur||anim!==cur.anim){owner=cur;anim=cur.anim;reset()}
  const time=performance.now(), old=data.get(n);
  if(vmd()){const k=now();if(!data.has(k)){data.set(k,snapshot());dirty=true}}
  else if(time-last>33){const s=snapshot();if(!old||s.tips.some((p,i)=>p&&B3.Distance(p,old.tips[i])>.05)){data.set(++n,s);data.delete(n-90);dirty=true}}
  if(time-last>200||(!vmd()&&dirty&&time-last>100)){last=time;draw();dirty=false}
});
const box=document.createElement('div');$('t-bone').prepend(box);
const btn=(text,fn)=>{const b=box.appendChild(document.createElement('button'));b.textContent=text;b.style.cssText='width:100%;min-height:44px;margin-bottom:6px';b.onclick=()=>fn(b);return b};
btn('Vệt chuyển động: tắt',b=>{
  if(!on&&!cur?.model)return say('Hãy mở mô hình PMX trước.');
  on=!on;reset();b.textContent='Vệt chuyển động: '+(on?'bật':'tắt');
  say(on?'Bấm Phát để vẽ vệt. Có file .vmd thì dừng rồi chạm vào vệt để nhảy tới khung đó.':'');
});
btn('Bóng mờ: bật',b=>{ghost=!ghost;b.textContent='Bóng mờ: '+(ghost?'bật':'tắt')});
btn('Xoá vệt',reset);
$('c').addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
$('c').addEventListener('pointerup',async e=>{
  if(!on||!down||playing||!vmd()||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8)return;
  const r=$('c').getBoundingClientRect(), vp=camera.viewport.toGlobal(r.width,r.height);
  let best=null,dist=18;
  for(const [k,s] of data)for(const p of s.tips){if(!p)continue;
    const q=B3.Project(p,BABYLON.Matrix.Identity(),scene.getTransformMatrix(),vp), d=Math.hypot(q.x-(e.clientX-r.left),q.y-(e.clientY-r.top));
    if(d<dist){dist=d;best=k}}
  if(best===null)return;
  await runtime.seekAnimation(best,true);say('Đã nhảy tới khung '+best+'.');
});
}
