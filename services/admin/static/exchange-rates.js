(() => {
  const digits = value => value.replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  const raw = value => digits(value).replace(/[,٬]/g, '').trim();
  const grouped = value => value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const money = new Intl.NumberFormat('fa-IR');
  const date = new Intl.DateTimeFormat('fa-IR', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran'});
  document.querySelectorAll('[data-exchange-card]').forEach(form => {
    const input = form.elements.namedItem('rate'), revision = form.elements.namedItem('revision');
    const feedback = form.querySelector('[data-exchange-feedback]'), toggle = form.querySelector('[data-exchange-toggle]');
    let saved = Number(form.dataset.amount), enabled = form.dataset.enabled === 'true', saving = false;
    const dirty = () => raw(input.value) !== String(saved);
    function message(text, error = false) {
      feedback.textContent = text; feedback.toggleAttribute('data-error', error);
      if (error) feedback.dataset.error = 'true';
      delete feedback.dataset.dirty;
    }
    function render() {
      toggle.value = enabled ? 'disable' : 'enable';
      toggle.textContent = enabled ? 'عدم اعمال' : 'اعمال نرخ';
      toggle.setAttribute('aria-label', `${toggle.textContent} ${form.dataset.label}`);
      toggle.setAttribute('aria-pressed', String(enabled));
      toggle.disabled = saving || !enabled && (!saved || dirty());
      form.querySelector('.exchange-save').disabled = saving;
    }
    input.addEventListener('input', () => {
      const value = raw(input.value), caret = input.selectionStart;
      if (/^\d*$/.test(value)) {
        const before = raw(input.value.slice(0, caret)).length;
        input.value = grouped(value);
        let position = 0, count = 0;
        while (position < input.value.length && count < before) if (/\d/.test(input.value[position++])) count++;
        input.setSelectionRange(position, position);
      }
      input.removeAttribute('aria-invalid');
      message(dirty() ? 'عدد ویرایش‌شده هنوز ثبت نشده؛ ابتدا ذخیره نرخ را بزنید.' : '');
      if (dirty()) feedback.dataset.dirty = 'true';
      render();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (saving) return;
      const action = event.submitter?.value || 'save', submitted = input.value;
      const body = new FormData(form); body.set('action', action);
      saving = true; form.setAttribute('aria-busy', 'true'); render(); message('در حال ثبت…');
      try {
        const response = await fetch(form.getAttribute('action'), {method: 'POST', body, credentials: 'same-origin', headers: {Accept: 'application/json'}});
        if (response.redirected && new URL(response.url).pathname === '/admin/login') throw new Error('نشست پایان یافته؛ در برگه دیگری وارد پنل شوید و دوباره ذخیره کنید.');
        const result = response.headers.get('content-type')?.includes('application/json') ? await response.json() : {};
        if (!response.ok || !result.ok) {
          if (response.status === 400 && action === 'save') input.setAttribute('aria-invalid', 'true');
          throw new Error(result.detail || 'ثبت انجام نشد؛ اطلاعات شما حفظ شده است.');
        }
        const state = result.currency; saved = state.amount; enabled = state.enabled;
        revision.value = state.revision; form.dataset.amount = String(saved); form.dataset.enabled = String(enabled);
        if (action === 'save' && input.value === submitted) input.value = grouped(String(saved));
        const status = form.querySelector('[data-exchange-status]');
        status.textContent = enabled ? 'در حال اعمال' : 'عدم اعمال'; status.dataset.enabled = String(enabled);
        form.querySelector('[data-exchange-saved]').textContent = `${money.format(saved)} تومان`;
        const time = form.querySelector('[data-exchange-time]');
        if (state.saved_at) { time.dateTime = state.saved_at; time.textContent = date.format(new Date(state.saved_at)); }
        else { time.removeAttribute('datetime'); time.textContent = 'هنوز ثبت نشده'; }
        message(result.detail + (dirty() ? ' ویرایش جدیدِ کادر هنوز ذخیره نشده است.' : ''));
      } catch (error) { message(error.message || 'ارتباط برقرار نشد؛ اطلاعات شما حفظ شده است.', true); }
      finally { saving = false; form.removeAttribute('aria-busy'); render(); }
    });
    render();
  });
})();
