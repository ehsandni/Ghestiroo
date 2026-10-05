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
 function add(value={}){const row=document.createElement('div');row.className='repeat-row';for(const[key,title,type]of fields){const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');input.type=type;input.dataset.key=key;input.value=value[key]??'';if(type==='number')input.min='0';input.addEventListener('input',sync);label.append(input);row.append(label)}const remove=document.createElement('button');remove.type='button';remove.className='button small danger';remove.textContent='حذف ردیف';remove.addEventListener('click',()=>{row.remove();sync()});row.append(remove);container.append(row);sync()}
 values.forEach(add);fieldset.querySelector('[data-add-row]').addEventListener('click',()=>add());
});
