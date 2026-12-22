// Form settings and the word limit come from content/contact.html.
// The destination address is managed in Formspree, outside this project.
(() => {
  const form = document.getElementById('feedback-form');
  const message = document.getElementById('feedback-text');
  const status = document.getElementById('feedback-status');
  const submit = document.getElementById('submit-feedback');
  const limit = Number(form.dataset.words);
  const fields = Array.from(form.querySelectorAll('[required]'));
  let sending = false;

  function updateWordCount() {
    const words = (message.value.match(/\S+/gu) || []).length;
    const excess = words - limit;
    document.getElementById('word-count').textContent = words;

    let reason = '';
    if (excess > 0) reason = 'Remove ' + excess + (excess === 1 ? ' word.' : ' words.');
    for (const field of fields) {
      const blank = field.value && !field.value.trim();
      field.setCustomValidity(
        blank ? 'Please enter more than spaces.' : field === message ? reason : '',
      );
    }
    message.setAttribute('aria-invalid', String(Boolean(reason)));
    status.textContent = reason;
    status.dataset.state = reason ? 'error' : '';
    return !reason;
  }

  form.addEventListener('input', () => {
    if (!sending) updateWordCount();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending || !updateWordCount() || !form.reportValidity()) return;
    const data = new FormData(form);
    if (data.get('_gotcha')) return;
    sending = true;
    submit.disabled = true;
    fields.forEach((field) => {
      field.readOnly = true;
    });
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Sending…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: controller.signal,
      });
      const receipt = await response.json();
      if (!response.ok || receipt?.ok === false || receipt?.errors?.length || receipt?.error) {
        throw new Error('Rejected');
      }
      form.reset();
      updateWordCount();
      status.dataset.state = 'ok';
      status.textContent = 'Thank you. Formspree accepted your comment.';
    } catch {
      status.dataset.state = 'error';
      status.textContent =
        'Submission could not be confirmed. Your text is still here. Please check your connection before trying again.';
    } finally {
      clearTimeout(timer);
      fields.forEach((field) => {
        field.readOnly = false;
      });
      submit.disabled = false;
      sending = false;
      form.removeAttribute('aria-busy');
    }
  });
  updateWordCount();
})();
