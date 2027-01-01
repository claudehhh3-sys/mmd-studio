
{
const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
const mk=(t,p,x='',id='')=>{const e=document.createElement(t);e.textContent=x;if(id)e.id=id;if(t==='button')e.type='button';p.append(e);return e};
// Chế độ: nút bấm thay cho danh sách xổ
const M={object:['Sắp đặt','Chạm để chọn vật, rồi dùng Dời, Xoay, Cỡ ở cạnh trái.'],pose:['Tạo dáng','Chạm vào khớp trên nhân vật rồi xoay để tạo dáng.'],soft:['Chạm, lắc','Chạm hoặc kéo lên vùng mềm để xem nó rung.'],paint:['Tô mềm','Tô lên phần bạn muốn làm mềm. Chỉnh cỡ cọ ở thẻ Silicon.']};
const mode=$('mode'), bar=mk('div',$('vhead'),'','modes');$('vhead').prepend(bar);
for(const k in M)mk('button',bar,M[k][0]).onclick=()=>{mode.value=k;mode.dispatchEvent(new Event('change',{bubbles:true}))};
const hint=mk('div',$('vhead'),'','hint');
// Nhãn ngắn cho công cụ
['Chọn','Dời','Xoay','Cỡ','Xương','Lắc','Tô mềm'].forEach((t,i)=>{const s=qa('#tools button span')[i];if(s)s.textContent=t});
// Mô tả từng thẻ
const T={obj:'Vị trí, kích thước và thao tác với vật đang chọn.',bone:'Chọn xương, chỉnh dáng, dùng điệu mẫu.',face:'Kéo thanh để đổi nét mặt.',soft:'Độ mềm, độ nảy và các điểm rung.',world:'Đèn, màu nền, lưới sàn, tự xoay.',gfx:'Chất lượng hình, hiệu ứng. Máy chậm hãy chọn Nhẹ.'};
for(const k in T){const h=q('#t-'+k+'>h3');if(h){const p=document.createElement('p');p.className='tabhelp';p.textContent=T[k];h.after(p)}}
// Giải thích theo tên nút
const D=[['mở mô hình','Nạp nhân vật hoặc vật thể từ máy.'],['mở thư mục','Chọn cả thư mục để không thiếu ảnh texture.'],['mở dáng','Nạp dáng đã lưu (.json).'],['lưu dáng','Lưu dáng hiện tại để dùng lại.'],['lưu dự án','Lưu toàn bộ cảnh để làm tiếp sau.'],['mở dự án','Mở lại cảnh đã lưu.'],['glb','Xuất mô hình để dùng ở phần mềm khác.'],['render','Chụp khung nhìn thành ảnh.'],['hoàn tác','Quay lại bước trước (Ctrl+Z).'],['làm lại','Làm lại bước vừa hoàn tác.'],['dáng gốc','Đưa nhân vật về dáng ban đầu.'],['khung hình','Đưa vật vào giữa màn hình.'],['trực giao','Nhìn không phối cảnh, dễ căn thẳng.'],['ảnh nền','Đặt ảnh phía sau để vẽ theo.'],['quả cầu','Thêm quả cầu để thử độ mềm.'],['lưu khóa','Ghi dáng hiện tại vào khung thời gian.'],['chép khóa','Sao chép dáng đã lưu ở khung này.'],['dán khóa','Dán dáng vào khung hiện tại.'],['graph','Chỉnh đường cong chuyển động.'],['bake','Ghi độ rung thành chuyển động cố định.'],['phát','Chạy hoặc dừng chuyển động.'],['vật lý','Cho tóc, váy tự đung đưa.'],['chọn','Chạm để chọn vật (Q).'],['dời','Kéo để đổi vị trí (G).'],['xoay','Kéo để xoay (R).'],['cỡ','Kéo để phóng to, thu nhỏ (S).'],['lắc','Chạm vào vùng mềm để rung (T).'],['tô','Vẽ vùng mềm lên mô hình (B).'],['phóng to','Đưa góc nhìn lại gần.'],['thu nhỏ','Đưa góc nhìn ra xa.'],['góc nhìn','Kéo để di chuyển khung nhìn (H).'],['ngón','Hiện hoặc ẩn khớp ngón tay.'],['về đầu','Quay lại khung đầu tiên.']];
const clean=s=>(s||'').replace(/\s+/g,' ').trim();
const name=e=>{if(e.matches('input:not([type=file]),select')){const l=e.closest('label');return clean(l?[...l.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(''):e.getAttribute('aria-label'))}return clean(e.textContent||e.title||e.getAttribute('aria-label'))};
const desc=n=>(D.find(d=>n.toLowerCase().includes(d[0]))||[])[1]||'';
const where=e=>{const s=e.closest('section'),d=e.closest('.drop');return s?'Thẻ '+name(q(`[data-tab="${s.id.slice(2)}"]`)):d?'Menu '+name(q(`[data-menu="${d.id}"]`)):e.closest('#tools,#nav')?'Trên khung nhìn':e.closest('#time')?'Thanh thời gian':''};
// Hiện đúng chỗ của tính năng
function reveal(e){
  const s=e.closest('section'),d=e.closest('.drop');
  if(s){showTab(s.id.slice(2));document.body.classList.add('open');
    for(const h of s.querySelectorAll('.fh[aria-expanded=false]'))if(h.parentElement.contains(e)&&(h.compareDocumentPosition(e)&4)&&e.closest('.cf'))h.click()}
  if(d&&d.hidden)q(`[data-menu="${d.id}"]`).click();
  const t=e.matches('[type=file]')?e.closest('label'):e;
  setTimeout(()=>{t.scrollIntoView({block:'nearest'});t.classList.add('flash');setTimeout(()=>t.classList.remove('flash'),2500)},60);
}
// Tìm tính năng
const find=mk('div',document.body,'','find');find.hidden=true;const box=mk('div',find);
const inp=mk('input',box);inp.placeholder='Gõ việc cần làm: lưu, đèn, rung…';const list=mk('div',box,'','list');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
function render(){list.textContent='';const k=norm(inp.value),seen=new Set();
  for(const e of qa('.drop button,.drop input,#panes button,#panes input,#panes select,#tools button,#nav button,#time button')){
    const n=name(e),w=where(e),ds=desc(n);if(!n||e.matches('[data-click]')||seen.has(w+n)||!norm(n+' '+ds+' '+w).includes(k))continue;seen.add(w+n);
    const b=mk('button',list,n);mk('small',b,[w,ds].filter(Boolean).join(': '));
    b.onclick=ev=>{ev.stopPropagation();find.hidden=true;reveal(e)}}
  if(!list.children.length)mk('p',list,'Không thấy. Thử từ ngắn hơn, ví dụ “lưu” hoặc “đèn”.')}
const openFind=()=>{find.hidden=false;inp.value='';render();inp.focus()};
inp.oninput=render;inp.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')find.hidden=true;if(e.key==='Enter')list.querySelector('button')?.click()};
find.onclick=e=>{if(e.target===find)find.hidden=true};
const gap=q('header .grow'), fb=mk('button',q('header'),'🔍 Tìm'), hb=mk('button',q('header'),'❓');
gap.after(fb,hb);fb.className=hb.className='mb';hb.title='Bật rồi chạm vào nút để xem tác dụng';fb.onclick=openFind;
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openFind()}});
// Chế độ hỏi và chú thích khi rê chuột
const tip=mk('div',document.body,'','tip');tip.hidden=true;let ask=false,timer;
const show=t=>{tip.textContent=t;tip.hidden=false;clearTimeout(timer);timer=setTimeout(()=>tip.hidden=true,3500)};
hb.onclick=()=>{ask=!ask;hb.classList.toggle('on',ask);show(ask?'Chạm vào nút bất kỳ để xem tác dụng. Bấm ❓ lần nữa để tắt.':'Đã tắt giải thích.')};
const hit=e=>e.target.closest?.('button,label');
addEventListener('click',e=>{const b=hit(e);if(!ask||!b||b===hb||b.matches('[data-menu],[data-tab]'))return;e.preventDefault();e.stopImmediatePropagation();const n=name(b);show(n+': '+(desc(n)||'chưa có mô tả cho nút này.'))},true);
addEventListener('pointerover',e=>{const b=hit(e);if(b&&e.pointerType==='mouse'){const d=desc(name(b));if(d)show(d)}});
// Màn hình bắt đầu
const start=mk('div',$('stage'),'','start');
const a=mk('button',start,'Mở mô hình');a.className='main';a.onclick=()=>$('files').click();
mk('button',start,'Mở thư mục mô hình').onclick=()=>$('dir').click();
mk('button',start,'Thử với quả cầu').onclick=()=>$('ball').click();
function sync(){[...bar.children].forEach((b,i)=>b.classList.toggle('on',Object.keys(M)[i]===mode.value));
  const h=M[mode.value]?.[1]||'';if(hint.textContent!==h)hint.textContent=h;
  try{start.hidden=objs.length>0}catch{start.hidden=true}}
sync();setInterval(sync,300);
}
