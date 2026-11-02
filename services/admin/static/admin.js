// Server enforces the same absolute deadline; navigation never renews the session.
(()=>{
 const session=document.getElementById('admin-session');
 if(!session)return;
 const remaining=Number(session.dataset.remainingMs);
 if(!Number.isFinite(remaining))return;
 const deadline=Date.now()+remaining, started=performance.now();
 let timer;
 function check(){
  clearTimeout(timer);
  const left=Math.min(deadline-Date.now(),remaining-(performance.now()-started));
  if(left<=0){window.location.replace('/admin/login');return;}
  timer=setTimeout(check,left);
 }
 window.addEventListener('pageshow',check);
 window.addEventListener('focus',check);
 document.addEventListener('visibilitychange',check);
 check();
})();
document.querySelectorAll('[data-today]').forEach(el=>el.textContent=new Intl.DateTimeFormat('fa-IR',{dateStyle:'long'}).format(new Date()));
function formatAdminDates(root=document){
 root.querySelectorAll('[data-date]').forEach(el=>{const date=new Date(el.dataset.date||el.textContent.trim());if(!isNaN(date))el.textContent=new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeZone:'Asia/Tehran'}).format(date)});
 root.querySelectorAll('[data-datetime]').forEach(el=>{const date=new Date(el.getAttribute('datetime')||el.textContent.trim());if(!isNaN(date))el.textContent=new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(date)});
}
formatAdminDates();
document.querySelectorAll('[data-print]').forEach(el=>el.addEventListener('click',()=>window.print()));
document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',()=>history.back()));
document.querySelectorAll('form[data-confirm]').forEach(form=>form.addEventListener('submit',event=>{if(!window.confirm(form.dataset.confirm))event.preventDefault()}));
const menuToggle=document.querySelector('.mobile-toggle'), menuBackdrop=document.querySelector('.menu-backdrop');
function setAdminMenu(open){
 document.body.classList.toggle('menu-open',open);
 menuToggle?.setAttribute('aria-expanded',String(open));
 if(menuBackdrop)menuBackdrop.hidden=!open;
 const main=document.querySelector('.workspace>.main'),topbar=document.querySelector('.topbar'),sidebar=document.querySelector('.sidebar');
 if(main)main.inert=open;
 if(topbar)topbar.inert=open;
 if(sidebar)sidebar.inert=!open&&window.matchMedia('(max-width: 960px)').matches;
 if(open)document.querySelector('.sidebar .nav-link')?.focus();
}
menuToggle?.addEventListener('click',()=>setAdminMenu(!document.body.classList.contains('menu-open')));
document.querySelectorAll('[data-close-menu]').forEach(button=>button.addEventListener('click',()=>{setAdminMenu(false);menuToggle?.focus()}));
document.addEventListener('keydown',event=>{
 if(!document.body.classList.contains('menu-open'))return;
 if(event.key==='Escape'){setAdminMenu(false);menuToggle?.focus();return}
 if(event.key==='Tab'){
  const controls=[...document.querySelectorAll('.sidebar a[href],.sidebar summary,.sidebar button,.menu-backdrop')].filter(el=>el.getClientRects().length&&!el.hidden);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
 }
});
document.querySelector('.sidebar')?.addEventListener('click',event=>{if(event.target.closest('a'))setAdminMenu(false)});
window.matchMedia('(min-width: 961px)').addEventListener('change',()=>setAdminMenu(false));
setAdminMenu(false);
document.querySelectorAll('[data-repeat]').forEach(fieldset=>{
 const fields=JSON.parse(fieldset.dataset.fields), hidden=fieldset.querySelector('input[type=hidden]'), container=fieldset.querySelector('.repeat-rows');
 let values=[];try{values=JSON.parse(hidden.value)}catch{}
 function sync(){hidden.value=JSON.stringify([...container.children].map(row=>Object.fromEntries(fields.map(([key])=>[key,row.querySelector(`[data-key="${key}"]`).value]))))}
 function choicesFor(key,type){
  if(type==='availability')return [['available','قابل درخواست'],['on_request','نیازمند استعلام'],['sold_out','تکمیل ظرفیت'],['closed','بسته']];
  if(type==='currency')return [['IRT','تومان'],['USD','دلار'],['EUR','یورو'],['TRY','لیر']];
  if(type==='transport')return [['flight','هواپیما'],['train','قطار'],['bus','اتوبوس']];
  if(type==='tour-departure'||type==='tour-transport'){
   const source=fieldset.closest('form')?.elements.namedItem(type==='tour-departure'?'departures':'transport_options');
   let rows=[];try{rows=JSON.parse(source?.value||'[]')}catch{}
   return [['',type==='tour-transport'?'همه گزینه‌های همین نوبت':'انتخاب نوبت…'],...rows.filter(r=>r.external_id).map(r=>[r.external_id,`${r.external_id} · ${r.title||r.departure||''}`])];
  }
  return JSON.parse(fieldset.dataset.rowOptions||'{}')[key]||null;
 }
 function fillChoices(input,choices,value){
  input.replaceChildren();
  const entries=value&&!choices.some(([id])=>id===value)?[...choices,[value,`${value} · بررسی ارتباط لازم است`]]:choices;
  for(const[id,title]of entries){const option=document.createElement('option');option.value=id;option.textContent=title;input.append(option)}
  input.value=value;
 }
 function add(value={}){
  const row=document.createElement('div');row.className='repeat-row';
  for(const[key,title,type]of fields){
   const label=document.createElement('label');label.textContent=title;
   const rules=JSON.parse(fieldset.dataset.columnRules||'{}');label.dataset.columnWhen=JSON.stringify(rules[key]||{});
   const choices=choicesFor(key,type),input=document.createElement(choices?'select':'input');
   if(choices){fillChoices(input,choices,value[key]??choices[0]?.[0]??'');if(type==='tour-departure'||type==='tour-transport')input.addEventListener('focus',()=>fillChoices(input,choicesFor(key,type),input.value))}
   else{input.type=type==='money'?'text':type;input.value=value[key]??'';if(type==='money'){input.dir='ltr';input.placeholder='€850 / 32000000 IRT'}}
   input.dataset.key=key;if(type==='number'){input.min='0';input.step='1'}
   input.addEventListener('input',sync);label.append(input);row.append(label);
  }
  const remove=document.createElement('button');remove.type='button';remove.className='button small danger';remove.textContent='حذف ردیف';remove.addEventListener('click',()=>{row.remove();sync()});row.append(remove);container.append(row);sync();fieldset.closest('form')?.dispatchEvent(new Event('catalog:rows'));
 }
 values.forEach(add);fieldset.querySelector('[data-add-row]').addEventListener('click',()=>add());
});

