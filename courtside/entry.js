'use strict';

const query = new URLSearchParams(location.search);
if (query.get('view') === 'scorecard' || location.hash.startsWith('#mi='))
  location.replace('matchup.html' + location.search + location.hash);
let entry = !query.has('year') && !query.has('resume') && !query.has('open');
try {
  if (sessionStorage.getItem('mi_entry_seen')) entry = false;
} catch {}
if (query.has('intro') && !query.has('year')) entry = true;
if (entry) document.documentElement.dataset.entry = 'true';

let installIntent = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installIntent = event;
});
window.addEventListener('appinstalled', () => {
  installIntent = null;
  document.body.classList.add('installed');
});
