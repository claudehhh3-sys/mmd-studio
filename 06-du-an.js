
// ===== Nối các phần lại: nút Phát chung, thêm rung nhanh, file dự án =====
{
const own=()=>false;
const oldPlay=$('play').onclick;
$('play').onclick=e=>{if(!own())return oldPlay(e);setPlaying(false);choose(null);TL.on=!TL.on};
const oldSeek=$('seek').oninput;
$('seek').oninput=e=>{if(!own())return oldSeek(e);TL.on=false;TL.go(Math.round(e.target.value/1000*TL.len()))};
$('stop').addEventListener('click',()=>{if(own()){TL.on=false;TL.go(0)}});
scene.onBeforeRenderObservable.add(()=>{
  if(!own())return;
  $('play').textContent=TL.on?'Tạm dừng':'Phát';
  if(TL.on){$('seek').value=TL.frame/TL.len()*1000;$('frameNo').textContent=Math.round(TL.frame)}
});

const S=$('t-obj'), add=(tag,text)=>S.appendChild(Object.assign(document.createElement(tag),{textContent:text}));
const need=()=>{if(cur?.model)return true;say('Hãy mở và chọn một mô hình PMX trước.');return false};
head(S,'Làm nhanh');
add('button','Thêm rung tự động').onclick=()=>{
  if(!need())return;cur.jig??=[];let n=0;
  for(const [name,f,z,a,m,r] of [['左胸',2.8,.35,1,.03,.08],['右胸',2.8,.35,1,.03,.08],['下半身',3.5,.45,.8,.02,.12]])
    if(cur.jig.length<4&&!cur.jig.some(j=>j.name===name)&&cur.model.runtimeBones.some(b=>b.name===name)){cur.jig.push({name,f,z,a,m,r,p:null,v:new V(),t:new V(),off:new V()});n++}
  cur.bake=null;softRefresh();say(n?'Đã thêm '+n+' điểm rung. Bấm Phát để xem.':'Không có xương phù hợp để thêm. Hãy thêm tay trong mục Silicon.');
};
add('button','Lưu dự án').onclick=()=>{
  if(!need())return;const w=getW(cur);
  const d={t:getT(cur),cam:getCam(),len:TL.len(),keys:cur.keys||[],dance:cur.dance||null,jig:(cur.jig||[]).map(({name,f,z,a,m,r})=>({name,f,z,a,m,r})),drv:cur.drv||[],rim:{v:RIM.v,c:RIM.c.toHexString()},has:w.has,w:w.w.map(x=>Array.from(x))};
  const a=add('a','');a.href=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json'}));a.download='du-an-mmd.json';a.click();a.remove();
};
const file=ctl(S,'Mở dự án',{type:'file',accept:'.json'},()=>{});
file.onchange=async()=>{const f=file.files[0];file.value='';if(!f||!need())return;
  try{
    const d=JSON.parse(await f.text());if(!Array.isArray(d.keys)||!Array.isArray(d.jig))throw Error('không phải file dự án');
    setPlaying(false);TL.on=false;const o=cur;
    if(d.keys.length){o.anim=null;o.model.setRuntimeAnimation(null)}
    Object.assign(o,{dance:d.dance||null,keys:d.keys,drv:d.drv,bake:null,sample:false,jig:d.jig.map(j=>({...j,p:null,v:new V(),t:new V(),off:new V()}))});
    const g=geo(o), same=d.w.length===g.length&&g.every((m,i)=>m.softW.length===d.w[i].length);
    if(same){setW(o,{has:d.has,w:d.w});o.wrev=(o.wrev||0)+1}
    if(d.t)setT(o,d.t);if(d.cam)setCam(d.cam);
    RIM.v=d.rim.v;RIM.c=col(d.rim.c);TL.setLen(d.len);softRefresh();TL.refresh();if(d.keys.length)TL.go(0);
    say('Đã mở dự án.'+(same?'':' Vùng tô không khớp mô hình này nên được bỏ qua.'));
  }catch(e){say('Không mở được: '+e.message)}
};
}
