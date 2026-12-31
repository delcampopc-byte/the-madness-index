'use strict';

  // Bookmarks may include a saved scenario. Forward it intact to Courtside.
  const query = new URLSearchParams(location.search);
  const pair = query.has('a') || query.has('b') || location.hash.startsWith('#mi=');
  if (pair) query.set('view', 'scorecard');
  else query.delete('view');
  query.delete('run');
  location.replace((pair ? 'matchup.html' : 'index.html') + (query.size ? '?' + query : '') + location.hash);
