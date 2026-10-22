/* Values submitted to existing finance/pricing code stay unformatted and ISO. */
(() => {
  const digits = value => String(value).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[٬,]/g,'');
  const grouped = value => String(value).replace(/\d+(?:\.\d+)?/,n=>{const [whole,fraction]=n.split('.');return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction===undefined?'':'.'+fraction)});
  const todayISO = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'}).format(new Date());
  const fa = n => Number(n).toLocaleString('fa-IR',{useGrouping:false});
  const amounts = new Set(['price','cash_price','amount','down_payment','monthly_installment','monthly_payment','nightly_price','flight_price','service_amount','visa_amount','child_bed','child_no_bed','infant','adult_fare','child_fare','infant_fare','infant_seat_fare','empty_fare','cash','down','monthly']);
  const dateFormat = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
  const parts = iso => Object.fromEntries(dateFormat.formatToParts(new Date(iso.slice(0,10)+'T12:00:00Z')).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,Number(p.value)]));
  const starts = new Map();
  function yearStart(year){
    if(!starts.has(year)){
      for(let day=19;day<=23;day++){
        const date=new Date(Date.UTC(year+621,2,day,12)), p=parts(date.toISOString());
        if(p.year===year&&p.month===1&&p.day===1){starts.set(year,date);break}
      }
    }
    return starts.get(year);
  }
  function isoDate(year,month,day){
    const date=new Date(yearStart(year));
    date.setUTCDate(date.getUTCDate()+(month<=6?(month-1)*31:186+(month-7)*30)+day-1);
    return date.toISOString().slice(0,10);
  }
  const monthDays=(year,month)=>month<=6?31:month<=11?30:Math.round((yearStart(year+1)-yearStart(year))/86400000)-336;
  const dateLabel=iso=>{if(!iso)return '';try{const p=parts(iso);return `${p.year}/${String(p.month).padStart(2,'0')}/${String(p.day).padStart(2,'0')}`}catch{return iso}};
  const emit=input=>{input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))};
  const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  function calendar(input,display){
    const current=parts(input.value||todayISO()), dialog=document.createElement('dialog');
    let year=current.year,month=current.month;
    dialog.className='catalog-calendar';dialog.setAttribute('aria-label','انتخاب تاریخ شمسی');
    const header=document.createElement('header'),title=document.createElement('h2'),close=document.createElement('button');
    title.textContent='انتخاب تاریخ شمسی';close.type='button';close.textContent='×';close.setAttribute('aria-label','بستن تقویم');header.append(title,close);
    const navigation=document.createElement('div');navigation.className='calendar-month';
    const previous=document.createElement('button'),next=document.createElement('button'),monthSelect=document.createElement('select'),yearSelect=document.createElement('select');
    previous.textContent='‹';next.textContent='›';previous.setAttribute('aria-label','ماه قبل');next.setAttribute('aria-label','ماه بعد');
    monthSelect.setAttribute('aria-label','ماه شمسی');yearSelect.setAttribute('aria-label','سال شمسی');
    monthNames.forEach((name,i)=>monthSelect.add(new Option(name,String(i+1))));
    for(let y=1300;y<=1530;y++)yearSelect.add(new Option(fa(y),String(y)));
    navigation.append(previous,monthSelect,yearSelect,next);
    const week=document.createElement('div');week.className='calendar-week';['ش','ی','د','س','چ','پ','ج'].forEach(name=>{const day=document.createElement('span');day.textContent=name;week.append(day)});
    const days=document.createElement('div');days.className='calendar-days';days.setAttribute('role','group');days.setAttribute('aria-label','روزهای ماه');
    const footer=document.createElement('footer'),today=document.createElement('button'),clear=document.createElement('button');
    today.textContent='امروز';clear.textContent='پاک کردن';footer.append(today,clear);dialog.append(header,navigation,week,days,footer);document.body.append(dialog);
    const choose=value=>{input.value=value;display.value=dateLabel(value);emit(input);dialog.close()};
    function render(){
      monthSelect.value=String(month);yearSelect.value=String(year);days.replaceChildren();
      const first=isoDate(year,month,1),offset=(new Date(first+'T12:00:00Z').getUTCDay()+1)%7;
      for(let i=0;i<offset;i++)days.append(document.createElement('span'));
      for(let n=1;n<=monthDays(year,month);n++){
        const value=isoDate(year,month,n),button=document.createElement('button');button.type='button';button.textContent=fa(n);
        button.setAttribute('aria-label',`${fa(n)} ${monthNames[month-1]} ${fa(year)}`);button.setAttribute('aria-pressed',String(input.value===value));
        button.dataset.today=String(value===todayISO().slice(0,10));button.disabled=!!(input.min&&value<input.min||input.max&&value>input.max);
        button.addEventListener('click',()=>choose(value));days.append(button);
      }
    }
    function move(delta){month+=delta;if(month<1){month=12;year--}if(month>12){month=1;year++}year=Math.max(1300,Math.min(1530,year));render()}
    previous.onclick=()=>move(-1);next.onclick=()=>move(1);monthSelect.onchange=()=>{month=Number(monthSelect.value);render()};yearSelect.onchange=()=>{year=Number(yearSelect.value);render()};
    close.onclick=()=>dialog.close();clear.onclick=()=>choose('');today.onclick=()=>choose(todayISO().slice(0,10));
    dialog.addEventListener('close',()=>{dialog.remove();display.focus()},{once:true});
    render();dialog.showModal();monthSelect.focus();
  }
  document.querySelectorAll('[data-catalog-form],[data-bus-form],[data-company-editor]').forEach(form=>{
    const feedback=form.querySelector('[data-form-feedback]'),cities=JSON.parse(document.querySelector('[data-catalog-cities]')?.textContent||'[]');
    form.noValidate=true;
    function notify(message){feedback.replaceChildren();const p=document.createElement('p');p.textContent=message;feedback.append(p);feedback.hidden=false}
    function focusError(){const first=form.querySelector('[data-first-error]');if(first){first.scrollIntoView({block:'center',behavior:'auto'});first.focus({preventScroll:true})}}
    function clearErrors(){form.querySelectorAll('.field-error').forEach(e=>e.classList.remove('field-error'));form.querySelectorAll('.invalid-control').forEach(e=>e.classList.remove('invalid-control'));form.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));form.querySelectorAll('.field-error-message').forEach(e=>e.remove())}
    function mark(error){
      const wrapper=[...form.querySelectorAll('[data-field]')].find(e=>e.dataset.field===error.field);if(!wrapper)return;
      let holder=wrapper;
      if(Number.isInteger(error.row))holder=wrapper.querySelectorAll('.repeat-row')[error.row]||wrapper;
      const control=error.column?[...holder.querySelectorAll('[data-key]')].find(e=>e.dataset.key===error.column):form.elements.namedItem(error.field);
      const visible=control?._display||(control?.type==='hidden'?null:control);if(visible){visible.setAttribute('aria-invalid','true');visible.classList.add('invalid-control');holder=visible.closest('label')||holder}
      else wrapper.classList.add('field-error');
      const message=document.createElement('small');message.className='field-error-message';message.textContent=error.message;holder.append(message);
      if(!form.querySelector('[data-first-error]')&&visible){visible.dataset.firstError='true'}
    }
    function enhance(){
      form.querySelectorAll('input').forEach(input=>{
        if(input.dataset.enhanced||input.closest('.jalali-control')||input.dataset.displayFor)return;
        if(input.type==='date'){
          input.dataset.enhanced='date';input.dataset.catalogValue='date';const display=document.createElement('input'),open=document.createElement('button'),wrap=document.createElement('span');
          wrap.className='jalali-control';display.type='text';display.readOnly=true;display.placeholder='انتخاب تاریخ شمسی';display.value=dateLabel(input.value);display.setAttribute('aria-haspopup','dialog');
          open.type='button';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M5 5h14v15H5z M5 10h14 M9 3v4 M15 3v4 M9 14h2 M14 14h2 M9 17h2');svg.append(path);open.append(svg);open.setAttribute('aria-label','باز کردن تقویم شمسی');input.type='hidden';input.after(wrap);wrap.append(display,open);input._display=display;
          display.addEventListener('click',()=>calendar(input,display));open.addEventListener('click',()=>calendar(input,display));display.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();calendar(input,display)}});
        }else if(input.hasAttribute('data-money-input')||input.type==='number'&&amounts.has(input.dataset.key||input.name)||input.placeholder.includes('€850')){
          input.dataset.enhanced='money';input.dataset.catalogValue='money';const display=document.createElement('input');display.type='text';display.inputMode='decimal';display.dir='ltr';display.value=grouped(input.value);display.placeholder=input.placeholder||'0';display.dataset.displayFor='amount';input.type='hidden';input.after(display);input._display=display;
          display.addEventListener('input',()=>{
            const raw=digits(display.value),caret=display.selectionStart,oldLength=display.value.length;input.value=raw;display.value=grouped(raw);
            try{display.setSelectionRange(caret+display.value.length-oldLength,caret+display.value.length-oldLength)}catch{}
            emit(input);
          });
        }
      });
    }
    function displays(){form.querySelectorAll('input[data-enhanced]').forEach(input=>{const display=input._display;if(!display)return;display.value=input.dataset.enhanced==='date'?dateLabel(input.value):grouped(input.value);display.readOnly=input.dataset.enhanced==='date'||input.readOnly;display.disabled=input.disabled})}
    function citySelection(select){const option=select.selectedOptions[0];return cities.find(c=>c.id===option?.dataset.cityId)}
    function routeChanged(select){
      const city=citySelection(select),name=select.name,origin=name==='origin',airport=form.elements.namedItem(origin?'origin_airport':'destination_airport');
      if(airport&&name!=='city'){
        airport.replaceChildren(new Option(city?.airport?'انتخاب کد فرودگاه…':'کد فرودگاه برای این شهر ثبت نشده',''));
        if(city?.airport){airport.add(new Option(`${city.airport} · ${city.title}`,city.airport));airport.value=city.airport}
      }
      if(city){
        const country=form.elements.namedItem(form.dataset.catalogKind==='tickets'?(origin?'origin_country':'destination_country'):'country');
        if(country&&!origin)country.value=city.country||'';
        if(country&&origin&&form.dataset.catalogKind==='tickets')country.value=city.country||'';
        const zone=form.elements.namedItem(origin?'origin_timezone':'destination_timezone');if(zone&&city.timezone)zone.value=city.timezone;
        if(form.dataset.catalogKind==='hotels'&&name==='city'){const destination=form.elements.namedItem('destination');if(destination)destination.value=city.id}
        if(form.dataset.catalogKind==='hotels'&&name==='destination'){const cityInput=form.elements.namedItem('city');if(cityInput)cityInput.value=city.title;const province=form.elements.namedItem('province');if(province&&city.province)province.value=city.province}
      }
    }
    form.querySelectorAll('[data-city-picker]').forEach(select=>select.addEventListener('change',()=>routeChanged(select)));
    form.addEventListener('input',event=>{const control=event.target,display=control._display||control;display.classList.remove('invalid-control');display.removeAttribute('aria-invalid');control.closest('[data-field]')?.classList.remove('field-error');control.closest('label')?.querySelector('.field-error-message')?.remove();if(!form.querySelector('.field-error-message'))feedback.hidden=true;queueMicrotask(displays)});
    form.addEventListener('change',()=>queueMicrotask(displays));
    new MutationObserver(enhance).observe(form,{childList:true,subtree:true});enhance();queueMicrotask(displays);document.addEventListener('DOMContentLoaded',displays,{once:true});
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(form.dataset.saving)return;clearErrors();form.querySelectorAll('[data-first-error]').forEach(e=>delete e.dataset.firstError);
      const errors=[];
      form.querySelectorAll('input,select,textarea').forEach(input=>{
        if(input.disabled||!input.name&&!input.dataset.key)return;
        const required=input.required,invalid=input.dataset.enhanced==='money'&&input.hasAttribute('data-money-input')&&input.value&&!/^\d+$/.test(input.value);
        if((required&&!input.value)||invalid||!input.checkValidity()){
          const wrapper=input.closest('[data-field]');if(!wrapper)return;
          const repeated=input.closest('.repeat-row');errors.push({field:wrapper.dataset.field,row:repeated?[...repeated.parentElement.children].indexOf(repeated):null,column:input.dataset.key,message:invalid?'مبلغ را به صورت عدد صحیح وارد کنید.':input.validationMessage||'این فیلد را تکمیل کنید.'});
        }
      });
      if(errors.length){errors.forEach(mark);notify('فیلدهای مشخص‌شده را اصلاح کنید؛ اطلاعات فرم حفظ شده است.');focusError();return}
      form.dataset.saving='true';form.setAttribute('aria-busy','true');const submit=form.querySelector('button[aria-label="ذخیره محتوا"],button.primary:not([type=button])');if(submit)submit.disabled=true;
      try{
        const response=await fetch(form.action,{method:'POST',body:new FormData(form),headers:{Accept:'application/json'},credentials:'same-origin'});
        if(response.redirected&&new URL(response.url).pathname==='/admin/login'){notify('نشست پایان یافته؛ اطلاعات فرم حفظ شده است. در برگه دیگری وارد پنل شوید و دوباره ذخیره کنید.');return}
        if(response.ok&&response.redirected&&new URL(response.url).pathname.startsWith('/admin/')){location.assign(response.url);return}
        const json=response.headers.get('content-type')?.includes('application/json')?await response.json():{};
        if(!response.ok){(json.errors||[]).forEach(mark);notify(json.detail||'ذخیره انجام نشد؛ اطلاعات شما حفظ شده است.');focusError();return}
        const destination=new URL(json.redirect,location.origin);if(destination.origin!==location.origin||!destination.pathname.startsWith('/admin/catalog/'))throw new Error();
        location.assign(destination.href);
      }catch{notify('ارتباط با سرور برقرار نشد؛ اطلاعات فرم حفظ شده است. دوباره ذخیره را بزنید.')}
      finally{delete form.dataset.saving;form.removeAttribute('aria-busy');if(submit)submit.disabled=false}
    });
  });
})();
