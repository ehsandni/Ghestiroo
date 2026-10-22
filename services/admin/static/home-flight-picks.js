(() => {
  const root = document.querySelector('[data-flight-picks-manager]');
  if (!root) return;
  const data = JSON.parse(document.querySelector('[data-flight-picks-bootstrap]').textContent);
  const form = root.querySelector('[data-flight-picks-form]'), list = root.querySelector('[data-flight-groups]'), feedback = root.querySelector('[data-flight-feedback]');
  const groupTemplate = document.querySelector('[data-flight-group-template]'), routeTemplate = document.querySelector('[data-flight-route-template]');
  const field = (node, name) => node.querySelector(`[data-field="${name}"]`);
  const routeField = (node, name) => node.querySelector(`[data-route-field="${name}"]`);
  const currencies = { IRT: 'تومان', USD: 'دلار', EUR: 'یورو' };
  let saving = false, dirty = false;
  function changed() { dirty = true; feedback.textContent = 'تغییرات ذخیره نشده‌اند.'; }
  function populate(select, options, current, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    [...new Set(options)].sort((a, b) => a.localeCompare(b, 'fa')).forEach(value => select.add(new Option(value, value)));
    if (current && !options.includes(current)) select.add(new Option(`${current} (ثبت‌شدهٔ قبلی)`, current));
    select.value = current || '';
  }
  function sync() { root.querySelector('[data-no-groups]').hidden = !!list.children.length; }
  function updateCurrencies(group, row) {
    const scope = field(group, 'scope').value, origin = field(group, 'origin').value, destination = routeField(row, 'destination').value;
    const current = routeField(row, 'currency').value;
    const available = [...new Set(data.choices.filter(item => item.scope === scope && item.origin === origin && item.destination === destination).map(item => item.currency).filter(value => currencies[value]))];
    const options = scope === 'domestic' ? ['IRT'] : available.length ? available : Object.keys(currencies);
    const select = routeField(row, 'currency'); select.replaceChildren(...options.map(value => new Option(currencies[value], value)));
    select.value = options.includes(current) ? current : options[0];
  }
  function updateDestinations(group, row, preserve = true) {
    const current = preserve ? routeField(row, 'destination').value : '';
    const options = data.choices.filter(item => item.scope === field(group, 'scope').value && item.origin === field(group, 'origin').value).map(item => item.destination);
    populate(routeField(row, 'destination'), options, current, 'انتخاب مقصد'); updateCurrencies(group, row);
  }
  function addRoute(group, value = {}) {
    const routes = group.querySelector('[data-flight-routes]');
    if (routes.children.length >= 4) { feedback.textContent = 'هر مبدأ حداکثر ۴ مقصد دارد.'; return; }
    const row = routeTemplate.content.firstElementChild.cloneNode(true);
    routeField(row, 'priority').value = value.priority || [1, 2, 3, 4].find(n => ![...routes.children].some(el => Number(routeField(el, 'priority').value) === n));
    routeField(row, 'destination').replaceChildren(new Option(value.destination || '', value.destination || ''));
    routeField(row, 'currency').value = value.currency || 'IRT';
    routes.append(row); updateDestinations(group, row);
    row.querySelector('[data-remove-route]').addEventListener('click', () => { row.remove(); changed(); });
    routeField(row, 'destination').addEventListener('change', () => updateCurrencies(group, row));
  }
  function photo(group) {
    const img = group.querySelector('[data-photo]'), upload = field(group, 'upload').files[0], image = field(group, 'image').value;
    if (img.dataset.blob) { URL.revokeObjectURL(img.dataset.blob); delete img.dataset.blob; }
    if (upload) { img.src = URL.createObjectURL(upload); img.dataset.blob = img.src; }
    else if (image) img.src = `/admin/files/${encodeURIComponent(image)}`;
    else img.removeAttribute('src');
    img.hidden = !upload && !image;
  }
  function addGroup(value = {}) {
    if (list.children.length >= 50) { feedback.textContent = 'حداکثر ۵۰ باکس قابل تعریف است.'; return; }
    const group = groupTemplate.content.firstElementChild.cloneNode(true);
    group.dataset.id = value.id || crypto.randomUUID().replaceAll('-', '');
    field(group, 'upload').name = `image_upload_${group.dataset.id}`;
    for (const name of ['scope', 'code', 'subtitle', 'footer']) field(group, name).value = value[name] ?? (name === 'scope' ? 'domestic' : '');
    const scope = field(group, 'scope').value;
    const positions = [...list.children].filter(el => field(el, 'scope').value === scope).map(el => Number(field(el, 'priority').value));
    field(group, 'priority').value = value.priority || Math.max(0, ...positions) + 1;
    field(group, 'enabled').checked = value.enabled !== false;
    populate(field(group, 'origin'), data.choices.filter(item => item.scope === scope).map(item => item.origin), value.origin, 'انتخاب مبدأ');
    data.images.forEach(item => field(group, 'image').add(new Option(item.name, item.id)));
    if (value.image && !data.images.some(item => item.id === value.image)) field(group, 'image').add(new Option('تصویر ثبت‌شده', value.image));
    field(group, 'image').value = value.image || '';
    const title = () => { group.querySelector('[data-group-title]').textContent = field(group, 'origin').value ? `پرواز از ${field(group, 'origin').value}` : 'مبدأ جدید'; };
    title(); photo(group); list.append(group);
    (value.routes || [{}]).forEach(route => addRoute(group, route));
    group.querySelector('[data-add-route]').addEventListener('click', () => { addRoute(group); changed(); });
    group.querySelector('[data-remove-group]').addEventListener('click', () => { const image = group.querySelector('[data-photo]'); if (image.dataset.blob) URL.revokeObjectURL(image.dataset.blob); group.remove(); sync(); changed(); });
    field(group, 'origin').addEventListener('change', () => { title(); group.querySelectorAll('[data-flight-route]').forEach(row => updateDestinations(group, row, false)); });
    field(group, 'scope').addEventListener('change', () => { populate(field(group, 'origin'), data.choices.filter(item => item.scope === field(group, 'scope').value).map(item => item.origin), '', 'انتخاب مبدأ'); title(); group.querySelectorAll('[data-flight-route]').forEach(row => updateDestinations(group, row, false)); });
    field(group, 'image').addEventListener('change', () => { field(group, 'upload').value = ''; photo(group); });
    field(group, 'upload').addEventListener('change', () => photo(group));
    sync(); return group;
  }
  data.settings.groups.forEach(addGroup); sync();
  root.querySelector('[data-add-group]').addEventListener('click', () => { const group = addGroup(); if (group) { field(group, 'origin').focus(); changed(); } });
  form.addEventListener('input', changed); form.addEventListener('change', changed);
  window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (saving || !form.reportValidity()) return;
    const groups = [...list.children].map(group => ({ id: group.dataset.id, scope: field(group, 'scope').value, origin: field(group, 'origin').value, priority: Number(field(group, 'priority').value), code: field(group, 'code').value, subtitle: field(group, 'subtitle').value, image: field(group, 'image').value, footer: field(group, 'footer').value, enabled: field(group, 'enabled').checked,
      routes: [...group.querySelectorAll('[data-flight-route]')].map(row => ({ destination: routeField(row, 'destination').value, priority: Number(routeField(row, 'priority').value), currency: routeField(row, 'currency').value })) }));
    form.elements.namedItem('settings').value = JSON.stringify({ groups });
    const body = new FormData(form), button = form.querySelector('[type=submit]');
    for (const [key, value] of [...body.entries()]) if (value instanceof File && !value.name) body.delete(key);
    if ([...body.values()].filter(value => value instanceof File && value.name).length > 20) { feedback.textContent = 'در هر ذخیره حداکثر ۲۰ تصویر جدید بارگذاری کنید.'; return; }
    const controls = [...form.querySelectorAll('input, select, button'), root.querySelector('[data-add-group]')];
    saving = true; controls.forEach(control => control.disabled = true); feedback.textContent = 'در حال ذخیره…';
    try {
      const response = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' } });
      const result = await response.json(); if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'ذخیره انجام نشد.');
      form.elements.namedItem('version').value = result.settings.version;
      result.settings.groups.forEach(value => { const group = [...list.children].find(el => el.dataset.id === value.id); if (!group) return; const select = field(group, 'image'); if (value.image && ![...select.options].some(option => option.value === value.image)) select.add(new Option('تصویر بارگذاری‌شده', value.image)); select.value = value.image; field(group, 'upload').value = ''; photo(group); });
      dirty = false; feedback.textContent = result.detail;
    } catch (error) { feedback.textContent = `${error.message} تغییرات فرم حفظ شده است.`; }
    finally { saving = false; controls.forEach(control => control.disabled = false); button.disabled = false; }
  });
})();
