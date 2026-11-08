/* Scoped catalog editing only. No persistence, HTML injection or finance-rule changes. */
document.querySelectorAll('[data-travel-editor]').forEach(form => {
  const kind = form.dataset.travelEditor;
  const relations = JSON.parse(document.querySelector('[data-editor-relations]')?.textContent || '{}');
  form.addEventListener('company:metadata', event => { Object.assign(relations, event.detail); render(); });
  const sections = [...form.querySelectorAll('[data-editor-section]')];
  const previews = [...form.querySelectorAll('[data-editor-preview]')];
  const number = new Intl.NumberFormat('fa-IR');
  const field = name => form.elements.namedItem(name);
  const value = name => {
    const input = field(name);
    if (!input || input.disabled || input.type === 'file') return '';
    return input.type === 'checkbox' ? input.checked : input.value;
  };
  const text = (root, key, content) => {
    const el = root.querySelector(`[data-preview-${key}]`);
    if (el) el.textContent = content ?? '';
  };
  const show = (root, key, visible) => root.querySelector(`[data-preview-${key}]`)?.toggleAttribute('hidden', !visible);
  const relation = name => relations[value(name)] || {};
  const choice = name => field(name)?.selectedOptions?.[0]?.textContent.trim() || value(name) || '';
  const currency = () => kind === 'trains' ? 'IRT' : value('currency');
  const money = (amount,unit=currency()) => Number.isSafeInteger(Number(amount)) && amount !== '' && amount !== null && amount !== undefined
    ? `${number.format(Number(amount))} ${{IRT:'تومان', USD:'دلار', EUR:'یورو', TRY:'لیر'}[unit] || unit}` : '—';
  const day = input => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(input || '')) return input || 'تاریخ تعیین نشده';
    const d = new Date(input.slice(0, 10) + 'T12:00:00Z');
    return Number.isNaN(d.getTime()) ? 'تاریخ نامعتبر' : new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium', timeZone:'UTC'}).format(d);
  };
  const local = (input, zone, mode) => {
    if (!input) return mode === 'time' ? '—' : 'تاریخ تعیین نشده';
    try { return new Intl.DateTimeFormat('fa-IR', {...(mode === 'time' ? {hour:'2-digit', minute:'2-digit', hourCycle:'h23'} : {dateStyle:'medium'}), timeZone:zone || 'Asia/Tehran'}).format(new Date(input)); }
    catch { return 'زمان نامعتبر'; }
  };
  const rows = name => { try { const result = JSON.parse(value(name) || '[]'); return Array.isArray(result) ? result : []; } catch { return []; } };
  const mediaUrl = id => /^[a-zA-Z0-9-]{1,80}$/.test(id || '') ? `/admin/files/${id}?w=96` : '';
  const savedImage = form.querySelector('[data-field="image"] a')?.getAttribute('href') || '';
  let uploadUrl = '', uploadRevision = 0, quoteState = null, quotePending = false, timer, request, revision = 0;
  function setImage(root, key, src, alt = '') {
    const img = root.querySelector(`[data-preview-${key}]`);
    if (!img) return;
    img.alt = alt;
    if (img.dataset.source !== src) {
      img.dataset.source = src;
      delete img.dataset.failed;
      if (src) img.src = src; else img.removeAttribute('src');
      img.hidden = !src;
      img.onerror = () => { img.hidden = true; img.dataset.failed = 'true'; if (key === 'photo' || key === 'logo') show(root, key + '-placeholder', true); };
    }
  }
  function sectionFields(section) {
    return [...section.querySelectorAll('[data-field], [data-bus-field]')].filter(wrapper => !wrapper.hidden);
  }
  function label(wrapper) {
    const original = wrapper.querySelector('legend,label');
    if (!original) return '';
    const copy = original.cloneNode(true);
    copy.querySelectorAll('input,textarea,select,small,button,.required,.file-field').forEach(el => el.remove());
    return copy.textContent.trim();
  }
  const privateKeys = new Set(['internal_note','price_source','inventory_source','external_id','status','sort_order','featured','policy','confirmed','tariff_confirmed','capacity_known']);
  function details(preview) {
    const section = preview.closest('[data-editor-section]');
    const key = section.dataset.editorSection;
    const internal = key === 'publish';
    const extra = key === 'extra';
    text(preview, 'hint', internal ? 'تنظیمات این بخش روی انتشار و ترتیب نمایش اثر دارند؛ اطلاعات داخلی روی کارت مشتری نوشته نمی‌شوند.'
      : extra ? 'نمایش عمومی این فیلدها تابع تنظیمات «ساختار اطلاعات» است؛ این پیش‌نمایش آن‌ها را عمومی فرض نمی‌کند.'
      : kind === 'destinations' ? 'پیش‌نمایش محتوای مقصد و تصویر آن؛ مقصد در تورها و هتل‌های مرتبط استفاده می‌شود.'
      : kind === 'hotels' ? 'مشخصات اتاق، نرخ و شرایط اقامت را اینجا مرور کنید.'
      : kind === 'tickets' && value('transport') !== 'flight' ? 'این فرم عمومی قدیمی است. برای نمایش بلیط در صفحه اختصاصی قطار یا اتوبوس، از فرم تخصصی همان خدمت استفاده کنید.'
      : 'نام شرکت، مسیر، زمان و قیمت را در جایگاه کارت ببینید؛ توضیحات و قوانین در بخش جزئیات قرار می‌گیرند.');
    const dl = preview.querySelector('[data-preview-detail-fields]');
    dl.replaceChildren();
    if (!internal && !extra) for (const wrapper of sectionFields(section)) {
      const name = wrapper.dataset.field || wrapper.dataset.busField;
      if (name==='dated_rates' || wrapper.closest('[data-tour-manual-rooms][hidden]') || privateKeys.has(name) || ['file','files'].includes(wrapper.querySelector('input')?.type)) continue;
      const repeat = wrapper.querySelector('[data-repeat]');
      const checks = wrapper.querySelectorAll('input[type="checkbox"]');
      let shown = '';
      if (repeat) {
        const columns = JSON.parse(repeat.dataset.fields);
        const rules = JSON.parse(repeat.dataset.columnRules || '{}');
        const active = key => Object.entries(rules[key] || {}).every(([field, choices]) => choices.includes(value(field)));
        const display = (entry, type) => type === 'number' && entry !== '' ? number.format(Number(entry)) : type === 'money' ? String(entry).replace(/\d+/g, n => n.replace(/\B(?=(\d{3})+(?!\d))/g,'٬')) : type === 'date' ? day(entry) : type === 'availability' ? ({available:'قابل درخواست',on_request:'نیازمند استعلام',sold_out:'تکمیل ظرفیت',closed:'بسته'})[entry] || entry : entry;
        shown = rows(name).slice(0, 3).map((row, index) => `${number.format(index+1)}. ` + columns.filter(([k]) => active(k) && !['external_id','price_set_id'].includes(k) && row[k] !== '' && row[k] !== undefined).map(([k, title, type]) => `${title}: ${display(row[k], type)}`).join(' · ')).join('\n');
        if (rows(name).length > 3) shown += `\nو ${number.format(rows(name).length - 3)} ردیف دیگر`;
      } else if (checks.length > 1 || name === 'hotels') {
        shown = [...checks].filter(c => c.checked).map(c => relations[c.value]?.title || c.value).join('، ');
      } else if (field(name)?.type === 'checkbox') shown = value(name) ? 'بله' : 'خیر';
      else if (field(name)?.tagName === 'SELECT') shown = value(name) ? choice(name) : '';
      else shown = field(name)?.hasAttribute('data-money-input') && value(name) !== '' ? number.format(Number(value(name))) : value(name);
      if (shown === '' || shown === undefined) continue;
      const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label(wrapper); dd.textContent = String(shown); div.append(dt, dd); dl.append(div);
    }
    text(preview, 'detail-title', 'مرور اطلاعات «' + (section.querySelector('h2')?.textContent || '') + '»');
    show(preview, 'detail', !!dl.children.length && (kind === 'hotels' || !['identity','carrier','route','location','pricing','media'].includes(key)));
  }
  function render() {
    form.querySelector("[data-dated-finance-preview]")?.toggleAttribute("hidden",value("price_mode")!=="dated");
    const rateSelect=field("preview_rate_id");
    if(rateSelect&&quoteState?.dated_rates){const selected=rateSelect.value;rateSelect.replaceChildren(new Option('بدون پیش‌نمایش',''),...quoteState.dated_rates.map(rate=>new Option(rate.label,rate.id)));rateSelect.value=[...rateSelect.options].some(o=>o.value===selected)?selected:'';}

    if (kind === 'tickets' && field('title')) {
      const manual = form.querySelector('[data-manual-title]').checked;
      field('title_mode').value = manual ? 'manual' : 'auto';
      field('title').readOnly = !manual;
      if (!manual) {
        const round = value('transport') === 'flight' && value('trip_type') === 'round-trip';
        const route = [value('origin').trim(), value('destination_text').trim()].filter(Boolean).join('–');
        const companies = [...new Set([relation('airline').title, round && relation('return_airline').title].filter(Boolean))].join(' و ');
        const dates = [value('departure') && day(value('departure')), round && value('return_date') && day(value('return_date'))].filter(Boolean).join(' تا ');
        field('title').value = [route, companies, dates, route && (round ? 'رفت‌وبرگشت' : 'یک‌طرفه')].filter(Boolean).join(' | ');
        field('title').placeholder = 'پس از تکمیل مشخصات مسیر، عنوان ساخته می‌شود';
      }
    }
    const transport = kind === 'trains' ? 'train' : kind === 'buses' ? 'bus' : value('transport');
    const travel = ['tickets','trains','buses'].includes(kind);
    const vehicle = relation('vehicle');
    const company = kind === 'trains' ? relations[vehicle.carrier] || {} : relation(kind === 'buses' ? 'company' : 'airline');
    const originRef = kind === 'buses' ? relation('origin') : relation('origin_station');
    const destRef = kind === 'buses' ? relation('destination') : relation('destination_station');
    const originCity = kind === 'buses' ? relations[originRef.city] || {} : originRef;
    const destCity = kind === 'buses' ? relations[destRef.city] || {} : destRef;
    const origin = kind === 'buses' ? originCity.title : kind === 'trains' ? originRef.city || originRef.title : value('origin');
    const destination = kind === 'buses' ? destCity.title : kind === 'trains' ? destRef.city || destRef.title : value('destination_text');
    const scope = kind === 'trains' ? 'داخلی' : ({domestic:'داخلی',international:'خارجی'}[value('scope')] || (kind === 'destinations' ? relation('country').title : 'محدوده تعیین نشده'));
    const picture = uploadUrl || savedImage;
    const roundTrip = kind === 'tickets' && transport === 'flight' && value('trip_type') === 'round-trip';
    const validity = value(kind === 'buses' ? 'price_until' : 'price_valid_until');
    const expired = validity && (kind === 'buses' ? new Date(validity).getTime() < Date.now() : validity < new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Tehran'}).format(new Date()));
    let quote = null;
    if (kind === 'tours' && value('price_mode') === 'installments' && !expired && value('price_basis') && value('price_source') && validity && Number(value('price')) > 0 && !field('currency')?.validationMessage && Number(value('down_payment')) > 0 && Number(value('monthly_payment')) > 0) {
      quote = {total:value('price'), down_payment:value('down_payment'), monthly_installment:value('monthly_payment'), months:12};
    } else if (kind === 'tickets' && transport === 'flight' && !expired && Number(value('price')) > 0 && Number(value('down_payment')) > 0 && Number(value('monthly_installment')) > 0 && !field('currency')?.validationMessage) {
      quote = {total:value('price'), down_payment:value('down_payment'), monthly_installment:value('monthly_installment'), months:Number(value('cash_price')) > 0 ? 6 : 12};
    } else if (['trains','buses'].includes(kind) || kind === 'tours' && ['configurable','dated'].includes(value('price_mode'))) quote = quoteState?.quote || null;
    if (kind === 'tours' && field('price')) field('price').readOnly = ['installments','configurable','dated'].includes(value('price_mode'));
    if (kind === 'tours' && value('price_mode') === 'configurable') field('price').value = quote?.total ?? '';
    const state = quoteState?.availability || value('availability');
    for (const preview of previews) {
      details(preview);
      preview.dataset.kind = kind;
      show(preview, 'card', kind !== 'hotels'); show(preview, 'hotel', kind === 'hotels');
      show(preview, 'cover', ['tours','destinations'].includes(kind));
      setImage(preview, 'photo', picture, value('alt') || value('title'));
      show(preview, 'photo-placeholder', !picture || preview.querySelector('[data-preview-photo]').dataset.failed);
      setImage(preview, 'logo', mediaUrl(company.image), company.title || '');
      show(preview, 'logo-placeholder', !company.image || preview.querySelector('[data-preview-logo]').dataset.failed); show(preview, 'logo-box', travel);
      text(preview, 'heading', travel ? company.title || 'شرکت انتخاب نشده' : value('title') || 'عنوان خدمت');
      text(preview, 'subtitle', kind === 'trains' ? [vehicle.title, vehicle.grade].filter(Boolean).join(' · ') : kind === 'buses' ? vehicle.title || '' : kind === 'tickets' ? [value('vehicle'),value('class')].filter(Boolean).join(' · ') : [relation('destination').title, relation('country').title].filter(Boolean).join('، '));
      text(preview, 'scope', scope); show(preview, 'route-block', travel);
      text(preview, 'leg-label', roundTrip ? 'پرواز رفت' : 'مسیر یک‌طرفه');
      text(preview, 'date', kind === 'buses' ? local(value('departure'),originCity.timezone,'date') : day(value('departure')));
      text(preview, 'time', kind === 'buses' ? local(value('departure'),originCity.timezone,'time') : value('time') || '—');
      text(preview, 'arrival', kind === 'buses' ? local(value('arrival'),destCity.timezone,'time') : value('arrival') || '—');
      text(preview, 'origin', origin || 'مبدأ'); text(preview, 'destination', destination || 'مقصد');
      text(preview, 'origin-code', kind === 'trains' || kind === 'buses' ? originRef.title : value('origin_airport') || value('origin_station') || value('origin_terminal'));
      text(preview, 'destination-code', kind === 'trains' || kind === 'buses' ? destRef.title : value('destination_airport') || value('destination_station') || value('destination_terminal'));
      text(preview, 'arrival-date', kind === 'buses' && value('arrival') ? local(value('arrival'),destCity.timezone,'date') : value('arrival_date') && value('arrival_date') !== value('departure') ? day(value('arrival_date')) : '');
      const duration = Number(value('duration_minutes') || quoteState?.duration_minutes);
      text(preview, 'duration', duration > 0 ? number.format(duration) + ' دقیقه' : 'مدت سفر');
      text(preview, 'stops', transport === 'flight' && value('stops') !== '' ? Number(value('stops')) ? `${number.format(Number(value('stops')))} توقف` : 'مستقیم' : transport === 'bus' ? 'سفر زمینی' : '');
      show(preview, 'return', roundTrip);
      text(preview, 'return-route', `${destination || 'مقصد'} ← ${origin || 'مبدأ'} · ${day(value('return_date'))}`);
      text(preview, 'return-info', [relation('return_airline').title || company.title, value('return_time'), value('return_arrival'), value('return_class'), value('return_flight_number')].filter(Boolean).join(' · '));
      setImage(preview, 'return-logo', mediaUrl((relation('return_airline').title ? relation('return_airline') : company).image), relation('return_airline').title || company.title || '');
      text(preview, 'summary', value('summary'));
      const facts = preview.querySelector('[data-preview-facts]'); facts.replaceChildren();
      let chips = [];
      if (kind === 'tours') {
        chips = [value('tour_rating') && `امتیاز تور: ${number.format(Number(value('tour_rating')))} ستاره`, value('duration') && `${number.format(Number(value('duration')))} روز`, value('nights') && `${number.format(Number(value('nights')))} شب`, value('hotel_stars') && `هتل ${choice('hotel_stars')}`, value('board') && choice('board'), value('origin') && `از ${value('origin')}`, rows('departures')[0]?.departure && `حرکت از ${day(rows('departures')[0].departure)}`, company.title];
        if(Number(value('flight_price'))>0)chips.push(`هزینه جداگانه پرواز: ${number.format(Number(value('flight_price')))} ${{IRT:'تومان',EUR:'یورو',USD:'دلار'}[value('flight_currency')]||''}`);
      } else if (travel) {
        chips = [value('flight_number') && `شماره پرواز ${value('flight_number')}`, kind === 'tickets' && value('luggage') !== '' && `${value('luggage')} کیلوگرم بار`, kind === 'trains' && vehicle.number && `شماره قطار ${vehicle.number}`, ({available:'قابل درخواست',on_request:'نیازمند استعلام',sold_out:'تکمیل ظرفیت',closed:'بسته'})[state]];
        if (['trains','buses'].includes(kind)) chips.push(quoteState?.ready && quoteState.capacity !== null && quoteState.capacity !== undefined ? `${number.format(quoteState.capacity)} جایگاه` : 'ظرفیت نیازمند تأیید');
      }
      chips.filter(Boolean).forEach(chip => { const span = document.createElement('span'); span.textContent = chip; facts.append(span); });
      show(preview, 'payment', kind !== 'destinations');
      text(preview, 'price-label', kind === 'tours' && value('price_mode') === 'configurable' ? 'پیشنهاد پایه ۱۲ماهه از (هر نفر)' : kind === 'tours' && value('price_mode') === 'dated' ? 'مبلغ نهایی اقساط انتخابی (هر نفر)' : kind === 'buses' ? 'جمع اقساط نرخ کامل یک صندلی' : kind === 'trains' ? 'جمع اقساط یک بزرگسال' : 'مبلغ کل برای هر نفر');
      text(preview, 'total', quotePending ? 'در حال بررسی…' : quote ? money(quote.total,quote.currency||currency()) : 'استعلام قیمت و اقساط');
      show(preview, 'down-row', !!quote); show(preview, 'monthly-row', !!quote);
      text(preview, 'down', quote ? money(quote.down_payment,quote.currency||currency()) : '—'); text(preview, 'monthly', quote ? money(quote.monthly_installment,quote.currency||currency()) : '—');
      text(preview, 'months', quote ? `هر یک از ${number.format(quote.months)} قسط` : 'هر قسط');
      text(preview, 'validity', quoteState?.message || (expired ? 'اعتبار قیمت گذشته است' : validity ? `اعتبار قیمت تا ${day(validity)}` : ''));
      text(preview, 'action', ({flight:'انتخاب پرواز',train:'انتخاب قطار',bus:'انتخاب سرویس'})[transport] || 'مشاهده تور');
      text(preview, 'hotel-title', value('title') || 'نام هتل'); text(preview, 'hotel-scope', scope);
      text(preview, 'hotel-city', value('city') || '—'); text(preview, 'hotel-stars', value('stars') ? number.format(Number(value('stars'))) : '—');
      text(preview, 'hotel-price', money(value('price'))); setImage(preview, 'hotel-photo', picture, value('alt'));
    }
    let step = 0;
    for (const section of sections) {
      section.hidden = !sectionFields(section).length;
      const link = form.querySelector(`.editor-nav a[href="#${section.id}"]`);
      link?.toggleAttribute('hidden', section.hidden);
      if (!section.hidden) {
        step++;
        section.querySelector('.editor-step').textContent = number.format(step);
        if (link) link.textContent = `${number.format(step)}. ${section.querySelector('h2').textContent}`;
      }
    }
  }
  async function refreshQuote() {
    if (!['trains','buses','tours'].includes(kind)) return;
    if (kind === 'tours' && !['configurable','dated'].includes(value('price_mode'))) { ++revision; request?.abort(); quoteState = null; quotePending = false; render(); return; }
    const current = ++revision;
    request?.abort(); request = new AbortController();
    quotePending = true; quoteState = null; render();
    const body = new URLSearchParams();
    for (const [key, entry] of new FormData(form)) if (typeof entry === 'string') body.append(key, entry);
    try {
      const response = await fetch(`/admin/editor/preview/${kind}`, {method:'POST',body,headers:{Accept:'application/json'},credentials:'same-origin',cache:'no-store',signal:request.signal});
      if (!response.ok || response.redirected) throw new Error();
      const next = await response.json();
      if (current === revision) quoteState = next;
    } catch (error) {
      if (current !== revision || error.name === 'AbortError') return;
      quoteState = {quote:null,message:'پیش‌نمایش قیمت دریافت نشد؛ ورودی‌های فرم حفظ شده‌اند.'};
    } finally { if (current === revision) { quotePending = false; render(); } }
  }
  function changed(event) {
    if(event.target.name==="default_months"&&field("preview_months"))field("preview_months").value="";
    if (event.target.type === 'file' && event.target.name === 'image') {
      const currentUpload = ++uploadRevision;
      const file = event.target.files[0];
      uploadUrl = '';
      if (file && ['image/png','image/jpeg','image/webp'].includes(file.type) && file.size <= 8*1024*1024) {
        const reader = new FileReader();
        reader.onload = () => { if (currentUpload === uploadRevision) { uploadUrl = String(reader.result); render(); } };
        reader.readAsDataURL(file);
      }
    }
    const preview = event.target.closest('[data-editor-section]')?.querySelector('[data-editor-preview]');
    if (preview && !preview.dataset.started) { preview.open = true; preview.dataset.started = 'true'; }
    if (['trains','buses','tours'].includes(kind)) {
      clearTimeout(timer); ++revision; request?.abort(); quoteState = null; quotePending = true;
      timer = setTimeout(refreshQuote, 400);
    }
    render();
  }
  form.addEventListener('input', changed); form.addEventListener('change', changed);
  // Capture the fieldset before removal detaches the clicked button, then read synchronized JSON.
  form.addEventListener('click', event => {
    const repeat = event.target.closest('[data-repeat]');
    if (repeat && event.target.closest('button')) setTimeout(() => changed({target:repeat}), 0);
  }, true);
  form.addEventListener('catalog:rows', () => queueMicrotask(render));
  render(); refreshQuote();
  window.addEventListener('pagehide', () => { ++uploadRevision; request?.abort(); clearTimeout(timer); });
});
