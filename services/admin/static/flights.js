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
    const rawCash = form.elements.cash_price?.value || '';
    if (flight && rawCash && !/^\d+$/.test(rawCash)) {
      form.querySelector('[data-flight-total]').textContent = 'قیمت نقدی را به صورت عدد صحیح وارد کنید.';
      form.elements.price.value = '';
      return;
    }
    const flexible = flight && amount('cash_price') > 0;
    form.elements.down_payment.readOnly = flexible;
    form.elements.monthly_installment.readOnly = flexible;
    if (flight) {
      const cash = amount('cash_price'), deposit = amount('deposit_percent'), interest = amount('monthly_interest_percent');
      const output = form.querySelector('[data-flight-total]');
      if (flexible && (![cash, deposit, interest].every(Number.isSafeInteger) || deposit < 1 || deposit > 99 || interest < 0 || interest > 100)) {
        output.textContent = 'قیمت نقدی و درصدهای معتبر وارد کنید.';
        form.elements.price.value = '';
        return;
      }
      const round = (n, d) => Number((2n * n + d) / (2n * d));
      const plans = flexible ? [3, 4, 6, 9, 12].map(months => {
        const down = round(BigInt(cash) * BigInt(deposit), 100n);
        const monthly = round(BigInt(cash) * BigInt(100 - deposit) * BigInt(100 + interest * months), BigInt(10000 * months));
        return { months, down, monthly, total: down + months * monthly };
      }) : [];
      if (flexible) {
        const base = plans.find(plan => plan.months === 6);
        form.elements.down_payment.value = String(base.down);
        form.elements.monthly_installment.value = String(base.monthly);
      }
      const total = amount('down_payment') + (flexible ? 6 : 12) * amount('monthly_installment');
      form.elements.price.value = Number.isSafeInteger(total) ? String(total) : '';
      const money = n => n.toLocaleString('fa-IR') + ' ' + ({ IRT: 'تومان', USD: 'دلار', EUR: 'یورو' }[currency.value] || currency.value);
      output.style.whiteSpace = 'pre-line';
      output.textContent = flexible ? plans.map(plan => `${plan.months.toLocaleString('fa-IR')} ماهه: هر قسط ${money(plan.monthly)} · جمع کل ${money(plan.total)}`).join('\n')
        : Number.isSafeInteger(total) ? 'طرح قدیمی ۱۲ماهه · جمع کل هر نفر: ' + money(total) : 'مبلغ معتبر وارد کنید.';
    }
  }
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
});
