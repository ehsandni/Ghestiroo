document.querySelectorAll('[data-today]').forEach(el=>el.textContent=new Intl.DateTimeFormat('fa-IR',{dateStyle:'long'}).format(new Date()));
document.querySelectorAll('[data-date]').forEach(el=>{const date=new Date(el.dataset.date);if(!isNaN(date))el.textContent=new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium'}).format(date)});
document.querySelectorAll('[data-print]').forEach(el=>el.addEventListener('click',()=>window.print()));
document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',()=>history.back()));
document.querySelectorAll('form[data-confirm]').forEach(form=>form.addEventListener('submit',event=>{if(!window.confirm(form.dataset.confirm))event.preventDefault()}));
document.querySelector('.mobile-toggle')?.addEventListener('click',event=>{const open=document.body.classList.toggle('menu-open');event.currentTarget.setAttribute('aria-expanded',String(open))});
document.querySelectorAll('[data-repeat]').forEach(fieldset=>{
 const fields=JSON.parse(fieldset.dataset.fields), hidden=fieldset.querySelector('input[type=hidden]'), container=fieldset.querySelector('.repeat-rows');
 let values=[];try{values=JSON.parse(hidden.value)}catch{}
 function sync(){hidden.value=JSON.stringify([...container.children].map(row=>Object.fromEntries(fields.map(([key])=>[key,row.querySelector(`[data-key="${key}"]`).value]))))}
 function add(value={}){const row=document.createElement('div');row.className='repeat-row';for(const[key,title,type]of fields){const label=document.createElement('label');label.textContent=title;const rules=JSON.parse(fieldset.dataset.columnRules||'{}');label.dataset.columnWhen=JSON.stringify(rules[key]||{});const choices=type==='availability'?[['available','قابل درخواست'],['on_request','نیازمند استعلام'],['sold_out','تکمیل ظرفیت'],['closed','بسته']]:type==='currency'?[['IRT','تومان'],['USD','دلار'],['EUR','یورو'],['TRY','لیر']]:null;const input=document.createElement(choices?'select':'input');if(choices){for(const[id,title]of choices){const option=document.createElement('option');option.value=id;option.textContent=title;input.append(option)}}else input.type=type;input.dataset.key=key;input.value=value[key]??choices?.[0][0]??'';if(type==='number')input.min='0';input.addEventListener('input',sync);label.append(input);row.append(label)}const remove=document.createElement('button');remove.type='button';remove.className='button small danger';remove.textContent='حذف ردیف';remove.addEventListener('click',()=>{row.remove();sync()});row.append(remove);container.append(row);sync();fieldset.closest('form')?.dispatchEvent(new Event('catalog:rows'))}
 values.forEach(add);fieldset.querySelector('[data-add-row]').addEventListener('click',()=>add());
});

document.querySelectorAll('[data-catalog-form]').forEach(form=>{
 function update(){
  const values=Object.fromEntries(new FormData(form));
  const matches=rules=>Object.entries(rules).every(([key,choices])=>choices.includes(values[key]||''));
  form.querySelectorAll('[data-field]').forEach(wrapper=>{
   const active=matches(JSON.parse(wrapper.dataset.when));
   wrapper.hidden=!active;
   const required=active&&(wrapper.dataset.alwaysRequired==='true'||wrapper.dataset.publishRequired==='true'&&values.status==='published');
   wrapper.querySelector('[data-required-mark]')?.toggleAttribute('hidden',!required);
   wrapper.querySelectorAll('input,select,textarea,button').forEach(input=>{
    input.disabled=!active;
    if(input.name&&input.type!=='hidden')input.required=required;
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
 form.addEventListener('change',event=>{if(['scope','transport','status'].includes(event.target.name))update()});
 form.addEventListener('catalog:rows',update);
 update();
});
