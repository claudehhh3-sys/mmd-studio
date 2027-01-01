
// ===== Hiện tên tiếng Nhật kèm tiếng Việt (chỉ đổi chữ hiển thị, không đổi giá trị) =====
{
const D={'全ての親':'Gốc toàn thân','センター':'Trọng tâm','グルーブ':'Nhún','腰':'Eo lưng','下半身':'Thân dưới, hông','上半身':'Thân trên','上半身2':'Vùng ngực','首':'Cổ','頭':'Đầu','両目':'Hai mắt',
'まばたき':'Chớp mắt','笑い':'Mắt cười','ウィンク':'Nháy mắt','ウィンク右':'Nháy mắt phải','びっくり':'Ngạc nhiên','じと目':'Lườm','なごみ':'Mắt thư giãn','はぅ':'Mắt nhắm tịt',
'あ':'Miệng A','い':'Miệng I','う':'Miệng U','え':'Miệng Ê','お':'Miệng Ô','ん':'Miệng ngậm','にやり':'Cười nhếch','ワ':'Miệng cười mở','ぺろっ':'Lè lưỡi',
'真面目':'Nghiêm túc','困る':'Bối rối','にこり':'Mày vui','怒り':'Giận','上':'Mày nâng','下':'Mày hạ','照れ':'Đỏ mặt','涙':'Nước mắt'};
const B={'胸':'Ngực','肩':'Vai','腕':'Bắp tay','腕捩':'Xoay bắp tay','ひじ':'Khuỷu tay','手捩':'Xoay cẳng tay','手首':'Cổ tay','足':'Đùi','ひざ':'Đầu gối','足首':'Cổ chân','つま先':'Mũi chân','目':'Mắt',
'足ＩＫ':'Điều khiển chân (IK)','つま先ＩＫ':'Điều khiển mũi chân (IK)','親指':'Ngón cái','人指':'Ngón trỏ','中指':'Ngón giữa','薬指':'Ngón áp út','小指':'Ngón út'};
const vi=n=>{
  if(D[n])return D[n];
  const m=n.match(/^([左右])(.+?)([0-9０-９]*)(D?)$/);
  return m&&B[m[2]]?B[m[2]]+(m[1]==='左'?' trái':' phải')+(m[3]&&' '+m[3])+(m[4]&&' (phụ)'):null;
};
const tr=t=>{const m=t.match(/^(\d+\. |Xương: |Xóa )?(.+)$/),v=m&&vi(m[2].trim());return v?(m[1]||'')+v+' ('+m[2].trim()+')':null};
// Tên không có trong từ điển: nhờ Google Dịch, nhớ lại để lần sau khỏi hỏi
const CJK=/[\u3040-\u30ff\u3400-\u9fff]/, KEY='mmd-ten-vi';
let cache={};try{cache=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const done=new WeakMap(), asked=new Set(), queue=[], boxes=[];
let busyN=0, auto=true, fails=0;
const modelNames=()=>new Set(objs.flatMap(o=>o.model?[...o.model.runtimeBones,...o.model.morph.morphs].map(x=>x.name):[]));
async function pump(){
  if(busyN>=3||!queue.length||fails>=5)return;
  busyN++;const name=queue.shift();
  try{
    const q=name.replace(/[_.]+/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
    const sl=/[\u3040-\u30ff]/.test(name)?'ja':'auto';
    const r=await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&tl=vi&sl='+sl+'&q='+encodeURIComponent(q));
    if(!r.ok)throw Error(r.status);
    cache[name]=(await r.json())[0].map(x=>x[0]).join('');fails=0;
    try{localStorage.setItem(KEY,JSON.stringify(cache))}catch{}
    boxes.forEach(run);
  }catch(e){console.warn(e);asked.delete(name);if(++fails===5)say('Không dịch tự động được. Kiểm tra mạng rồi bật lại ô Tự dịch tên.')}
  busyN--;pump();
}
function run(root){
  const names=modelNames(), w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
  while(n=w.nextNode()){
    const t=n.nodeValue;if(done.get(n)===t)continue;
    let v=tr(t);
    if(!v){
      const [,pre='',name]=t.match(/^(\d+\. |Xương: |Xóa )?([\s\S]*)$/), k=name.trim();
      if(!k||!(CJK.test(k)||names.has(k)))continue;
      if(cache[k]){if(cache[k].toLowerCase()!==k.toLowerCase())v=pre+cache[k]+' ('+k+')'}
      else if(auto&&!asked.has(k)){asked.add(k);queue.push(k);pump()}
    }
    if(!v)continue;
    const o=n.parentElement;if(o.tagName==='OPTION')o.value=o.value;
    done.set(n,v);n.nodeValue=v;
  }
}
for(const id of ['props','msg','menu']){const box=$(id);if(!box)continue;boxes.push(box);run(box);
  new MutationObserver(()=>run(box)).observe(box,{childList:true,subtree:true,characterData:true})}
ctl($('t-obj'),'Tự dịch tên (cần mạng)',{type:'checkbox'},v=>{auto=v;fails=0;if(v){boxes.forEach(run);pump()}}).checked=true;
}
