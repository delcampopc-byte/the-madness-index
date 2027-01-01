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
  // Measure fractional widths, since even a subpixel can push a letter over.
  // Recheck only adjusted labels. Some renderers round individual glyphs
  // to whole pixels, so the first proportional estimate can still run long.
  const range = document.createRange();
  let pending = [...names];
  for (let pass = 0; pass < 3 && pending.length; pass++) {
    const changes = [];
    for (const name of pending) {
      const width = name.getBoundingClientRect().width;
      range.selectNodeContents(name);
      const longest = Math.max(...Array.from(range.getClientRects(), (line) => line.width));
      if (!width || longest <= width) continue;
      const size = parseFloat(getComputedStyle(name).fontSize);
      const fit = (size * (width - 1)) / longest;
      changes.push([name, pass ? Math.min(fit, size - 1) : fit]);
    }
    // Batch writes to avoid a separate layout for each name.
    pending = changes.map(([name, size]) => {
      name.style.fontSize = size + 'px';
      return name;
    });
  }
  for (const name of names) name.style.removeProperty('overflow-wrap');
}

window.addEventListener('resize', fitTeamNames);
document.fonts.addEventListener('loadingdone', fitTeamNames);
