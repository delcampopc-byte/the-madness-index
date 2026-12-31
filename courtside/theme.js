'use strict';
// Apply an explicit choice before first paint. A new or cleared profile starts in Night Game.
const CourtsideTheme = (() => {
  const key = 'mi-courtside';
  let preference, draw;
  function read() {
    try {
      preference = localStorage.getItem(key);
    } catch {}
  }
  function apply() {
    const dark = preference !== 'light';
    document.body.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    draw?.(dark);
  }
  function toggle() {
    preference = document.body.classList.contains('dark') ? 'light' : 'dark';
    try {
      localStorage.setItem(key, preference);
    } catch {}
    apply();
  }
  read();
  apply();
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) {
      read();
      apply();
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      read();
      apply();
    }
  });
  return {
    bind(button, icon) {
      draw = (dark) => {
        button.innerHTML = icon(dark ? 'sun' : 'moon');
        button.dataset.tip = dark ? 'Light mode' : 'Dark mode';
        button.setAttribute('aria-label', 'Switch to ' + button.dataset.tip.toLowerCase());
      };
      button.addEventListener('click', toggle);
      apply();
    },
  };
})();