document.querySelectorAll('[data-catalog-form]').forEach(form=>{
 function update(){
  const values=Object.fromEntries(new FormData(form));
  if(form.dataset.catalogKind==='train-vehicles')values.transport='train';
  const matches=rules=>Object.entries(rules).every(([key,choices])=>choices.includes(values[key]||''));
  form.querySelectorAll('[data-field]').forEach(wrapper=>{
   const active=matches(JSON.parse(wrapper.dataset.when));
   wrapper.hidden=!active;
   const requiredWhen=JSON.parse(wrapper.dataset.requiredWhen||'{}');
   const required=active&&(wrapper.dataset.alwaysRequired==='true'||wrapper.dataset.publishRequired==='true'&&values.status==='published'||Object.keys(requiredWhen).length>0&&matches(requiredWhen));
   wrapper.querySelector('[data-required-mark]')?.toggleAttribute('hidden',!required);
   wrapper.querySelectorAll('input,select,textarea,button').forEach(input=>{
    input.disabled=!active;
    if(input.name&&(input.type!=='hidden'||input.hasAttribute('data-catalog-value')))input.required=required;
    if(input.type==='number'&&input.name)input.min=required?'1':'0';
   });
  });
  form.querySelectorAll('[data-column-when]').forEach(label=>{
   label.hidden=!matches(JSON.parse(label.dataset.columnWhen));
   label.querySelector('input,select').disabled=label.hidden;
  });
  form.querySelectorAll('[data-scope-note]').forEach(note=>note.hidden=note.dataset.scopeNote!==(values.scope||''));
  form.querySelectorAll('[data-carrier-transport]').forEach(option=>{
   const compatible=!['flight','train','bus'].includes(values.transport)||option.dataset.carrierTransport===values.transport;
   option.hidden=!compatible;option.disabled=!compatible;
   if(!compatible&&option.selected)option.parentElement.value='';
  });
 }
 form.addEventListener('change',event=>{if(['scope','transport','status','price_mode','section','trip_type','wagon','private_compartment'].includes(event.target.name))update()});
 form.addEventListener('catalog:rows',update);
 update();
});

