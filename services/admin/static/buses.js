document.querySelectorAll('[data-bus-form]').forEach(form => {
  const inventory = form.elements.namedItem('inventory');
  const scope = form.elements.namedItem('scope');
  function update() {
    for (const key of ['layout', 'seat_states']) {
      const field = form.querySelector(`[data-bus-field="${key}"]`);
      if (field) field.hidden = inventory?.value !== 'snapshot';
    }
    for (const key of ['international_terms', 'border_note']) {
      const field = form.querySelector(`[data-bus-field="${key}"]`);
      if (field) field.hidden = scope?.value !== 'international';
    }
    const months = form.elements.namedItem('preview_months')?.value;
    form.querySelectorAll('[data-bus-plan-quote]').forEach(panel => {
      panel.hidden = panel.dataset.busPlanQuote !== months;
    });
    form.querySelectorAll('[data-bus-plan-option]').forEach(option => {
      option.dataset.selected = String(option.querySelector('input').checked);
    });
  }
  form.addEventListener('change', update);
  update();
});
