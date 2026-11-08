// Keep file inputs and form selections while replacing only the import report.
(()=>{
 const tourUpload=document.querySelector('form[action="/admin/imports/tour-prices/preview"]');
 if(!tourUpload)return;
 const tourPanel=tourUpload.closest('section');
 const hotelPanel=document.querySelector('#hotel-file-import');
 const uploads=[tourUpload,...document.querySelectorAll('form[action="/admin/imports/preview"]')];
 const previewSelector='#tour-price-preview,#import-preview,#advanced-import-preview';
 let dialog,opener;
 function openReport(trigger){
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='import-error-dialog';dialog.className='import-error-dialog';dialog.dir='rtl';
   dialog.setAttribute('aria-labelledby','import-error-title');
   const header=document.createElement('header'),title=document.createElement('h2'),close=document.createElement('button');
   title.id='import-error-title';title.textContent='گزارش خطای ورود Excel';
   close.type='button';close.className='button';close.textContent='بستن ×';close.setAttribute('aria-label','بستن گزارش خطا');
   close.addEventListener('click',()=>dialog.close());header.append(title,close);
   const body=document.createElement('div');body.className='import-error-dialog-body';body.dataset.reportBody='';
   dialog.append(header,body);document.body.append(dialog);
   dialog.addEventListener('close',()=>{if(opener?.isConnected){opener.setAttribute('aria-expanded','false');opener.focus();}});
   dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  }
  opener=trigger;trigger.setAttribute('aria-expanded','true');
  const content=trigger.parentElement.querySelector('[data-import-error-content]').cloneNode(true);
  dialog.querySelector('[data-report-body]').replaceChildren(content);dialog.showModal();
 }
 document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-import-issues]>summary');
  if(trigger&&typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function'){
   event.preventDefault();openReport(trigger);
  }
 });
 tourUpload.querySelectorAll('[name="pricing_mode"]').forEach(input=>input.addEventListener('change',()=>{
  const combined=new FormData(tourUpload).get('pricing_mode')==='combined';
  tourPanel.querySelector('[data-combined-guide]').hidden=!combined;
  tourPanel.querySelector('[data-single-guide]').hidden=combined;
 }));
 const statuses=new Map();
 function statusFor(panel){
  if(!statuses.has(panel)){
   const status=document.createElement('div');status.className='notice';status.setAttribute('role','status');status.hidden=true;
   panel.append(status);statuses.set(panel,status);
  }
  return statuses.get(panel);
 }
 function localFailure(target,message){
  const box=document.createElement('div');box.className='import-error';box.setAttribute('role','alert');box.dataset.importFailure='';
  const label=document.createElement('strong');label.textContent='بررسی این بخش انجام نشد';
  const details=document.createElement('details');details.className='import-error-details';details.dataset.importIssues='';
  const summary=document.createElement('summary');summary.textContent='⌄ مشاهده گزارش خطا';summary.setAttribute('aria-haspopup','dialog');summary.setAttribute('aria-controls','import-error-dialog');
  const content=document.createElement('div');content.dataset.importErrorContent='';
  const text=document.createElement('p');text.textContent=message;content.append(text);details.append(summary,content);box.append(label,details);target.replaceChildren(box);
 }
 document.addEventListener('input',event=>{
  if(event.target instanceof HTMLInputElement&&event.target.form?.id==='tour-room-form'){
   document.querySelectorAll('#tour-price-preview form[data-confirm] button').forEach(button=>button.disabled=true);
   const status=statusFor(tourPanel);status.hidden=false;status.setAttribute('role','status');status.textContent='نوع اتاق تغییر کرده است؛ ابتدا «بررسی دوباره اتاق‌ها» را بزنید.';
  }
 });
 document.addEventListener('submit',async event=>{
  const form=event.target;
  if(!(form instanceof HTMLFormElement)||!uploads.includes(form)&&!form.closest(previewSelector))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(form.dataset.busy)return;
  if(form.dataset.confirm&&!window.confirm(form.dataset.confirm))return;
  const isUpload=uploads.includes(form),isTour=form===tourUpload||!!form.closest('#tour-price-preview');
  const panel=isTour?tourPanel:isUpload?form.closest('.panel'):hotelPanel;
  const status=statusFor(panel);
  let errors=panel.querySelector('[data-import-errors]');
  if(!errors){errors=document.createElement('div');errors.dataset.importErrors='catalog';form.after(errors);}
  errors.replaceChildren();
  const old=isTour?document.querySelector('#tour-price-preview'):document.querySelector('#import-preview,#advanced-import-preview');
  if(isUpload)old?.setAttribute('hidden','');
  const controls=[...form.querySelectorAll('button[type="submit"],button:not([type])')];
  const disabled=controls.map(button=>button.disabled);
  form.dataset.busy='true';controls.forEach(button=>button.disabled=true);status.hidden=false;status.textContent=isUpload?'در حال بررسی فایل…':form.id==='tour-room-form'?'در حال بررسی اتاق‌ها…':'در حال ثبت اطلاعات…';status.setAttribute('role','status');
  try{
   const response=await fetch(form.action,{method:'POST',body:new FormData(form),credentials:'same-origin'});
   if(new URL(response.url).pathname==='/admin/login')throw Error('نشست مدیریت پایان یافته است؛ در یک تب دیگر وارد شوید و دوباره تلاش کنید. فایل و انتخاب‌های این فرم حفظ شده‌اند.');
   const page=new DOMParser().parseFromString(await response.text(),'text/html');
   const failure=page.querySelector(`[data-import-errors="${isTour?'tour':'catalog'}"] [data-import-failure]`);
   if(failure){
    errors.append(failure);status.textContent='فایل قابل بررسی نیست؛ گزارش خطا زیر همین فرم قرار دارد.';status.setAttribute('role','alert');errors.scrollIntoView({block:'center',behavior:'smooth'});return;
   }
   const report=page.querySelector(previewSelector);
   if(!response.ok||!report){
    const serverMessage=page.querySelector('.panel.empty p')?.textContent.trim();
    throw Error(serverMessage||'پاسخ معتبر از سرور دریافت نشد؛ دوباره تلاش کنید. فایل و انتخاب‌های شما حفظ شده‌اند.');
   }
   if(old)old.replaceWith(report);else panel.after(report);
   const invalid=report.dataset.importStatus==='invalid';
   status.textContent=invalid?'فایل دارای خطاست؛ گزارش خطا در بخش پیش‌نمایش قرار دارد. هیچ تغییری ثبت نشده است.':report.dataset.importStatus==='applied'?'اطلاعات ثبت شدند.':'پیش‌نمایش آماده است؛ نتیجه را بررسی و ثبت نهایی را تأیید کنید.';
   status.setAttribute('role',invalid?'alert':'status');
   history.replaceState(null,'',new URL(response.url).pathname+new URL(response.url).search+'#'+report.id);
   report.scrollIntoView({block:'start',behavior:'smooth'});
  }catch(error){
   localFailure(errors,error.message||'ارتباط برقرار نشد؛ دوباره تلاش کنید. فایل و انتخاب‌های شما حفظ شده‌اند.');
   status.setAttribute('role','alert');status.textContent='درخواست انجام نشد؛ گزارش خطا زیر همین فرم قرار دارد.';errors.scrollIntoView({block:'center',behavior:'smooth'});
  }finally{delete form.dataset.busy;controls.forEach((button,index)=>button.disabled=disabled[index]);}
 },true);
})();
