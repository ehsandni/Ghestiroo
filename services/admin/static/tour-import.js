// Replace only the price report: keep the selected tour, currency rule and file input.
(()=>{
 const upload=document.querySelector('form[action="/admin/imports/tour-prices/preview"]');
 if(!upload)return;
 const panel=upload.closest('section');
 upload.querySelectorAll('[name="pricing_mode"]').forEach(input=>input.addEventListener('change',()=>{
  const combined=new FormData(upload).get('pricing_mode')==='combined';
  panel.querySelector('[data-combined-guide]').hidden=!combined;
  panel.querySelector('[data-single-guide]').hidden=combined;
 }));
 const status=document.createElement('div');status.className='notice';status.setAttribute('role','status');status.hidden=true;upload.after(status);
 document.addEventListener('input',event=>{
  if(event.target instanceof HTMLInputElement&&event.target.form?.id==='tour-room-form'){
   document.querySelectorAll('#tour-price-preview form[data-confirm] button').forEach(button=>button.disabled=true);
   status.hidden=false;status.textContent='نوع اتاق تغییر کرده است؛ ابتدا «بررسی دوباره اتاق‌ها» را بزنید.';
  }
 });
 document.addEventListener('submit',async event=>{
  const form=event.target;
  if(!(form instanceof HTMLFormElement)||form!==upload&&!form.closest('#tour-price-preview'))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(form.dataset.busy)return;
  if(form.dataset.confirm&&!window.confirm(form.dataset.confirm))return;
  panel.querySelector('[data-tour-import-error]')?.remove();
  if(form===upload)document.querySelector('#tour-price-preview')?.setAttribute('hidden','');
  const controls=[...form.querySelectorAll('button[type="submit"],button:not([type])')];
  form.dataset.busy='true';controls.forEach(b=>b.disabled=true);status.hidden=false;status.textContent=form===upload?'در حال بررسی فایل…':form.id==='tour-room-form'?'در حال بررسی اتاق‌ها…':'در حال ثبت قیمت‌ها…';status.setAttribute('role','status');
  try{
   const response=await fetch(form.action,{method:'POST',body:new FormData(form),credentials:'same-origin'});
   if(new URL(response.url).pathname==='/admin/login')throw Error('نشست مدیریت پایان یافته است؛ در یک تب دیگر وارد شوید و دوباره تلاش کنید.');
   const page=new DOMParser().parseFromString(await response.text(),'text/html');
   const failure=page.querySelector('[data-tour-import-error]');
   if(failure)throw Error(failure.textContent.trim());
   const report=page.querySelector('#tour-price-preview');
   if(!response.ok||!report)throw Error('بررسی فایل انجام نشد؛ دوباره تلاش کنید. فایل و انتخاب‌های شما حفظ شده‌اند.');
   const old=document.querySelector('#tour-price-preview');
   if(old)old.replaceWith(report);else panel.after(report);
   status.textContent=report.querySelector('form')?'پیش‌نمایش آماده است؛ نتیجه را بررسی و ثبت نهایی را تأیید کنید.':report.textContent.includes('قیمت‌ها به تور متصل شدند')?'قیمت‌ها ثبت شدند و به تور متصل شدند.':'فایل دارای خطاست؛ جزئیات هر ردیف در گزارش مشخص است. هیچ تغییری ثبت نشده است.';
   history.replaceState(null,'',new URL(response.url).pathname+new URL(response.url).search+'#tour-price-preview');
   report.scrollIntoView({block:'start',behavior:'smooth'});
  }catch(error){status.setAttribute('role','alert');status.textContent=error.message||'ارتباط برقرار نشد؛ دوباره تلاش کنید.';status.scrollIntoView({block:'center'});}
  finally{delete form.dataset.busy;controls.forEach(b=>b.disabled=false);}
 },true);
})();
