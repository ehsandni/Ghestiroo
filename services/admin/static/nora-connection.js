document.querySelectorAll('[data-confirm-nora]').forEach(form => form.addEventListener('submit', event => {
  if (!window.confirm(form.dataset.confirmNora)) event.preventDefault();
}));
document.querySelector('[data-copy-nora]')?.addEventListener('click', async () => {
  const field = document.getElementById('nora-bundle');
  const status = document.getElementById('nora-copy-status');
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = 'بسته اتصال کپی شد. آن را در بخش یکپارچه‌سازی نورا وارد کنید.';
  } catch {
    field.focus(); field.select();
    status.textContent = 'متن انتخاب شد؛ با گزینه کپی مرورگر آن را بردارید.';
  }
});
