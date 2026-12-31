'use strict';

// Count the first occurrence per document. Never collect URLs, user input,
// exception messages, stacks, identifiers, timestamps or device fingerprints.
(() => {
  const events = new Set([
    'entry',
    'setup',
    'forecast',
    'bracket',
    'scorecard',
    'save',
    'share',
    'script_error',
    'resource_error',
    'promise_error',
    'policy_error',
    'field_error',
    'worker_error',
    'offline_field',
    'storage_error',
  ]);
  const seen = new Set();
  const key = 'mi.reporting.v1';
  const build = new URL(document.currentScript.src).searchParams.get('v');
  const enabled = document.documentElement.hasAttribute('data-reporting');
  const privateMode = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  function consent() {
    try {
      return enabled && !privateMode() && localStorage.getItem(key) === 'yes';
    } catch {
      return false;
    }
  }
  function record(event) {
    if (!events.has(event) || seen.has(event) || privateMode()) return;
    seen.add(event);
    if (!consent()) return;
    // Only deployments with a same-origin collector and explicit consent send.
    // No retries, persistent queue, third-party requests or redirect following.
    fetch('/_mi/count', {
      method: 'POST',
      body: JSON.stringify({ build, event }),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
    }).catch(() => {});
  }
  window.miMonitor = Object.freeze({ record, summary: () => [...seen] });
  window.addEventListener(
    'error',
    (e) => {
      if (e.target === window) record('script_error');
      else if (e.target instanceof HTMLScriptElement || e.target instanceof HTMLLinkElement)
        record('resource_error');
    },
    true
  );
  window.addEventListener('unhandledrejection', () => record('promise_error'));
  document.addEventListener('securitypolicyviolation', () => record('policy_error'));

  const box = document.getElementById('consent');
  if (!box || !enabled) return;
  const report = document.getElementById('reporting');
  report.hidden = false;
  if (privateMode()) {
    report.textContent = 'Your browser privacy setting disables sharing of usage and error counts.';
    return;
  }
  document.getElementById('choice').hidden = false;
  const refresh = () => {
    box.checked = consent();
  };
  refresh();
  window.addEventListener('storage', refresh);
  window.addEventListener('pageshow', refresh);
  box.addEventListener('change', () => {
    try {
      if (box.checked) localStorage.setItem(key, 'yes');
      else localStorage.removeItem(key);
    } catch {
      report.textContent = 'This browser could not save your preference. Check your site data settings.';
    }
    refresh();
  });
})();
