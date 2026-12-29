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