document.querySelectorAll('[data-tour-pricing]').forEach(form=>{
 const price=form.elements.price, currency=form.elements.currency;
 function update(){
  const manual=form.elements.price_mode.value==='installments', priced=manual||form.elements.price_mode.value==='configurable';
  const excel=form.elements.price_mode.value==='dated';
  form.querySelector('[data-tour-excel-panel]')?.toggleAttribute('hidden',!excel);
  form.querySelector('[data-tour-manual-rooms]')?.toggleAttribute('hidden',excel);
  form.querySelectorAll('[data-field=currency],[data-field=price]').forEach(field=>field.hidden=excel);
  price.readOnly=priced;
  if(manual){
   const down=Number(form.elements.down_payment.value), monthly=Number(form.elements.monthly_payment.value);
   price.value=Number.isSafeInteger(down)&&Number.isSafeInteger(monthly)?String(down+12*monthly):'';
  }
  for(const option of currency.options){
   const allowed=!priced||!form.elements.scope.value||(form.elements.scope.value==='domestic'?option.value==='IRT':['USD','EUR'].includes(option.value));
   option.disabled=!allowed;
  }
  currency.setCustomValidity(priced&&currency.selectedOptions[0]?.disabled?'واحد پول متناسب با محدوده تور را انتخاب کنید.':'');
 }
 form.addEventListener('input',update);form.addEventListener('change',update);update();
});

