'use strict';

// The guide follows the live screen. It never selects a team, logs a
// comparison, changes a pick or adds state to a shared URL.
function createQuickGuide({ button, icon, dlg }) {
  const key = 'mi.quickGuide';
  const main = document.querySelector('main');
  const steps = ['year', 'teams', 'opponent', 'round', 'ready', 'pick', 'path', 'undo', 'done'];
  const read = () => {
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        const value = window[store].getItem(key);
        if (steps.includes(value)) return value;
      } catch {}
    }
    return null;
  };
  function remember(value) {
    progress = value;
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        window[store].setItem(key, value);
        break;
      } catch {}
    }
  }
  function returning() {
    try {
      return (
        miLoadLog().length > 0 ||
        !!localStorage.getItem('miWorkflowState') ||
        Object.keys(localStorage).some(
          (k) => k.startsWith('mi-matchup.v2.') && localStorage.getItem(k) !== '[]'
        )
      );
    } catch {
      return false;
    }
  }

  // Record the furthest tip shown, independently of build and season.
  // Back, Undo and selecting a second matchup must not restart the tour.
  let progress = read(),
    current = null,
    visible = null,
    target = null;
  if (!progress && returning()) remember('done');

  function clear() {
    main.querySelector('#quickGuide')?.remove();
    target?.removeAttribute('data-guided');
    if (target?.getAttribute('aria-describedby') === 'quickGuideCopy')
      target.removeAttribute('aria-describedby');
    target = null;
    visible = null;
  }
  function focus(el, block = 'nearest') {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block, behavior: 'instant' });
  }
  function stop() {
    const next = document.activeElement.closest('#quickGuide') && target;
    if (dlg.open) dlg.close();
    clear();
    remember('done');
    if (next) {
      if (!next.matches('button')) next.tabIndex = -1;
      focus(next);
    }
  }
  function show(tip, { replay = false, jump = false } = {}) {
    const previous = visible;
    clear();
    if (!tip) return;
    const { id, step, title, copy, anchor, highlight = anchor, after = false } = tip;
    if (!replay && previous !== id && steps.indexOf(progress) >= steps.indexOf(id)) return;
    const host = main.querySelector(anchor);
    if (!host) return;
    const card = document.createElement('aside');
    card.id = 'quickGuide';
    card.tabIndex = -1;
    card.dataset.step = id;
    card.setAttribute('aria-labelledby', 'quickGuideTitle');
    card.setAttribute('aria-describedby', 'quickGuideCopy');
    const finish = step === 5;
    const next = id === 'pick' ? button('tipsPath', 'See the path ' + icon('next'), 'tipsNext') : '';
    card.innerHTML =
      '<div class="tipsLabel">Quick guide <span>' +
      step +
      ' of 5</span></div>' +
      '<strong id="quickGuideTitle"></strong><div id="quickGuideCopy"></div>' +
      '<div class="tipsActions">' +
      next +
      button(
        finish ? 'tipsDone' : 'tipsSkip',
        finish ? 'Done' : 'Skip tips',
        finish ? 'tipsNext' : 'tipsSkip'
      ) +
      '</div>';
    card.querySelector('strong').textContent = title;
    card.querySelector('#quickGuideCopy').textContent = copy;
    host.insertAdjacentElement(after ? 'afterend' : 'beforebegin', card);
    target = main.querySelector(highlight);
    target?.setAttribute('data-guided', '');
    if (target && !target.hasAttribute('aria-describedby'))
      target.setAttribute('aria-describedby', 'quickGuideCopy');
    visible = id;
    if (progress !== id) remember(id);
    if (replay || jump) focus(card, 'center');
  }

  function year(bracket) {
    current = {
      id: 'year',
      step: 1,
      anchor: '.seasonList',
      highlight: '.yearTile.newest',
      title: bracket ? 'Explore the bracket' : 'Who has the edge?',
      copy: bracket
        ? 'Choose a year, then open any game to see the model’s pick and test a different winner.'
        : 'Pick a year to compare teams and try an upset. Search by school if you’re unsure of the year.',
    };
    show(document.documentElement.dataset.entry ? null : current);
  }
  function setup({ count, ready, round, expanded, invalid }) {
    if (!count) {
      current = {
        id: 'teams',
        step: 2,
        anchor: '.board',
        highlight: '.startSearch',
        title: 'Find your first team',
        copy: expanded
          ? 'Search by school or seed, or start with an Opening Round or Round of 64 game below.'
          : 'Search by school, nickname or seed. Or choose a first-round matchup to set both teams and the round.',
      };
    } else if (count === 1) {
      current = {
        id: 'opponent',
        step: 2,
        anchor: '.board',
        highlight: '.startSearch',
        title: 'Choose an opponent',
        copy: main.querySelector('.suggested .impactNotice')
          ? 'Open the linked Opening Round game to see both possible opponents, or search the empty slot.'
          : 'Use the suggested matchup or search the empty slot to look ahead to a later round.',
      };
    } else if (!ready) {
      current = {
        id: 'round',
        step: 3,
        anchor: '.finalStep',
        highlight: '.roundPick',
        title: 'Where could they meet?',
        copy: 'Choose ' + round + ' to follow the bracket. Sandbox lets you compare teams in any round.',
      };
    } else {
      current = {
        id: 'ready',
        step: 3,
        anchor: '.finalStep',
        highlight: '.compare',
        title: 'Ready to compare',
        copy: 'Select Compare teams to see the pick. You’ll find this game in your matchup log.',
      };
    }
    // Selecting the round already lights up Compare. Only explain a
    // ready-made pairing when a shortcut bypassed the round step.
    if (invalid || (ready && progress === 'round')) {
      clear();
      return;
    }
    show(current);
  }

  let pathTip, lastMatchup;
  function result({ matchup, onPath, opening, championship, push, changed }) {
    if (lastMatchup !== matchup) clear();
    lastMatchup = matchup;
    const was = visible;
    pathTip = {
      id: 'path',
      step: 5,
      anchor: '.path .cta',
      title: 'Which picks change?',
      copy: 'Try the other team to preview the games it affects. Your picks stay the same until you apply the change.',
    };
    if (!onPath) {
      pathTip.title = 'Find a bracket game';
      pathTip.copy = 'Open projected games and select a matchup to try a different winner in your bracket.';
    } else if (opening) {
      pathTip.copy =
        'Try the other winner to see who takes the Round of 64 spot and which later picks need review.';
    } else if (championship) {
      pathTip.title = 'Test a different champion';
      pathTip.copy = 'Try the other finalist to preview a new champion. Your original forecast stays intact.';
    }
    current = {
      id: 'pick',
      step: 4,
      anchor: '.board',
      after: true,
      highlight: '.summary',
      title: 'Read the pick',
      copy: push
        ? 'A Push means the scores are tied. MI makes no pick.'
        : 'The MI gap is the difference between the teams’ ratings. It doesn’t predict the point margin. Open the path to see projected opponents.',
    };
    if (
      (changed && (was === 'path' || was === 'pick')) ||
      (was === 'undo' && main.querySelector('[data-act=undo]'))
    ) {
      show({
        id: 'undo',
        step: 5,
        anchor: '.context',
        after: true,
        highlight: '[data-act=undo]',
        title: 'Your scenario',
        copy: 'Undo restores your previous picks. Use the bookmark to save this scenario in your browser.',
      });
    } else if (was === 'path') {
      show(pathTip);
    } else show(current);
  }
  function menu() {
    const item = (id, label, symbol) =>
      button(id, icon(symbol) + '<span>' + label + '</span>' + icon('next'), 'menuLine');
    return (
      (progress !== 'done' ? item('tipsSkip', 'Skip tips', 'close') : '') +
      (current ? item('tipsReplay', 'Replay tips', 'route') : '')
    );
  }
  const actions = {
    tipsSkip: stop,
    tipsDone: stop,
    tipsPath: () => show(pathTip, { jump: true }),
    tipsReplay: () => {
      dlg.close();
      show(current, { replay: true });
    },
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dlg.open && visible && !document.documentElement.dataset.entry) {
      e.preventDefault();
      stop();
    }
  });
  // Another tab or a history navigation can leave an older card on screen.
  function sync() {
    progress = read() || progress;
    if (visible !== progress) clear();
  }
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) sync();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === key) sync();
  });
  return { year, setup, result, menu, actions };
}
