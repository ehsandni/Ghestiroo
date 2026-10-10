// Scoped enhancement; authoritative calculation and currency checks run on save.
document.querySelectorAll('[data-catalog-kind="tickets"]').forEach(form => {
  const amount = name => Number(form.elements[name]?.value || 0);
  function update() {
    const flight = form.elements.transport.value === 'flight';
    const domestic = form.elements.scope.value === 'domestic';
    const currency = form.elements.currency;
    const currencies = domestic ? ['IRT'] : ['IRT', 'USD', 'EUR'];
    const invalid = flight && !currencies.includes(currency.value);
    for (const option of currency.options) {
      option.disabled = flight && !currencies.includes(option.value) && option.value !== currency.value;
      option.hidden = option.disabled;
    }
    // Retain an incompatible selected currency so amounts are never silently relabelled.
    currency.setCustomValidity(invalid ? 'مبلغ و واحد پول پرواز را اصلاح کنید.' : '');
    form.querySelector('[data-flight-payment-note]').hidden = !flight;
    form.querySelector('[data-flight-currency-error]').hidden = !invalid;
    form.elements.price.readOnly = flight;
    if (flight) {
      const total = amount('down_payment') + 12 * amount('monthly_installment');
      form.elements.price.value = Number.isSafeInteger(total) ? String(total) : '';
      form.querySelector('[data-flight-total]').textContent = Number.isSafeInteger(total)
        ? 'جمع کل هر نفر: ' + total.toLocaleString('fa-IR') + ' ' + ({ IRT: 'تومان', USD: 'دلار', EUR: 'یورو' }[currency.value] || currency.value) : 'مبلغ معتبر وارد کنید.';
    }
  }
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
});