document.querySelectorAll('[data-users-directory]').forEach(directory=>{
 const form=directory.querySelector('form'), status=directory.querySelector('[data-users-status]');
 const login=directory.querySelector('[data-users-login]'), retry=directory.querySelector('[data-users-retry]');
 const period=directory.querySelector('[data-users-period]');
 const queryHint=directory.querySelector('[data-users-query-hint]');
 const filters=Object.fromEntries([...directory.querySelectorAll('[data-users-filter]')].map(template=>[template.dataset.usersFilter,template]));
 let results=directory.querySelector('#users-results'), controller, sequence=0, retryRequest;
 // Keep the submitted search separate from text that is still being edited.
 let requestedQuery=results.dataset.q;
 function updateQueryHint(){queryHint.hidden=form.elements.q.value.trim()===requestedQuery}
 function syncFilters(preserveDraft){
  if(!preserveDraft)form.elements.q.value=results.dataset.q;
  form.elements.view.value=results.dataset.view;
  updatePeriod(results.dataset.period);
 }
 function updatePeriod(value=''){
  const template=filters[form.elements.view.value];
  period.name=template.dataset.name;
  period.replaceChildren(template.content.cloneNode(true));
  period.value=[...period.options].some(option=>option.value===value)?value:'';
  directory.querySelector('[data-users-period-label]').textContent=template.dataset.label;
  directory.querySelector('#users-period-hint').textContent=template.dataset.hint;
 }
 function formUrl(query=form.elements.q.value.trim()){
  const url=new URL(form.action);
  const values=new FormData(form);
  values.set('q',query);
  for(const key of ['q',period.name,'view']){
   const value=String(values.get(key)||'').trim();
   if(value&&!(key==='view'&&value==='accounts'))url.searchParams.set(key,value);
  }
  return url;
 }
 async function load(url,{push=true,focus=false,preserveDraft=false}={}){
  const target=new URL(url,location.href);
  if(target.origin!==location.origin||target.pathname!=='/admin/users')return;
  const current=++sequence;
  controller?.abort();controller=new AbortController();
  requestedQuery=target.searchParams.get('q')||'';
  if(!preserveDraft)form.elements.q.value=requestedQuery;
  form.elements.view.value=target.searchParams.get('view')==='history'?'history':'accounts';
  updatePeriod(target.searchParams.get(filters[form.elements.view.value].dataset.name)||'');
  const submittedDraft=new URLSearchParams(new FormData(form)).toString();
  updateQueryHint();
  results.setAttribute('aria-busy','true');
  status.textContent='در حال دریافت نتایج…';status.classList.remove('error-text');
  login.hidden=true;retry.hidden=true;
  retryRequest={url:target.href,options:{push,focus,preserveDraft}};
  try{
   const response=await fetch(target,{headers:{'X-Users-Fragment':'1'},credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(current!==sequence)return;
   if(response.redirected&&new URL(response.url).pathname==='/admin/login'||response.status===401){
    login.hidden=false;throw new Error('نشست شما پایان یافته است؛ دوباره وارد پنل شوید.');
   }
   if(!response.ok||response.headers.get('X-Users-Fragment')!=='1')throw new Error(response.status===403?'دسترسی به فهرست کاربران مجاز نیست.':'دریافت نتایج انجام نشد؛ دوباره تلاش کنید.');
   const html=await response.text();
   if(current!==sequence)return;
   const doc=new DOMParser().parseFromString(html,'text/html'), next=doc.querySelector('#users-results');
   if(!next)throw new Error('پاسخ قابل نمایش نیست؛ دوباره تلاش کنید.');
   // Only trusted, server-escaped HTML from this same-origin endpoint is inserted.
   results.replaceWith(next);results=next;formatAdminDates(results);
   // A response must not overwrite edits made while the request was in flight.
   requestedQuery=results.dataset.q;
   if(submittedDraft===new URLSearchParams(new FormData(form)).toString())syncFilters(preserveDraft);
   updateQueryHint();
   const canonical=new URL(results.dataset.url,location.origin);
   if(push&&canonical.href!==location.href)history.pushState(null,'',canonical);
   else if(!push)history.replaceState(null,'',canonical);
   status.textContent=`${results.querySelector('[data-users-count]').textContent.trim()} نمایش داده شد.`;
   if(focus)results.focus({preventScroll:true});
  }catch(error){
   if(current!==sequence||error.name==='AbortError')return;
   status.textContent=error instanceof TypeError?'ارتباط با سرور برقرار نشد؛ نتایج قبلی حفظ شده‌اند.':error.message;
   status.classList.add('error-text');retry.hidden=!login.hidden;
  }finally{
   if(current===sequence)results.setAttribute('aria-busy','false');
  }
 }
 form.addEventListener('submit',event=>{event.preventDefault();load(formUrl())});
 form.elements.q.addEventListener('input',updateQueryHint);
 form.addEventListener('change',event=>{
  if(event.target.name==='view')updatePeriod();
  if(event.target.name==='view'||event.target===period)load(formUrl(requestedQuery),{preserveDraft:true});
 });
 directory.addEventListener('click',event=>{
  const link=event.target.closest('a[data-users-page],a[data-users-reset]');
  if(!link||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const paging=link.hasAttribute('data-users-page');
  event.preventDefault();load(link.href,{focus:paging,preserveDraft:paging});
 });
 retry.addEventListener('click',()=>{if(retryRequest)load(retryRequest.url,retryRequest.options)});
 window.addEventListener('popstate',()=>{if(location.pathname==='/admin/users')load(location.href,{push:false})});
 updatePeriod(results.dataset.period);
 directory.querySelector('[data-users-auto-filter]').hidden=false;
 updateQueryHint();
});

document.querySelectorAll('[data-issuance-form]').forEach(form=>{
 const choice=form.querySelector('[name="document_mode"]');
 const update=()=>form.querySelectorAll('[data-issuance-mode]').forEach(section=>{
  const active=section.dataset.issuanceMode===choice.value;
  section.hidden=!active;
  section.querySelectorAll('input').forEach(input=>{input.disabled=!active});
 });
 choice.addEventListener('change',update);update();
});
