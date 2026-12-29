// Both entry points use the visible viewport for dialogs above the software keyboard.
(() => {
  'use strict';
  const compact = matchMedia('(max-width: 960px)');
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

  const sheet = document.querySelector('#fieldPicker');
  if (!sheet) return;
  const jump = document.getElementById('scoreJump');
  jump.addEventListener('change', () => {
    const target = document.getElementById(jump.value === 'summarySectionMobile' &&
      !matchMedia('(max-width: 720px)').matches ? 'summarySection' : jump.value);
    jump.value = '';
    if (!target) return;
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start', behavior:'instant'});
  });
  const search = sheet.querySelector('input');
  const close = sheet.querySelector('button');
  const results = sheet.querySelector('.picker-results');
  const title = sheet.querySelector('h2');
  const home = document.getElementById('preMatchup');
  const round = document.getElementById('roundSelectBtn');
  const sandbox = document.getElementById('sandboxModeToggle');
  const progress = document.getElementById('preMatchupHub');
  const editor = document.getElementById('matchupBar');
  const trigger = '.mi-dataset-dd-trigger, .mi-team-dd-btn, #roundSelectBtn, #roundSelectBtnQuick';

  // The same native selects and permitted rounds drive desktop, quick edit and phone.
  function syncControls() {
    const waiting = compact.matches && progress.dataset.mobileStep !== '3';
    round.disabled = sandbox.disabled = waiting;
    home.querySelector('#mcRow2').classList.toggle('waiting', waiting);
    document.querySelectorAll(trigger).forEach(el => {
      if (compact.matches) el.setAttribute('aria-haspopup', 'dialog');
      else if (el.matches('.mi-dataset-dd-trigger')) el.setAttribute('aria-haspopup', 'listbox');
      else el.removeAttribute('aria-haspopup');
    });
  }
  new MutationObserver(syncControls).observe(progress, {attributes:true, attributeFilter:['data-mobile-step']});
  new MutationObserver(syncControls).observe(editor, {attributes:true, attributeFilter:['class']});
  compact.addEventListener('change', () => {
    if (sheet.open) sheet.close();
    syncControls();
  });
  syncControls();

  function show(button) {
    const quick = !!button.closest('#matchupBar');
    const year = button.matches('.mi-dataset-dd-trigger');
    const team = button.matches('.mi-team-dd-btn');
    const select = button.closest('.select-wrap, .dataset-select-wrap')?.querySelector('select');
    if ((team || year) && !select) return;
    const side = team && select.id.startsWith('teamA') ? 'A' : 'B';
    const other = document.getElementById('team' + (side === 'A' ? 'B' : 'A') + (quick ? 'Quick' : ''));
    const kind = year ? 'year' : team ? 'team' : 'round';
    sheet.dataset.kind = kind;
    title.textContent = year ? 'Tournament year' : team ? 'Choose Team ' + side : 'Choose a round';
    search.hidden = !team;
    search.value = '';
    const rows = [];
    function add(text, selected, choose, meta = '', blocked = false) {
      const row = document.createElement('button');
      row.type = 'button';
      row.textContent = text;
      row.disabled = blocked;
      row.setAttribute('aria-pressed', String(selected));
      if (meta) {
        const note = document.createElement('small');
        note.textContent = meta;
        row.append(note);
      }
      row.onclick = () => {
        sheet.close();
        choose();
        if (button.isConnected) button.focus({preventScroll:true});
      };
      rows.push(row);
    }
    if (team || year) {
      for (const option of select.options) {
        if (!option.value || option.disabled || option.hidden) continue;
        const value = option.value;
        const school = team && getTeamByName(value);
        const blocked = team && other?.value === value;
        const meta = blocked ? 'Opponent' : school ? '#' + school.seed + ' · ' + school.region : '';
        add(year ? option.text.trim().slice(0,4) : value, option.selected, () => {
          if (select.value === value) return;
          select.value = value;
          select.dispatchEvent(new Event('change', {bubbles:true}));
        }, meta, blocked);
      }
    } else {
      const panel = document.getElementById(quick ? 'roundDropdownQuick' : 'roundDropdown');
      for (const item of panel.querySelectorAll('[data-round]')) {
        if (item.style.display === 'none' || item.hidden) continue;
        add(item.textContent, item.textContent === button.textContent, () => item.click());
      }
    }
    function filter() {
      const q = search.value.toLowerCase().trim();
      const matches = rows.filter(row => row.textContent.toLowerCase().includes(q));
      results.replaceChildren(...matches);
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.setAttribute('role','status');
        empty.textContent = team ? 'No matches. Try a different school or region.' : 'Choose two teams first.';
        results.append(empty);
      }
      results.scrollTop = 0;
    }
    search.oninput = filter;
    filter();
    button.setAttribute('aria-expanded', 'true');
    sheet.onclose = () => button.setAttribute('aria-expanded', 'false');
    sheet.showModal();
    // Don't cover the list with a keyboard until the user chooses to type.
    close.focus({preventScroll:true});
    fitDialog();
  }
  close.onclick = () => sheet.close();
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const {top, left, right, bottom} = sheet.getBoundingClientRect();
    if (e.clientY < top || e.clientY > bottom || e.clientX < left || e.clientX > right) sheet.close();
  });
  sheet.addEventListener('keydown', e => {
    e.stopPropagation(); // Enter/Escape must not commit/cancel the underlying quick edit.
    if (e.isComposing) return;
    const list = [...results.querySelectorAll('button:enabled')];
    const index = list.indexOf(e.target);
    if (e.target === search && e.key === 'Enter') {
      e.preventDefault();
      list[0]?.click();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.key === 'ArrowDown') list[index+1]?.focus();
      else if (index>0) list[index-1].focus();
      else if (!search.hidden) search.focus();
    }
  });
  // Let Enter activate the focused button before the legacy edit shortcut.
  editor.addEventListener('keydown', e => {
    if (compact.matches && e.key === 'Enter' && e.target.closest('button')) e.stopPropagation();
  });
  document.addEventListener('click', e => {
    if (!compact.matches || sheet.open) return;
    const button = e.target.closest(trigger);
    if (!button || button.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    show(button);
  }, true);
})();
