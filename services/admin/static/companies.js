/* Progressive enhancement: the real select and stable company ID remain authoritative. */
(() => {
  const types = {flight:'هواپیمایی',train:'ریلی',bus:'اتوبوس‌رانی'};
  const normalize = s => String(s).normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim().toLocaleLowerCase('fa');
  const imageUrl = id => '/admin/files/' + encodeURIComponent(id);
  const roots = [...document.querySelectorAll('[data-company-picker]')];
  let dialog, current;
  const controllers = [];
  const element = (tag, text, className) => {const el=document.createElement(tag); if(text)el.textContent=text; if(className)el.className=className; return el;};
  function mark(company) {
    const box=element('span',null,'company-mark'), initial=element('span',company.title.slice(0,1));
    box.append(initial);
    if(company.image){const img=element('img');img.src=imageUrl(company.image);img.alt='';initial.hidden=true;img.addEventListener('error',()=>{img.hidden=true;initial.hidden=false;},{once:true});box.append(img);}
    return box;
  }
  function close(){if(dialog?.open)dialog.close();}
  function createDialog(){
    dialog=element('dialog',null,'company-drawer');dialog.id='company-drawer';dialog.setAttribute('aria-labelledby','company-drawer-title');
    dialog.innerHTML='<header class="company-drawer-heading"><div><h2 id="company-drawer-title">انتخاب شرکت</h2><p data-company-context></p></div><button type="button" class="button small" data-company-close aria-label="بستن انتخاب شرکت">×</button></header><label class="company-search">جست‌وجوی شرکت<input type="search" autocomplete="off" placeholder="نام شرکت را بنویسید…" data-company-search></label><p class="company-result-count" data-company-count role="status" aria-live="polite"></p><div class="company-options" data-company-options></div><footer class="company-drawer-footer"><button type="button" class="button small" data-company-clear>پاک‌کردن انتخاب</button><button type="button" class="button small" data-company-refresh>به‌روزرسانی فهرست</button><a class="button small primary" href="/admin/catalog/airlines" target="_blank" rel="noopener" data-company-manage>تعریف شرکت جدید ↗</a><p data-company-error role="status"></p></footer>';
    document.body.append(dialog);
    dialog.querySelector('[data-company-close]').addEventListener('click',close);
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}},true);
    dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}});
    dialog.addEventListener('close',()=>{document.body.classList.remove('company-drawer-open');if(current){current.button.setAttribute('aria-expanded','false');if(!current.button.disabled)current.button.focus();}});
    dialog.querySelector('[data-company-search]').addEventListener('input',draw);
    dialog.querySelector('[data-company-clear]').addEventListener('click',()=>choose(''));
    dialog.querySelector('[data-company-refresh]').addEventListener('click',refresh);
  }
  function open(controller){
    current=controller;if(!dialog)createDialog();
    const mode=current.mode();
    dialog.querySelector('[data-company-context]').textContent=types[mode] ? `شرکت‌های ${types[mode]}` : 'همه شرکت‌های حمل‌ونقل';
    dialog.querySelector('[data-company-manage]').href='/admin/catalog/airlines'+(types[mode]?'?transport='+mode:'');
    dialog.querySelector('[data-company-search]').value='';dialog.querySelector('[data-company-error]').textContent='';
    current.button.setAttribute('aria-expanded','true');draw();dialog.showModal();document.body.classList.add('company-drawer-open');dialog.querySelector('[data-company-search]').focus();
  }
  function draw(){
    if(!current)return;
    const q=normalize(dialog.querySelector('[data-company-search]').value), mode=current.mode();
    const matches=current.entries().filter(c=>(!types[mode]||c.transport===mode)&&normalize(c.title).includes(q));
    const options=dialog.querySelector('[data-company-options]');options.replaceChildren();
    for(const c of matches){
      const button=element('button',null,'company-option');button.type='button';button.setAttribute('aria-label','انتخاب '+c.title);button.setAttribute('aria-pressed',String(c.id===current.select.value));button.disabled=c.status!=='published';
      const text=element('span',null,'company-option-text');text.append(element('b',c.title),element('small',types[c.transport]+(c.status!=='published'?' · غیرفعال':'')));
      button.append(mark(c),text,element('span',c.id===current.select.value?'✓':'‹','company-option-tick'));button.addEventListener('click',()=>choose(c.id));options.append(button);
    }
    if(!matches.length)options.append(element('p','شرکتی با این نام و نوع پیدا نشد.','company-empty'));
    dialog.querySelector('[data-company-count]').textContent=matches.length.toLocaleString('fa-IR')+' شرکت';
    dialog.querySelector('[data-company-clear]').disabled=!current.select.value;
  }
  function choose(id){
    current.select.value=id;current.select.dispatchEvent(new Event('input',{bubbles:true}));current.select.dispatchEvent(new Event('change',{bubbles:true}));current.sync();close();
  }
  async function refresh(){
    const button=dialog.querySelector('[data-company-refresh]'), error=dialog.querySelector('[data-company-error]');button.disabled=true;error.textContent='';
    try{
      const response=await fetch('/admin/companies/options',{headers:{Accept:'application/json'},cache:'no-store'});
      if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error('برای دریافت شرکت‌ها، ورود و اتصال را بررسی کنید.');
      const data=await response.json();if(!Array.isArray(data.companies))throw new Error('فهرست شرکت‌ها دریافت نشد.');
      for(const controller of controllers){
        const selected=controller.select.value, previous=controller.select.selectedOptions[0];
        const options=[new Option('انتخاب کنید…','')];
        for(const c of data.companies){
          if(!types[c.transport]||c.kind!=='airlines'&&controller.root.dataset.companyLegacy!=='true')continue;
          const option=new Option(c.title,c.id);Object.assign(option.dataset,{companyTitle:c.title,companyKind:c.kind,companyImage:c.image||'',companyStatus:c.status,carrierTransport:c.transport});options.push(option);
        }
        if(selected&&!options.some(o=>o.value===selected)&&previous){const missing=previous.cloneNode(true);missing.dataset.companyStatus='archived';options.push(missing);}
        controller.select.replaceChildren(...options);controller.select.value=selected;controller.sync();
      }
      draw();error.textContent='فهرست به‌روز شد.';
    }catch(e){error.textContent=e.message||'دریافت شرکت‌ها انجام نشد.';}finally{button.disabled=false;}
  }
  for(const root of roots){
    const select=root.querySelector('[data-company-select]'),button=root.querySelector('[data-company-open]'),form=root.closest('form');
    if(!select||!form||!window.HTMLDialogElement)continue;
    const mode=()=>root.dataset.companyMode==='auto' ? form.elements.namedItem('transport')?.value||'' : root.dataset.companyMode;
    const entries=()=>[...select.options].filter(o=>o.value).map(o=>({id:o.value,title:o.dataset.companyTitle||o.textContent,kind:o.dataset.companyKind,transport:o.dataset.carrierTransport,image:o.dataset.companyImage,status:o.dataset.companyStatus}));
    const vehicle=root.hasAttribute('data-company-filter') ? form.elements.namedItem('vehicle') : null;
    function filterVehicles(){
      if(!vehicle)return;
      for(const option of vehicle.options){const compatible=!select.value||!option.value||option.dataset.companyId===select.value;option.disabled=!compatible;option.hidden=!compatible;}
      if(vehicle.selectedOptions[0]?.disabled){vehicle.value='';vehicle.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    function sync(){
      for(const option of select.options){const compatible=!types[mode()]||option.dataset.carrierTransport===mode();option.hidden=!!option.value&&!compatible;option.disabled=!!option.value&&(!compatible||option.dataset.companyStatus!=='published'&&option.value!==select.value);}
      const selected=entries().find(c=>c.id===select.value);
      if(selected&&types[mode()]&&selected.transport!==mode())select.value='';
      const company=entries().find(c=>c.id===select.value);
      button.querySelector('[data-company-name]').textContent=company?.title||'انتخاب شرکت';button.querySelector('[data-company-caption]').textContent=company ? types[company.transport]+(company.status!=='published'?' · غیرفعال':'') : types[mode()]||'نام و لوگوی شرکت';
      const logo=button.querySelector('[data-company-logo]'),initial=button.querySelector('[data-company-initial]');
      logo.hidden=!company?.image;initial.hidden=!!company?.image;initial.textContent=company?.title.slice(0,1)||'+';
      if(company?.image){if(logo.getAttribute('src')!==imageUrl(company.image))logo.src=imageUrl(company.image);}else logo.removeAttribute('src');
      button.disabled=select.disabled;button.setAttribute('aria-required',String(select.required));
      const metadata=Object.fromEntries(entries().map(c=>[c.id,{title:c.title,image:c.image,transport:c.transport,status:c.status,kind:c.kind}]));
      form.dispatchEvent(new CustomEvent('company:metadata',{detail:metadata}));
      filterVehicles();
    }
    const controller={root,select,button,mode,entries,sync};controllers.push(controller);
    button.setAttribute('aria-controls','company-drawer');button.addEventListener('click',()=>open(controller));
    button.querySelector('[data-company-logo]').addEventListener('error',event=>{event.target.hidden=true;button.querySelector('[data-company-initial]').hidden=false;});
    select.addEventListener('invalid',event=>{event.preventDefault();if(!select.disabled)open(controller);});
    form.addEventListener('change',()=>{if(vehicle?.value){const id=vehicle.selectedOptions[0]?.dataset.companyId;if(id&&select.value!==id)select.value=id;}sync();});
    if(vehicle)select.addEventListener('change',filterVehicles);
    form.addEventListener('reset',()=>setTimeout(sync,0));select.hidden=true;button.hidden=false;sync();
  }
  for(const form of document.querySelectorAll('[data-company-editor]')){
    const upload=form.querySelector('[data-company-upload]'),preview=form.querySelector('[data-company-upload-preview]'),initial=form.querySelector('[data-company-upload-initial]'),title=form.elements.namedItem('title'),error=form.querySelector('[data-company-upload-error]');let revision=0;
    const saved=preview.getAttribute('src');
    const updateName=()=>{form.querySelector('[data-company-upload-title]').textContent=title.value||'نام و لوگوی شرکت';initial.textContent=title.value.slice(0,1)||'+';};
    title.addEventListener('input',updateName);
    upload.addEventListener('change',()=>{
      const current=++revision,file=upload.files[0];error.textContent='';error.hidden=true;upload.setCustomValidity('');
      if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)){error.textContent='یک تصویر PNG، JPG یا WebP حداکثر ۸ مگابایتی انتخاب کنید.';error.hidden=false;upload.setCustomValidity(error.textContent);preview.hidden=true;initial.hidden=false;return;}
      if(!file){preview.hidden=!saved;initial.hidden=!!saved;if(saved)preview.src=saved;else preview.removeAttribute('src');return;}
      const reader=new FileReader();reader.onload=()=>{if(current!==revision)return;preview.src=String(reader.result);preview.hidden=false;initial.hidden=true;};reader.onerror=()=>{if(current!==revision)return;error.textContent='خواندن تصویر انجام نشد؛ دوباره انتخاب کنید.';error.hidden=false;upload.setCustomValidity(error.textContent);};reader.readAsDataURL(file);
    });
    preview.addEventListener('error',()=>{preview.hidden=true;initial.hidden=false;});
    window.addEventListener('pagehide',()=>{++revision;});
  }
  document.querySelectorAll('.company-card .company-mark img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;img.parentElement.append(element('span',img.closest('.company-card').querySelector('h3').textContent.slice(0,1)));},{once:true}));
})();
