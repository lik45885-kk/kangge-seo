(()=>{
'use strict';
for(const root of document.querySelectorAll('[data-switch]')){
  const selector=root.querySelector('.kn-selector'),items=[...selector.querySelectorAll('a')],panels=items.map(a=>document.getElementById(a.hash.slice(1)));
  if(!items.length||panels.some(p=>!p)) continue;
  selector.setAttribute('role','tablist');
  const pick=(index,focus=false)=>{
    items.forEach((el,i)=>{
      const on=i===index;
      el.id='tab-'+panels[i].id;
      el.setAttribute('role','tab');el.setAttribute('aria-selected',String(on));el.setAttribute('aria-controls',panels[i].id);
      el.tabIndex=on?0:-1;panels[i].hidden=!on;
      panels[i].setAttribute('role','tabpanel');panels[i].setAttribute('aria-labelledby',el.id);panels[i].tabIndex=0;
    });
    if(focus)items[index].focus({preventScroll:true});
  };
  const showHash=()=>pick(Math.max(0,items.findIndex(a=>a.hash===location.hash)));
  items.forEach((el,i)=>{
    const select=n=>{pick(n,true);history.replaceState(null,'',items[n].hash)};
    el.addEventListener('click',ev=>{if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey)return;ev.preventDefault();select(i)});
    el.addEventListener('keydown',ev=>{
      const n=({ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-1,ArrowDown:i+1,Home:0,End:items.length-1,' ':i})[ev.key];
      if(n!==undefined){ev.preventDefault();select((n+items.length)%items.length)}
    });
  });
  showHash();window.addEventListener('hashchange',showHash);
}
const type=document.getElementById('kn-type');if(!type)return;
const box=document.getElementById('kn-copy'),status=document.getElementById('kn-status'),mail=document.getElementById('kn-mail'),copy=document.getElementById('kn-btn');
const templates={"sem-management": "你好，我想了解个人 SEM 代运营。我们推广【产品】，面向【客户】，目前投放【渠道】，希望有人持续负责【工作范围】。", "baidu-ads": "你好，想咨询百度推广代运营。业务是【产品】，账户目前【新建或已投放】，主要问题是【流量、成本或有效咨询】。", "bing-ads": "你好，我们在【渠道】推广【业务】，希望尝试 Bing 广告，目标市场是【地区和语言】，想验证【新增企业或获客成本】。", "jimuyu": "你好，想做基木鱼落地页。我们的产品是【产品】，主要搜索词是【关键词】，需要【电脑或移动端】，希望访客【目标动作】。",'account-audit':box.value,'keyword-cleanup':'你好，我们推广【产品】，希望吸引【客户类型】。目前经常匹配到【搜索词举例】，想梳理加词和否词范围。','landing-page':'你好，我们的广告页面是【页面链接】，主要投放【关键词】。希望客户【询价或预约演示】，目前卡在【具体问题】，想聊聊页面调整。','sem-coaching':'你好，我们的团队负责【业务或渠道】，希望一起解决【具体问题】。参与人数约【人数】，想了解适合的陪跑或培训方式。'};
const q=new URLSearchParams(location.search).get('topic');if(Object.hasOwn(templates,q))type.value=q;
function update(){status.textContent='';templates[type.value]=box.value;mail.href='mailto:775381540@qq.com?subject='+encodeURIComponent('SEM 咨询：'+type.selectedOptions[0].textContent)+'&body='+encodeURIComponent(box.value);copy.disabled=!box.value.trim()}
function change(){box.value=templates[type.value];update()}
type.addEventListener('change',change);box.addEventListener('input',update);change();
copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(box.value);status.textContent='已复制，可粘贴到微信或邮件。'}catch{box.focus();box.select();status.textContent='已选中说明，请手动复制。'}});
})();
(()=>{
const head=document.querySelector('.site-head');if(!head)return;
const meter=document.createElement('div');meter.className='kn-meter';meter.setAttribute('aria-hidden','true');head.append(meter);
const top=document.createElement('a');top.className='kn-top';top.href='#main';top.setAttribute('aria-label','回到顶部');top.textContent='↑';top.hidden=true;document.body.append(top);
const toc=[...document.querySelectorAll('.article-aside nav a[href^="#"]')].map(a=>[a,document.getElementById(a.hash.slice(1))]).filter(x=>x[1]);
let frame=0,last;
function paint(){frame=0;const amount=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);meter.style.setProperty('--read',Math.max(0,Math.min(1,amount)));top.hidden=scrollY<innerHeight*.85;
if(toc.length){let active;for(const [a,h] of toc)if(h.getBoundingClientRect().top<=innerHeight*.32)active=a;if(active!==last){last?.removeAttribute('aria-current');active?.setAttribute('aria-current','location');last=active}}}
function request(){if(!frame)frame=requestAnimationFrame(paint)}
addEventListener('scroll',request,{passive:true});addEventListener('resize',request);addEventListener('load',request);paint();
for(const item of document.querySelectorAll('.faq-item')){
const heading=item.querySelector('h3');if(!heading)continue;
const block=document.createElement('details'),label=document.createElement('summary');block.className='kn-faq';label.textContent=heading.textContent;if(heading.id)block.id=heading.id;heading.remove();block.append(label,...item.childNodes);item.replaceWith(block);block.open=!!block.id&&location.hash==='#'+block.id;block.addEventListener('toggle',request);
}
for(const tbl of document.querySelectorAll('.article-copy table')){if(!tbl.closest('.table-wrap')){const wrap=document.createElement('div');wrap.className='table-wrap';tbl.replaceWith(wrap);wrap.append(tbl)}}
const photos=[...document.querySelectorAll('.gallery-photo a')];if(!photos.length||!window.HTMLDialogElement)return;
const dlg=document.createElement('dialog');dlg.className='kn-dialog';dlg.setAttribute('aria-label','查看摄影作品');dlg.innerHTML='<img alt=""><button class="kn-close" aria-label="关闭">×</button><div><button aria-label="上一张">←</button><span aria-live="polite"></span><button aria-label="下一张">→</button></div>';document.body.append(dlg);
const [close,prev,next]=dlg.querySelectorAll('button'),img=dlg.querySelector('img');let index=0;
function show(n){index=(n+photos.length)%photos.length;const a=photos[index];img.src=a.href;img.alt=a.querySelector('img').alt;dlg.querySelector('span').textContent=(index+1)+' / '+photos.length}
photos.forEach((a,i)=>a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();show(i);dlg.showModal()}));
close.onclick=()=>dlg.close();prev.onclick=()=>show(index-1);next.onclick=()=>show(index+1);dlg.onkeydown=e=>{if(e.key==='ArrowLeft')prev.click();if(e.key==='ArrowRight')next.click()};
let x;dlg.ontouchstart=e=>{x=e.touches.length===1?e.touches[0].clientX:null};dlg.ontouchend=e=>{if(x==null)return;const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>65)show(index+(dx<0?1:-1));x=null};
})();
(()=>{
function reveal(){
 const id=location.hash.slice(1);
 if(!id)return;
 const el=document.getElementById(id);
 if(!el)return;
 const box=el.closest('details.drill,details.kn-faq');
 if(box){box.open=true;requestAnimationFrame(()=>box.scrollIntoView({block:'start'}))}
}
reveal();addEventListener('hashchange',reveal);
for(const btn of document.querySelectorAll('.copy-sheet')){
 const table=btn.closest('figure').querySelector('table');
 btn.hidden=false;
 let timer;
 btn.addEventListener('click',async()=>{
  const t=[...table.rows].map(row=>[...row.cells].map(cell=>cell.textContent.trim()).join('\t')).join('\n');
  try{await navigator.clipboard.writeText(t);btn.textContent='已复制，可粘贴到表格'}
  catch{const r=document.createRange();r.selectNodeContents(table);const a=getSelection();a.removeAllRanges();a.addRange(r);btn.textContent='已选中，请手动复制'}
  clearTimeout(timer);timer=setTimeout(()=>btn.textContent='复制表格',3000);
 });
}
})();
