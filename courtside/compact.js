// Both entry points use the visible viewport for dialogs above the software keyboard.
(() => {
  'use strict';
  const viewport = window.visualViewport;
  const root = document.documentElement;
  function fitDialog() {
    if (!viewport || viewport.scale !== 1) return;
    root.style.setProperty('--visible-height', viewport.height + 'px');
    root.style.setProperty('--visible-top', viewport.offsetTop + 'px');
    root.classList.toggle('short-view', viewport.height < 560);
  }
  viewport?.addEventListener('resize', fitDialog);
  viewport?.addEventListener('scroll', fitDialog);
  fitDialog();
})();

// Keep the clear button outside the input's label. Dispatch the normal input
// event so team, archive and glossary searches each retain their own filters.
function prepareCompactSearch(input, icon) {
  if (!matchMedia('(max-width: 960px)').matches) return;
  if (navigator.maxTouchPoints || matchMedia('(pointer: coarse)').matches) input.autofocus = false;
  const label = input.closest('label');
  const field = document.createElement('div');
  field.className = 'searchField';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'clearSearch';
  clear.setAttribute('aria-label', 'Clear search');
  clear.innerHTML = icon('close');
  label.before(field);
  field.append(label, clear);
  clear.addEventListener('click', () => {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
  });
}
