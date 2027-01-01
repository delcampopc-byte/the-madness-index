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
    'apply',
    'link_copied',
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
  const key = 'mi.reporting.v2';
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
  const visitKey = 'mi.conversions.v1';
  const campaigns = ['launch', 'bracket', 'matchup'];
  // The app normalizes the address as it renders the first forecast.
  const tag = consent() ? new URLSearchParams(location.search).get('utm_campaign') : null;
  const campaign = campaigns.includes(tag) ? tag : 'other';
  const lifetime = 30 * 60 * 1000;

  function send(payload) {
    fetch('/_mi/count', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
    }).catch(() => {});
  }

  // First touch in this tab wins. Only a fixed campaign label and milestone
  // names leave the browser. The expiry and Compare intent are local only.
  function clearVisit() {
    try {
      sessionStorage.removeItem(visitKey);
    } catch {}
  }
  function progress(action) {
    if (!consent()) return;
    try {
      const now = Date.now();
      const v = JSON.parse(sessionStorage.getItem(visitKey) || 'null');
      const fresh =
        !v ||
        v.build !== build ||
        !Number.isFinite(v.until) ||
        v.until <= now ||
        v.until > now + lifetime ||
        !Array.isArray(v.steps) ||
        !(campaigns.includes(v.campaign) || v.campaign === 'other');
      const visit = fresh
        ? {
            build,
            campaign,
            until: now + lifetime,
            steps: [],
          }
        : v;
      const reached = new Set(visit.steps);
      const additions = [];
      function reach(step) {
        if (reached.has(step)) return;
        reached.add(step);
        additions.push(step);
      }
      reach('visit');
      if (action === 'setup' || action === 'start') reach('tournament');
      if (action === 'start') visit.pending = now + 60000;
      if (action === 'complete') {
        if (visit.pending > now && reached.has('tournament')) reach('comparison');
        delete visit.pending;
      }
      if (reached.has('comparison')) {
        if (action === 'scorecard' || action === 'bracket') reach('explore');
        if (action === 'save' || action === 'apply') reach('invest');
        if (action === 'link_copied') reach('copy_link');
      }
      visit.steps = [...reached];
      // An unavailable store prevents deduplication. Skip milestones in that case.
      sessionStorage.setItem(visitKey, JSON.stringify(visit));
      for (const step of additions) send({ build, event: step, campaign: visit.campaign });
    } catch {
      clearVisit();
    }
  }

  function record(event) {
    if (!events.has(event) || privateMode()) return;
    if (
      ['entry', 'setup', 'forecast', 'scorecard', 'bracket', 'save', 'apply', 'link_copied'].includes(event)
    )
      progress(event);
    if (seen.has(event)) return;
    seen.add(event);
    if (consent()) send({ build, event });
  }
  window.miMonitor = Object.freeze({
    record,
    summary: () => [...seen],
    beginComparison: () => progress('start'),
    completeComparison: () => progress('complete'),
  });
  function checkPrivacy() {
    if (!consent()) clearVisit();
  }
  checkPrivacy();
  window.addEventListener('storage', checkPrivacy);
  window.addEventListener('pageshow', checkPrivacy);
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
    checkPrivacy();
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
