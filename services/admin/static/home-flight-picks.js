(() => {
  document.querySelectorAll('[data-flight-picks-manager]').forEach(root => {
    const data = JSON.parse(root.querySelector('[data-flight-picks-bootstrap]').textContent);
    const form = root.querySelector('[data-flight-picks-form]');
    const list = root.querySelector('[data-flight-groups]');
    const feedback = root.querySelector('[data-flight-feedback]');
    const builderHint = root.querySelector('[data-builder-hint]');
    const field = (node, name) => node.querySelector('[data-field="' + name + '"]');
    const routeField = (node, name) => node.querySelector('[data-route-field="' + name + '"]');
    const draft = name => root.querySelector('[data-new="' + name + '"]');
    const rows = group => [...group.querySelector('[data-flight-routes]').children];
    const groups = scope => [...list.children].filter(group => !scope || group.dataset.scope === scope);
    const currencies = { IRT: 'تومان', USD: 'دلار', EUR: 'یورو' };
    const normalize = value => value.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c\u200d]+/g, '').toLocaleLowerCase();
    const same = (a, b) => normalize(a) === normalize(b);
    const number = value => value.toLocaleString('fa-IR');
    const choices = (scope, origin, destination) => data.choices.filter(item => item.scope === scope
      && (!origin || same(item.origin, origin)) && (!destination || same(item.destination, destination)));
    const findGroup = (scope, origin) => groups(scope).find(group => same(group.dataset.origin, origin));
    const fareKey = (scope, origin, destination, currency) => JSON.stringify([scope, normalize(origin), normalize(destination), currency]);
    let dirty = false, saving = false, quoteRevision = 0;
    const quotes = new Map(), quoteStates = new Map();

    function changed() {
      dirty = true;
      feedback.dataset.error = 'false';
      feedback.textContent = 'تغییرات ذخیره نشده‌اند؛ برای اعمال در سایت، ذخیره کن.';
    }
    function populate(select, values, current, placeholder) {
      const unique = new Map();
      values.filter(Boolean).forEach(value => { if (!unique.has(normalize(value))) unique.set(normalize(value), value); });
      if (current) unique.set(normalize(current), current);
      select.replaceChildren(new Option(placeholder, ''));
      [...unique.values()].sort((a, b) => a.localeCompare(b, 'fa')).forEach(value => select.add(new Option(value, value)));
      select.value = current || '';
    }
    function setCurrency(select, scope, origin, destination, current = '') {
      const available = new Set(choices(scope, origin, destination).map(item => item.currency));
      const options = scope === 'domestic' ? ['IRT'] : Object.keys(currencies).filter(value => available.has(value));
      if (current && currencies[current] && !options.includes(current)) options.push(current);
      if (!options.length) options.push('IRT');
      select.replaceChildren(...options.map(value => new Option(currencies[value], value)));
      select.value = options.includes(current) ? current : options[0];
      select.closest('label').hidden = options.length === 1;
    }
    function updateBuilder(resetOrigin = false, resetDestination = false) {
      const scope = draft('scope').value;
      const origin = resetOrigin ? '' : draft('origin').value;
      populate(draft('origin'), choices(scope).map(item => item.origin), origin, 'انتخاب مبدأ');
      const group = findGroup(scope, origin);
      const selected = group ? rows(group).map(row => routeField(row, 'destination').value) : [];
      const options = choices(scope, origin).filter(item => origin && !selected.some(value => same(value, item.destination))).map(item => item.destination);
      const destination = resetDestination ? '' : draft('destination').value;
      populate(draft('destination'), options, options.some(value => same(value, destination)) ? destination : '', 'انتخاب مقصد');
      draft('origin').disabled = saving || !choices(scope).length;
      draft('destination').disabled = saving || !origin || !options.length || !!group && rows(group).length >= 4;
      const currencyKey = JSON.stringify([scope, origin, draft('destination').value]);
      const currentCurrency = draft('currency').dataset.route === currencyKey ? draft('currency').value : '';
      setCurrency(draft('currency'), scope, origin, draft('destination').value, currentCurrency);
      draft('currency').dataset.route = currencyKey;
      root.querySelector('[data-new-currency]').hidden ||= !draft('destination').value;
      root.querySelector('[data-add-route]').disabled = saving || !origin || !draft('destination').value
        || !!group && rows(group).length >= 4 || !group && list.children.length >= 50;
      builderHint.textContent = !choices(scope).length ? 'در این محدوده بلیط منتشرشده‌ای ندارید؛ ابتدا بلیط را در بخش مربوط ثبت و منتشر کنید.'
        : group && rows(group).length >= 4 ? 'این مبدأ ۴ مقصد دارد؛ برای افزودن مقصد جدید، یکی را حذف کن.'
        : origin && !options.length ? 'همهٔ مقصدهای ثبت‌شدهٔ این مبدأ اضافه شده‌اند.'
        : !group && list.children.length >= 50 ? 'حداکثر ۵۰ باکس قابل تعریف است.'
        : 'فقط مسیر را انتخاب کن؛ قیمت، تاریخ و بلیط به‌صورت خودکار تعیین می‌شوند.';
    }
    function routeOptions(group) {
      const selected = rows(group).map(row => routeField(row, 'destination').value);
      rows(group).forEach(row => {
        const current = routeField(row, 'destination').value;
        const available = choices(group.dataset.scope, group.dataset.origin).filter(item => same(item.destination, current)
          || !selected.some(value => same(value, item.destination))).map(item => item.destination);
        populate(routeField(row, 'destination'), available, current, 'انتخاب مقصد');
      });
    }
    function showFare(group, row) {
      const scope = group.dataset.scope, destination = routeField(row, 'destination').value, currency = routeField(row, 'currency').value;
      const key = fareKey(scope, group.dataset.origin, destination, currency);
      const quote = quotes.get(key), target = row.querySelector('[data-route-fare]');
      target.textContent = quote?.amount ? 'آخرین قیمت خوانده‌شده: ' + number(quote.amount) + ' ' + currencies[currency]
        : quote ? 'فعلاً بلیط قابل خرید ندارد؛ با موجود شدن، قیمت خودکار نمایش داده می‌شود.'
        : quoteStates.get(scope) === 'failed' ? 'دریافت پیش‌نمایش قیمت ممکن نشد؛ تنظیمات مسیر حفظ شده است.'
        : 'واحد: ' + currencies[currency] + ' · قیمت از بلیط‌ها، پس از ذخیره';
    }
    async function loadFares() {
      const revision = ++quoteRevision;
      const scopes = [...new Set(groups().filter(group => field(group, 'enabled').checked).map(group => group.dataset.scope))];
      await Promise.all(scopes.map(async scope => {
        try {
          const response = await fetch('/api/home/' + data.service + '-picks?scope=' + scope,
            { cache: 'no-store', signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw new Error('unavailable');
          const result = await response.json();
          if (!Array.isArray(result.groups)) throw new Error('invalid');
          if (revision !== quoteRevision) return;
          quoteStates.set(scope, 'loaded');
          result.groups.forEach(group => group.routes.forEach(route => {
            quotes.set(fareKey(scope, group.origin, route.destination, route.currency), route);
          }));
        } catch {
          if (revision === quoteRevision) quoteStates.set(scope, 'failed');
        }
      }));
      if (revision === quoteRevision) groups().forEach(group => rows(group).forEach(row => showFare(group, row)));
    }
    function sync() {
      root.querySelector('[data-no-groups]').hidden = !!list.children.length;
      ['domestic', 'international'].forEach(scope => {
        groups(scope).forEach((group, index, siblings) => {
          group.dataset.priority = index + 1;
          group.querySelector('[data-group-position]').textContent = number(index + 1);
          group.querySelector('[data-move-group="up"]').disabled = saving || index === 0;
          group.querySelector('[data-move-group="down"]').disabled = saving || index === siblings.length - 1;
          group.querySelector('[data-another-route]').disabled = saving || rows(group).length >= 4;
          rows(group).forEach((row, position, routes) => {
            row.dataset.priority = position + 1;
            row.querySelector('[data-route-position]').textContent = number(position + 1);
            row.querySelector('[data-move-route="up"]').disabled = saving || position === 0;
            row.querySelector('[data-move-route="down"]').disabled = saving || position === routes.length - 1;
            showFare(group, row);
          });
          routeOptions(group);
        });
      });
      updateBuilder();
    }
    function move(node, siblings, direction) {
      const index = siblings.indexOf(node), adjacent = siblings[index + (direction === 'up' ? -1 : 1)];
      if (!adjacent) return;
      if (direction === 'up') adjacent.before(node); else adjacent.after(node);
      sync(); changed();
    }
    function photo(group) {
      const img = group.querySelector('[data-photo]'), upload = field(group, 'upload').files[0], image = field(group, 'image').value;
      if (img.dataset.blob) { URL.revokeObjectURL(img.dataset.blob); delete img.dataset.blob; }
      if (upload) { img.src = URL.createObjectURL(upload); img.dataset.blob = img.src; }
      else if (image) img.src = '/admin/files/' + encodeURIComponent(image);
      else img.removeAttribute('src');
      img.hidden = !upload && !image;
    }
    function removeGroup(group) {
      const img = group.querySelector('[data-photo]');
      if (img.dataset.blob) URL.revokeObjectURL(img.dataset.blob);
      group.remove();
    }
    function addRoute(group, value) {
      const row = root.querySelector('[data-flight-route-template]').content.firstElementChild.cloneNode(true);
      routeField(row, 'destination').add(new Option(value.destination, value.destination));
      routeField(row, 'destination').value = value.destination;
      setCurrency(routeField(row, 'currency'), group.dataset.scope, group.dataset.origin, value.destination, value.currency);
      group.querySelector('[data-flight-routes]').append(row);
      row.querySelector('[data-remove-route]').addEventListener('click', () => {
        row.remove();
        if (!rows(group).length) removeGroup(group);
        sync(); changed();
      });
      row.querySelectorAll('[data-move-route]').forEach(button => button.addEventListener('click', () => {
        move(row, rows(group), button.dataset.moveRoute);
        button.focus();
      }));
      routeField(row, 'destination').addEventListener('change', () => {
        setCurrency(routeField(row, 'currency'), group.dataset.scope, group.dataset.origin, routeField(row, 'destination').value);
        sync();
      });
      routeField(row, 'currency').addEventListener('change', () => showFare(group, row));
      return row;
    }
    function addGroup(value) {
      const group = root.querySelector('[data-flight-group-template]').content.firstElementChild.cloneNode(true);
      // getRandomValues also works on the owner's HTTP LAN address.
      group.dataset.id = value.id || [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
      group.dataset.scope = value.scope;
      group.dataset.origin = value.origin;
      group.querySelector('[data-group-title]').textContent = data.label + ' از ' + value.origin;
      group.querySelector('[data-group-scope]').textContent = value.scope === 'domestic' ? 'داخلی' : 'خارجی';
      field(group, 'upload').name = 'image_upload_' + group.dataset.id;
      for (const name of ['code', 'subtitle', 'footer']) field(group, name).value = value[name] || '';
      field(group, 'enabled').checked = value.enabled !== false;
      data.images.forEach(item => field(group, 'image').add(new Option(item.name, item.id)));
      if (value.image && !data.images.some(item => item.id === value.image)) field(group, 'image').add(new Option('تصویر ثبت‌شده', value.image));
      field(group, 'image').value = value.image || '';
      photo(group);
      const sameScope = groups(value.scope);
      if (sameScope.length) sameScope.at(-1).after(group); else list.append(group);
      [...(value.routes || [])].sort((a, b) => a.priority - b.priority).forEach(route => addRoute(group, route));
      group.querySelectorAll('[data-move-group]').forEach(button => button.addEventListener('click', () => {
        move(group, groups(group.dataset.scope), button.dataset.moveGroup);
        button.focus();
      }));
      group.querySelector('[data-remove-group]').addEventListener('click', () => { removeGroup(group); sync(); changed(); });
      group.querySelector('[data-another-route]').addEventListener('click', () => {
        draft('scope').value = group.dataset.scope;
        updateBuilder(true, true);
        draft('origin').value = group.dataset.origin;
        updateBuilder(false, true);
        draft('destination').focus();
      });
      field(group, 'code').addEventListener('input', event => { event.target.value = event.target.value.replace(/[^a-z]/gi, '').toUpperCase(); });
      field(group, 'image').addEventListener('change', () => { field(group, 'upload').value = ''; photo(group); });
      field(group, 'upload').addEventListener('change', () => photo(group));
      return group;
    }

    [...data.settings.groups].sort((a, b) => a.scope.localeCompare(b.scope) || a.priority - b.priority).forEach(addGroup);
    if (!choices(draft('scope').value).length && data.choices.length) draft('scope').value = data.choices[0].scope;
    sync(); loadFares();
    draft('scope').addEventListener('change', () => updateBuilder(true, true));
    draft('origin').addEventListener('change', () => updateBuilder(false, true));
    draft('destination').addEventListener('change', () => updateBuilder());
    root.querySelector('[data-add-route]').addEventListener('click', () => {
      const scope = draft('scope').value, origin = draft('origin').value, destination = draft('destination').value, currency = draft('currency').value;
      if (saving || !origin || !destination) return;
      let group = findGroup(scope, origin);
      if (group && (rows(group).length >= 4 || rows(group).some(row => same(routeField(row, 'destination').value, destination)))
        || !group && list.children.length >= 50) return;
      if (!group) group = addGroup({ scope, origin });
      const row = addRoute(group, { destination, currency });
      draft('destination').value = '';
      sync(); changed();
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      routeField(row, 'destination').focus();
    });
    form.addEventListener('input', changed);
    form.addEventListener('change', changed);
    form.addEventListener('invalid', event => {
      const details = event.target.closest('details');
      if (details) details.open = true;
    }, true);
    window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving || !form.reportValidity()) return;
      const payload = groups().map(group => ({
        id: group.dataset.id, scope: group.dataset.scope, origin: group.dataset.origin, priority: Number(group.dataset.priority),
        code: field(group, 'code').value, subtitle: field(group, 'subtitle').value, image: field(group, 'image').value,
        footer: field(group, 'footer').value, enabled: field(group, 'enabled').checked,
        routes: rows(group).map(row => ({ destination: routeField(row, 'destination').value,
          priority: Number(row.dataset.priority), currency: routeField(row, 'currency').value })),
      }));
      form.elements.namedItem('settings').value = JSON.stringify({ groups: payload });
      const body = new FormData(form);
      for (const [key, value] of [...body.entries()]) if (value instanceof File && !value.name) body.delete(key);
      if ([...body.values()].filter(value => value instanceof File && value.name).length > 20) {
        feedback.textContent = 'در هر ذخیره حداکثر ۲۰ تصویر جدید بارگذاری کنید.'; feedback.dataset.error = 'true'; return;
      }
      const controls = [...root.querySelectorAll('input, select, button')].map(control => [control, control.disabled]);
      saving = true;
      controls.forEach(([control]) => { control.disabled = true; });
      feedback.textContent = 'در حال ذخیره…';
      feedback.dataset.error = 'false';
      try {
        const response = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' } });
        const result = await response.json();
        if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'ذخیره انجام نشد.');
        form.elements.namedItem('version').value = result.settings.version;
        result.settings.groups.forEach(value => {
          const group = groups().find(item => item.dataset.id === value.id);
          if (!group) return;
          const select = field(group, 'image');
          if (value.image && ![...select.options].some(option => option.value === value.image)) select.add(new Option('تصویر بارگذاری‌شده', value.image));
          select.value = value.image;
          field(group, 'upload').value = '';
          photo(group);
        });
        dirty = false;
        feedback.textContent = result.detail;
        quotes.clear(); quoteStates.clear(); loadFares();
      } catch (error) {
        feedback.textContent = error.message + ' تغییرات فرم حفظ شده است.';
        feedback.dataset.error = 'true';
      } finally {
        saving = false;
        controls.forEach(([control, disabled]) => { control.disabled = disabled; });
        sync();
      }
    });
  });
})();
