(() => {
  const form = document.querySelector('[data-geo-form]');
  if (!form) return;
  const data = JSON.parse(document.querySelector('[data-geo-data]').textContent);
  const country = form.elements.namedItem('country'), rank = form.elements.namedItem('sort_order');
  const id = form.elements.namedItem('id')?.value || '';
  const warning = form.querySelector('[data-priority-warning]'), insert = form.elements.namedItem('insert_priority');
  let occupied = '';
  function priority() {
    const rows = data.priorities.filter(row => row.id !== id && (!country || row.country === country.value));
    const conflict = rows.find(row => row.rank === Number(rank.value));
    warning.hidden = !conflict;
    if (occupied !== conflict?.id) insert.checked = false;
    occupied = conflict?.id || '';
    if (conflict) warning.querySelector('[data-priority-message]').textContent = `این اولویت برای «${conflict.title}» ثبت شده است${country ? '؛ در همین کشور' : ''}.`;
    if (!conflict) insert.checked = false;
  }
  rank.addEventListener('input', priority);
  form.querySelectorAll('[data-uppercase]').forEach(input => {
    input.addEventListener('input', () => {
      const caret = input.selectionStart;
      input.value = input.value.replace(/[a-z]/g, char => char.toUpperCase());
      input.setSelectionRange(caret, caret);
      input.setCustomValidity(input.validity.patternMismatch ? (input.name === 'flag' ? 'کد کشور باید دو حرف انگلیسی باشد.' : 'کد فرودگاه باید سه حرف انگلیسی باشد.') : '');
    });
  });
  const airport = form.querySelector('[data-airport-input]'), list = form.querySelector('[role=listbox]'), toggle = form.querySelector('[data-airport-toggle]');
  let active = -1;
  function airportOpen(open) {
    if (!list) return;
    list.hidden = !open; airport.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-expanded', String(open));
    if (!open) { active = -1; airport.removeAttribute('aria-activedescendant'); }
  }
  function airports(filter = '') {
    list.replaceChildren(); active = -1;
    const seen = new Set();
    data.airports.filter(row => row.country === country.value && (!filter || `${row.code} ${row.city}`.toLocaleLowerCase('fa').includes(filter.toLocaleLowerCase('fa')))).forEach((row, index) => {
      if (seen.has(row.code)) return; seen.add(row.code);
      const option = document.createElement('button'); option.type = 'button'; option.id = `airport-${index}`; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
      const code = document.createElement('bdi'), city = document.createElement('small'); code.textContent = row.code; city.textContent = row.city; option.append(code, city);
      option.addEventListener('click', () => { airport.value = row.code; airport.dispatchEvent(new Event('input', { bubbles: true })); airportOpen(false); airport.focus(); });
      list.append(option);
    });
    if (!list.children.length) { const empty = document.createElement('small'); empty.textContent = country.value ? 'کدی برای این کشور پیدا نشد؛ کد سه‌حرفی را بنویسید.' : 'ابتدا کشور را انتخاب کنید.'; list.append(empty); }
  }
  if (airport) {
    toggle.addEventListener('click', () => { const open = list.hidden; airports(); airportOpen(open); if (open) airport.focus(); });
    airport.addEventListener('input', () => { airports(airport.value); airportOpen(true); });
    airport.addEventListener('keydown', event => {
      if (event.key === 'Escape') { airportOpen(false); return; }
      if (event.key === 'Tab') { airportOpen(false); return; }
      const options = [...list.querySelectorAll('[role=option]')];
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault(); if (list.hidden) airports(); airportOpen(true);
        const choices = [...list.querySelectorAll('[role=option]')]; if (!choices.length) return;
        active = (active + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
        choices.forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
        airport.setAttribute('aria-activedescendant', choices[active].id); choices[active].scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter' && !list.hidden && active >= 0) { event.preventDefault(); options[active]?.click(); }
    });
    document.addEventListener('click', event => { if (!airport.closest('[data-field]').contains(event.target)) airportOpen(false); });
  }
  country?.addEventListener('change', () => {
    rank.value = String(Math.max(0, ...data.priorities.filter(row => row.id !== id && row.country === country.value).map(row => row.rank)) + 1);
    insert.checked = false; priority(); airport.value = ''; airport.setCustomValidity(''); airport.dispatchEvent(new Event('input', { bubbles: true })); airportOpen(false);
  });
  priority();
  form.querySelectorAll('[data-geo-upload]').forEach(wrapper => {
    const input = wrapper.querySelector('[data-upload-input]'), preview = wrapper.querySelector('.geo-upload-preview');
    const image = preview.querySelector('img'), remove = wrapper.querySelector('[data-remove-value]');
    let revision = 0;
    function error(message) {
      const field = wrapper.closest('[data-field]'); field.querySelector('.geo-upload-error')?.remove();
      input.setCustomValidity(message);
      if (message) { const note = document.createElement('small'); note.className = 'geo-upload-error'; note.textContent = message; field.append(note); }
    }
    input.addEventListener('change', async () => {
      const selected = input.files[0], current = ++revision; error(''); if (!selected) return;
      if (selected.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) { error('تصویر JPG، PNG یا WebP با حجم حداکثر ۸ مگابایت انتخاب کنید.'); return; }
      const reader = new FileReader();
      reader.onload = async () => {
        try { const check = new Image(); check.src = reader.result; await check.decode();
          if (check.width * check.height > 25000000) throw new Error();
          if (current !== revision) return; image.src = reader.result; preview.hidden = false; remove.value = ''; error('');
        } catch { if (current === revision) error('تصویر قابل خواندن نیست یا ابعاد آن بیش از حد مجاز است؛ عکس دیگری انتخاب کنید.'); }
      };
      reader.onerror = () => { if (current === revision) error('خواندن عکس ممکن نشد؛ دوباره انتخاب کنید.'); }; reader.readAsDataURL(selected);
    });
    wrapper.querySelector('[data-remove-image]').addEventListener('click', () => { revision++; input.value = ''; remove.value = 'on'; preview.hidden = true; image.removeAttribute('src'); error(''); input.dispatchEvent(new Event('input', { bubbles: true })); });
  });
  const directory = document.querySelector('[data-geo-directory]'), filters = directory.querySelector('[data-geo-filter]');
  // The base script binds initial forms only; fragments need the same safeguard.
  directory.addEventListener('submit', event => { const target = event.target; if (target.matches('form[data-confirm]') && target.dataset.fragment === 'true' && !window.confirm(target.dataset.confirm)) event.preventDefault(); });
  const results = directory.querySelector('[data-geo-results]'), feedback = directory.querySelector('[data-list-feedback]');
  let controller;
  async function load(url, push = true) {
    controller?.abort(); controller = new AbortController(); const pending = controller;
    results.setAttribute('aria-busy', 'true'); feedback.hidden = false; feedback.textContent = 'در حال دریافت فهرست…';
    try {
      const request = new URL(url); request.searchParams.set('partial', 'list');
      const response = await fetch(request, { credentials: 'same-origin', signal: pending.signal });
      if (response.redirected && new URL(response.url).pathname === '/admin/login') throw new Error('login');
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error();
      const html = await response.text(); if (pending !== controller) return;
      // Same-origin, server-rendered fragment; values are escaped by Jinja.
      results.innerHTML = html; results.querySelectorAll('form[data-confirm]').forEach(form => { form.dataset.fragment = 'true'; }); feedback.textContent = 'فهرست به‌روز شد.';
      if (push) history.pushState(null, '', url);
    } catch (error) { if (error.name !== 'AbortError') feedback.textContent = error.message === 'login' ? 'نشست شما پایان یافته؛ دوباره وارد پنل شوید. اطلاعات فرم حفظ شده است.' : 'دریافت فهرست ممکن نشد. دوباره جست‌وجو کنید؛ اطلاعات فرم حفظ شده است.'; }
    finally { if (pending === controller) results.removeAttribute('aria-busy'); }
  }
  function filterURL() {
    const url = new URL(location.href); url.searchParams.delete('page');
    for (const [key, value] of new FormData(filters)) { if (value) url.searchParams.set(key, value); else url.searchParams.delete(key); }
    return url;
  }
  filters.addEventListener('submit', event => { event.preventDefault(); load(filterURL()); });
  filters.querySelectorAll('select').forEach(select => select.addEventListener('change', () => load(filterURL())));
  results.addEventListener('click', event => { const link = event.target.closest('[data-geo-page]'); if (link) { event.preventDefault(); const next = new URL(location.href), target = new URL(link.href); for (const key of ['q', 'country', 'status', 'page']) { const value = target.searchParams.get(key); if (value) next.searchParams.set(key, value); else next.searchParams.delete(key); } load(next); } });
  window.addEventListener('popstate', () => { const url = new URL(location.href); for (const key of ['q', 'country', 'status']) { const input = filters.elements.namedItem(key); if (input) input.value = url.searchParams.get(key) || ''; } load(url, false); });
})();
