// ===== Mưa =====
{
const V3=BABYLON.Vector3, C4=BABYLON.Color4;
let rain=null, amount=1500;
function start(){
  const t=document.createElement('canvas');t.width=8;t.height=64;
  const g=t.getContext('2d'), gr=g.createLinearGradient(0,0,0,64);
  gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(255,255,255,1)');
  g.fillStyle=gr;g.fillRect(3,0,2,64);
  const p=new BABYLON.ParticleSystem('rain',6000,scene);
  p.particleTexture=new BABYLON.DynamicTexture('drop',t,scene,false);
  p.particleTexture.update();p.particleTexture.hasAlpha=true;
  p.emitter=new V3(0,40,0);p.minEmitBox=new V3(-30,0,-30);p.maxEmitBox=new V3(30,5,30);
  p.direction1=p.direction2=new V3(0,-1,0);p.minEmitPower=p.maxEmitPower=45;
  p.minLifeTime=p.maxLifeTime=.95;p.emitRate=amount;
  p.billboardMode=BABYLON.ParticleSystem.BILLBOARDMODE_STRETCHED;
  p.minSize=p.maxSize=1;p.minScaleX=p.maxScaleX=.12;p.minScaleY=p.maxScaleY=1.6;
  p.color1=p.color2=new C4(.8,.9,1,.6);p.colorDead=new C4(.8,.9,1,.3);
  p.blendMode=BABYLON.ParticleSystem.BLENDMODE_STANDARD;
  p.start();return p;
}
const box=document.createElement('div');box.innerHTML='<b>Mưa</b>';
const b=box.appendChild(document.createElement('button'));
b.textContent='Mưa: tắt';b.style.cssText='width:100%;min-height:44px;margin-top:8px';
b.onclick=()=>{
  if(rain){rain.dispose();rain=null}else rain=start();
  b.textContent='Mưa: '+(rain?'bật':'tắt');
};
const l=box.appendChild(document.createElement('label'));l.textContent='Độ nặng hạt';
const r=l.appendChild(document.createElement('input'));
Object.assign(r,{type:'range',min:200,max:4000,step:100,value:amount});
r.oninput=()=>{amount=+r.value;if(rain)rain.emitRate=amount};
$('t-world').append(box); // thẻ có tiêu đề <b> nên không bị mục khác giấu
}
