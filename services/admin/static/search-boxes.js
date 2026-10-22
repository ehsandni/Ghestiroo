(() => {
  const bootstrap = document.querySelector('[data-search-bootstrap]'); if (!bootstrap) return;
  const data = JSON.parse(bootstrap.textContent), root = document.querySelector('[data-search-manager]'), form = root.querySelector('[data-search-settings-form]');
  const frames = [...root.querySelectorAll('[data-search-frame]')], allowed = new Set(data.controls.map(control => control.id));
  const feedback = root.querySelector('[data-search-feedback]'), enabled = root.querySelector('[data-box-enabled]');
  let saved = { enabled: data.settings.enabled, hidden: [...data.settings.hidden] }, draft = { ...saved, hidden: [...saved.hidden] }, saving = false;
  const dirty = () => JSON.stringify({ enabled: draft.enabled, hidden: [...draft.hidden].sort() }) !== JSON.stringify({ enabled: saved.enabled, hidden: [...saved.hidden].sort() });
  function send(frame) { frame.contentWindow?.postMessage({ source: 'ghestiroo-search-admin', type: 'settings', surface: data.surface, channel: data.channel, settings: { ...draft, version: Number(form.elements.namedItem('version').value) }, activeService: root.querySelector('[data-active-service]')?.value || '' }, location.origin); }
  function render() {
    enabled.checked = draft.enabled;
    root.querySelectorAll('[data-control]').forEach(input => { input.checked = !draft.hidden.includes(input.dataset.control); });
    root.querySelector('[data-search-dirty]').hidden = !dirty();
    root.querySelector('[data-visible-count]').textContent = draft.enabled ? `${(data.controls.length - draft.hidden.length).toLocaleString('fa-IR')} جزء قابل نمایش` : 'سرچ‌باکس مخفی است';
    frames.forEach(send);
  }
  function toggle(key) { if (!allowed.has(key)) return; draft.hidden = draft.hidden.includes(key) ? draft.hidden.filter(item => item !== key) : [...draft.hidden, key]; render(); }
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.data?.source !== 'ghestiroo-search-preview' || event.data.channel !== data.channel || event.data.surface !== data.surface) return;
    const frame = frames.find(frame => frame.contentWindow === event.source); if (!frame) return;
    if (event.data.type === 'ready') send(frame);
    if (event.data.type === 'height' && Number.isFinite(event.data.height)) frame.style.height = Math.max(150, Math.min(2200, event.data.height + 12)) + 'px';
    if (event.data.type === 'toggle' && frame.dataset.searchFrame === 'edit') toggle(event.data.key);
    if (event.data.type === 'service' && allowed.has('tab.' + event.data.service)) {
      const selector = root.querySelector('[data-active-service]');
      if (selector) { selector.value = event.data.service; render(); }
    }
  });
  frames.forEach(frame => frame.addEventListener('load', () => send(frame)));
  enabled.addEventListener('change', () => { draft.enabled = enabled.checked; render(); });
  root.querySelectorAll('[data-control]').forEach(input => input.addEventListener('change', () => toggle(input.dataset.control)));
  root.querySelector('[data-active-service]')?.addEventListener('change', render);
  root.querySelectorAll('[data-device]').forEach(button => button.addEventListener('click', () => { root.querySelectorAll('button[data-device]').forEach(other => other.setAttribute('aria-pressed', String(other === button))); root.querySelectorAll('[data-frame-wrap]').forEach(wrap => { wrap.dataset.device = button.dataset.device; }); }));
  root.querySelector('[data-search-reset]').addEventListener('click', () => { draft = { enabled: true, hidden: [] }; render(); });
  window.addEventListener('beforeunload', event => { if (dirty()) { event.preventDefault(); event.returnValue = ''; } });
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (saving) return; saving = true; feedback.removeAttribute('data-error'); feedback.textContent = 'در حال ذخیره…';
    const submitted = { enabled: draft.enabled, hidden: [...draft.hidden] };
    form.elements.namedItem('settings').value = JSON.stringify(submitted); const button = form.querySelector('[type=submit]'); button.disabled = true;
    try {
      const response = await fetch(form.action, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' }, body: new FormData(form) });
      if (response.redirected && new URL(response.url).pathname === '/admin/login') throw new Error('نشست پایان یافته است؛ در برگه دیگری وارد پنل شوید و دوباره ذخیره کنید.');
      const result = response.headers.get('content-type')?.includes('application/json') ? await response.json() : {};
      if (!response.ok || !result.ok) throw new Error(result.detail || 'ذخیره انجام نشد؛ تغییرات شما حفظ شده است.');
      saved = submitted; form.elements.namedItem('version').value = String(result.settings.version); feedback.textContent = result.detail; render();
    } catch (error) { feedback.dataset.error = 'true'; feedback.textContent = error.message || 'ارتباط برقرار نشد؛ تغییرات شما حفظ شده است.'; }
    finally { saving = false; button.disabled = false; }
  });
  render();
})();
