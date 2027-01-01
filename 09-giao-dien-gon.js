
{
const panes=document.getElementById('panes'), open=new Set();
const isCard=e=>e.tagName==='DIV'&&e.firstElementChild?.tagName==='B';
const fmt=r=>String(+(+r.value).toFixed(2));
function apply(){
  for(const h of panes.querySelectorAll('h3,div>b:first-child')){
    const h3=h.tagName==='H3';
    if(h3&&h.parentElement.tagName==='SECTION'&&h===h.parentElement.firstElementChild)continue;
    const key=h.closest('section').id+h.textContent, on=open.has(key);
    h.classList.add('fh');h.tabIndex=0;h.setAttribute('role','button');h.setAttribute('aria-expanded',on);
    h.onclick=()=>{open.has(key)?open.delete(key):open.add(key);apply()};
    h.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();h.click()}};
    for(let e=h.nextElementSibling;e&&!(h3&&e.tagName==='H3');e=e.nextElementSibling)
      if(!(h3&&isCard(e)))e.classList.toggle('cf',!on);
  }
  for(const r of panes.querySelectorAll('label>input[type=range]')){
    if(r.parentElement.querySelector('output'))continue;
    const o=document.createElement('output');o.value=fmt(r);r.after(o);
  }
}
const sync=()=>{for(const o of panes.querySelectorAll('output')){const r=o.previousElementSibling;if(r&&o.value!==fmt(r))o.value=fmt(r)}};
panes.addEventListener('input',sync);setInterval(sync,400);
new MutationObserver(apply).observe(panes,{childList:true,subtree:true});
apply();
}
