'use strict';

let MI_TEAM_BRANDING = {};

async function loadTeamBranding() {
  try {
    const res = await fetch(`data/branding/team_branding.json?v=${MI_BUILD}`);

    if (!res.ok) {
      throw new Error(`Branding load failed: ${res.status}`);
    }

    MI_TEAM_BRANDING = await res.json();

  } catch (err) {
    console.error('Failed to load team branding JSON:', err);
    MI_TEAM_BRANDING = {};
  }
}

function normalizeTeamKey(name = '') {
  return String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

function getTeamBranding(teamName) {
  if (!teamName || !MI_TEAM_BRANDING) {
    return defaultBranding(teamName);
  }

  const slug = normalizeTeamKey(teamName);

  // 1 — direct slug match
  if (MI_TEAM_BRANDING[slug]) {
    return MI_TEAM_BRANDING[slug];
  }

  // 2 — alias match
  for (const key in MI_TEAM_BRANDING) {
    const branding = MI_TEAM_BRANDING[key];

    if (
      branding.aliases &&
      branding.aliases.some(
        alias => normalizeTeamKey(alias) === slug
      )
    ) {
      return branding;
    }
  }

  return defaultBranding(teamName);
}

function defaultBranding(teamName) {
  return {
    team: teamName || "Unknown Team",
    shortName: teamName || "Unknown Team",
    primary: "#6b7280",
    secondary: "#ffffff",
    tertiary: "#6b7280",
    logo: ""
  };
}
