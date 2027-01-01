
// ===== Bảng "Có gì mới" =====
{
const VER='v12', WHATS_NEW=[
 'VỆT & BÓNG MỜ: bảng Tạo dáng xương, nút "Vệt chuyển động", rồi bấm Phát. Có .vmd: dừng và chạm vào vệt để nhảy khung. Chưa chạy thử.',
 'BỚT TỐN MÁY: không còn ghi lại bảng thuộc tính mỗi khung hình. Chưa đo trên máy thật.',
 'GRAPH EDITOR (bảng Tạo dáng xương, nút "Mở Graph Editor", đổi sang F-curve): chụm 2 ngón phóng ngang/dọc riêng và kéo đồ thị.',
 'Nút mới: Nhân đôi, Chọn thêm, Hướng kéo, Bắt khung, Vừa điểm chọn, ô nhập Khung/Góc. Giữ một điểm trong nhóm đã chọn để kéo cả nhóm.',
 'Điện thoại: bấm "☰ Công cụ" để hiện đủ công cụ. Sửa thanh trên bị tràn và hàng khóa đè lên bảng.',
 'Chưa thử với mô hình thật.'];
const add=(tag,box,text,css)=>{const e=box.appendChild(document.createElement(tag));e.textContent=text||'';e.style.cssText=css||'';return e};
const open=add('button',document.body,'✨ Mới','color:#ffd54a;font-weight:bold');
open.className='mb';[...document.querySelectorAll('.mb')].filter(b=>b!==open).pop().after(open);
const box=add('div',document.body,'','position:fixed;top:calc(48px + env(safe-area-inset-top,0px));left:8px;right:8px;max-width:420px;max-height:60vh;overflow:auto;z-index:100;padding:14px;border-radius:12px;background:#222;color:#fff;border:3px solid #ffd54a');
add('b',box,'Mới trong '+VER);
const ul=add('ul',box,'','padding-left:18px;line-height:1.5');for(const t of WHATS_NEW)add('li',ul,t);
add('button',box,'Đã hiểu','min-height:40px;width:100%').onclick=()=>box.hidden=true;
open.onclick=()=>box.hidden=!box.hidden;
try{box.hidden=localStorage.getItem('mmd-seen')===VER;localStorage.setItem('mmd-seen',VER)}catch{}
}
