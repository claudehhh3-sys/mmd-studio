
// ===== Chạm thẳng vào mô hình để chọn bộ phận =====
{
document.querySelector('[data-tab="bone"]').addEventListener('click',()=>{if(cur?.model&&!posing)$('boneTool').click()});
const skin=b=>{ // đưa xương phụ (xoắn, D, tóc...) về bộ phận chính
  while(b){const n=b.name.replace(/[DＤ]$/,'');if(MAIN.test(n)||FINGER.test(n))return model.runtimeBones.find(x=>x.name===n)||b;b=b.parentBone}
};
function boneAt(x,y){
  const vp=new BABYLON.Viewport(0,0,$('c').clientWidth,$('c').clientHeight),T=scene.getTransformMatrix(),I=BABYLON.Matrix.IdentityReadOnly;
  let best=null,z=Infinity;const p=new V(),w=new V();
  for(const m of scene.meshes){
    if(!m.skeleton||!m.isEnabled()||!m.isVisible)continue;
    const P=m.getPositionData(true),idx=m.getVerticesData('matricesIndices'),wt=m.getVerticesData('matricesWeights');
    if(!P||!idx||!wt)continue;
    const W=m.getWorldMatrix();
    for(let i=0;i<P.length/3;i++){
      V.TransformCoordinatesFromFloatsToRef(P[i*3],P[i*3+1],P[i*3+2],W,w);
      const s=V.Project(w,I,T,vp);
      if(Math.hypot(s.x-x,s.y-y)>16||s.z>=z)continue;
      let k=i*4;for(let j=k+1;j<i*4+4;j++)if(wt[j]>wt[k])k=j;
      const sb=m.skeleton.bones[idx[k]],r=model.runtimeBones.find(q=>q.linkedBone===sb),main=r&&skin(r);
      if(main){best=main;z=s.z}
    }
  }
  return best;
}
let down=null;
$('c').addEventListener('pointerdown',e=>{down=e.isPrimary?[e.clientX,e.clientY]:null});
$('c').addEventListener('pointerup',e=>{
  const d=down;down=null;
  if(!d||!posing||!model||start||Math.hypot(e.clientX-d[0],e.clientY-d[1])>8)return;
  const r=$('c').getBoundingClientRect(),b=boneAt(e.clientX-r.left,e.clientY-r.top);
  if(b)choose(b);
});
}
