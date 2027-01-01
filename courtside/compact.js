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

// Let spaces and hyphens wrap naturally. Only shrink a name when a whole
// word is wider than the column left by the actual score or winner's logo.
function fitTeamNames() {
  const names = document.querySelectorAll('.arena .school, .forecastWinner b');
  if (!names.length) return;
  for (const name of names) {
    name.style.removeProperty('font-size');
    name.style.overflowWrap = 'normal';
  }
  // Read all preferred sizes together, before writing any corrections.
  const range = document.createRange();
  const sizes = Array.from(names, (name) => {
    const width = name.getBoundingClientRect().width;
    // scrollWidth rounds off fractions of a pixel that can still move a letter.
    range.selectNodeContents(name);
    const longest = Math.max(...Array.from(range.getClientRects(), (line) => line.width));
    if (!width || longest <= width) return '';
    const size = parseFloat(getComputedStyle(name).fontSize);
    return (size * (width - 1)) / longest + 'px';
  });
  names.forEach((name, i) => {
    name.style.removeProperty('overflow-wrap');
    if (sizes[i]) name.style.fontSize = sizes[i];
  });
}

window.addEventListener('resize', fitTeamNames);
document.fonts.addEventListener('loadingdone', fitTeamNames);
